import { EdgeEnv } from './cloudflare-types';
import {
  AccountQuotaTier,
  ANTI_ABUSE_HASH_CREATE_LIMITS,
  evaluateQuotaSnapshot,
  getQuotaWindowKeys,
  QuotaSnapshot,
} from '../src/lib/quota-policy';
import { CollabRoomPolicySpec } from '../src/lib/collab-policy';
import {
  sanitizeInstructionProfile,
  UserInstructionProfile,
} from '../src/lib/instruction-profile';

export interface OidcSessionRecord {
  sid: string;
  sub: string;
  name: string;
  email: string;
  createdAt: number;
  expiresAt: number;
}

export interface PersistedPersonaRecord {
  id: string;
  ownerOidcSub: string;
  name: string;
  description: string;
  systemPrompt: string;
  defaultModelId: string;
  defaultSourceMode: string;
  defaultReasoningMode: string;
  preferredVoice: string;
  createdAt: number;
  updatedAt: number;
}

export interface PersistedThreadPayload {
  id: string;
  title: string;
  lens: string;
  sourceMode: string;
  modelId: string;
  reasoningMode: string;
  groundingProvider: string;
  instructionMode?: string;
  presetInstructionId: string;
  customInstruction: string;
  personaId: string | null;
  pinned: boolean;
  parentThreadId: string | null;
  deletedAt: number | null;
  createdAt: number;
  updatedAt: number;
  messages: Record<string, unknown>[];
}

// Local in-memory fallback when running outside Cloudflare Workers (dev parity)
const memKv = new Map<string, { value: string; expiresAt: number }>();
const memAnonAccounts = new Map<string, { id: string; codeHash: string; createdAt: number }>();
const memThreads = new Map<string, Map<string, PersistedThreadPayload>>();
const memPersonas = new Map<string, PersistedPersonaRecord[]>();
const memInstructionProfiles = new Map<string, UserInstructionProfile>();
const memCollabRooms = new Map<string, CollabRoomPolicySpec>();

export async function kvGetString(env: EdgeEnv, key: string): Promise<string | null> {
  if (env.KV) {
    const res = await env.KV.get(key, 'text');
    return typeof res === 'string' ? res : null;
  }
  const hit = memKv.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    memKv.delete(key);
    return null;
  }
  return hit.value;
}

export async function kvPutString(
  env: EdgeEnv,
  key: string,
  value: string,
  ttlSeconds: number,
): Promise<void> {
  const safeTtl = Math.max(60, Math.floor(ttlSeconds));
  if (env.KV) {
    await env.KV.put(key, value, { expirationTtl: safeTtl });
    return;
  }
  memKv.set(key, { value, expiresAt: Date.now() + safeTtl * 1000 });
}

export async function kvDeleteKey(env: EdgeEnv, key: string): Promise<void> {
  if (env.KV) {
    await env.KV.delete(key);
    return;
  }
  memKv.delete(key);
}

export async function readQuotaSnapshot(
  env: EdgeEnv,
  tier: AccountQuotaTier,
  actorKey: string,
): Promise<QuotaSnapshot> {
  const slots = getQuotaWindowKeys();
  const [c3, cd, cw] = await Promise.all([
    kvGetString(env, `q:${actorKey}:${slots.slot3h.key}`),
    kvGetString(env, `q:${actorKey}:${slots.slotDay.key}`),
    kvGetString(env, `q:${actorKey}:${slots.slotWeek.key}`),
  ]);
  return evaluateQuotaSnapshot(tier, {
    count3h: Number(c3 ?? 0) || 0,
    countDay: Number(cd ?? 0) || 0,
    countWeek: Number(cw ?? 0) || 0,
  });
}

export async function consumeQuota(
  env: EdgeEnv,
  tier: AccountQuotaTier,
  actorKey: string,
): Promise<{ allowed: boolean; snapshot: QuotaSnapshot }> {
  const current = await readQuotaSnapshot(env, tier, actorKey);
  if (current.exceededWindow !== null) {
    return { allowed: false, snapshot: current };
  }

  const slots = getQuotaWindowKeys();
  const next3h = current.window3h.used + 1;
  const nextDay = current.windowDay.used + 1;
  const nextWeek = current.windowWeek.used + 1;

  await Promise.all([
    kvPutString(env, `q:${actorKey}:${slots.slot3h.key}`, String(next3h), slots.slot3h.ttlSeconds),
    kvPutString(env, `q:${actorKey}:${slots.slotDay.key}`, String(nextDay), slots.slotDay.ttlSeconds),
    kvPutString(env, `q:${actorKey}:${slots.slotWeek.key}`, String(nextWeek), slots.slotWeek.ttlSeconds),
  ]);

  return {
    allowed: true,
    snapshot: evaluateQuotaSnapshot(tier, {
      count3h: next3h,
      countDay: nextDay,
      countWeek: nextWeek,
    }),
  };
}

export async function checkAndIncrementHashCreateAbuse(
  env: EdgeEnv,
  ipHash: string,
): Promise<{ allowed: boolean; reason?: string }> {
  const hourIdx = Math.floor(Date.now() / (60 * 60 * 1000));
  const dayIdx = Math.floor(Date.now() / (24 * 60 * 60 * 1000));
  const hKey = `abuse:hash:h:${ipHash}:${hourIdx}`;
  const dKey = `abuse:hash:d:${ipHash}:${dayIdx}`;

  const [hRaw, dRaw] = await Promise.all([kvGetString(env, hKey), kvGetString(env, dKey)]);
  const hCount = Number(hRaw ?? 0) || 0;
  const dCount = Number(dRaw ?? 0) || 0;

  if (hCount >= ANTI_ABUSE_HASH_CREATE_LIMITS.perHour) {
    return {
      allowed: false,
      reason: 'Terlalu banyak pembuatan kode sesi baru dari jaringan ini dalam 1 jam terakhir.',
    };
  }
  if (dCount >= ANTI_ABUSE_HASH_CREATE_LIMITS.perDay) {
    return {
      allowed: false,
      reason: 'Batas pembuatan kode sesi harian untuk jaringan ini telah tercapai.',
    };
  }

  await Promise.all([
    kvPutString(env, hKey, String(hCount + 1), 3700),
    kvPutString(env, dKey, String(dCount + 1), 86500),
  ]);
  return { allowed: true };
}

export async function createOrTouchAnonAccount(
  env: EdgeEnv,
  codeHash: string,
  ipHash: string,
): Promise<{ storageMode: 'd1' | 'local_only' }> {
  const now = Date.now();
  if (env.DB) {
    try {
      await env.DB.prepare(
        `INSERT INTO anon_accounts (id, code_hash, created_ip_hash, created_at, last_seen_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(code_hash) DO UPDATE SET last_seen_at = excluded.last_seen_at`,
      )
        .bind(`anon-${codeHash.slice(0, 16)}`, codeHash, ipHash, now, now)
        .run();
      return { storageMode: 'd1' };
    } catch {
      // Fallback gracefully
    }
  }
  memAnonAccounts.set(codeHash, { id: `anon-${codeHash.slice(0, 16)}`, codeHash, createdAt: now });
  return { storageMode: 'local_only' };
}

export async function findAnonAccountByHash(env: EdgeEnv, codeHash: string): Promise<boolean> {
  if (env.DB) {
    try {
      const row = await env.DB.prepare('SELECT id FROM anon_accounts WHERE code_hash = ? LIMIT 1')
        .bind(codeHash)
        .first();
      return Boolean(row);
    } catch {
      // Fallback
    }
  }
  return memAnonAccounts.has(codeHash);
}

export async function syncThreadsForOwner(
  env: EdgeEnv,
  ownerKey: string,
  incomingThreads: PersistedThreadPayload[],
): Promise<{ storageMode: 'd1' | 'local_only'; threads: PersistedThreadPayload[] }> {
  if (env.DB) {
    try {
      for (const th of incomingThreads.slice(0, 50)) {
        await env.DB.prepare(
          `INSERT INTO chat_threads (
            id, owner_key, title, lens, source_mode, model_id, reasoning_mode,
            grounding_provider, instruction_mode, preset_instruction_id, custom_instruction, persona_id,
            pinned, parent_thread_id, deleted_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            title = excluded.title,
            lens = excluded.lens,
            source_mode = excluded.source_mode,
            model_id = excluded.model_id,
            reasoning_mode = excluded.reasoning_mode,
            grounding_provider = excluded.grounding_provider,
            instruction_mode = excluded.instruction_mode,
            preset_instruction_id = excluded.preset_instruction_id,
            custom_instruction = excluded.custom_instruction,
            persona_id = excluded.persona_id,
            pinned = excluded.pinned,
            deleted_at = excluded.deleted_at,
            updated_at = excluded.updated_at
          WHERE excluded.updated_at >= chat_threads.updated_at`,
        )
          .bind(
            th.id,
            ownerKey,
            th.title,
            th.lens,
            th.sourceMode,
            th.modelId,
            th.reasoningMode,
            th.groundingProvider,
            th.instructionMode || 'preset',
            th.presetInstructionId,
            th.customInstruction,
            th.personaId,
            th.pinned ? 1 : 0,
            th.parentThreadId,
            th.deletedAt,
            th.createdAt,
            th.updatedAt,
          )
          .run();

        await env.DB.prepare('DELETE FROM chat_messages WHERE thread_id = ? AND owner_key = ?')
          .bind(th.id, ownerKey)
          .run();

        for (const m of (th.messages ?? []).slice(-80)) {
          await env.DB.prepare(
            `INSERT OR REPLACE INTO chat_messages (
              id, thread_id, owner_key, role, content, quoted_json, citations_json,
              web_sources_json, deterministic_notes_json, followups_json,
              model_used, provider_used, route_reason, reasoning_trace, memory_stats_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
            .bind(
              String(m['id'] ?? ''),
              th.id,
              ownerKey,
              String(m['role'] ?? 'user'),
              String(m['content'] ?? ''),
              m['quotedMessage'] ? JSON.stringify(m['quotedMessage']) : null,
              m['citations'] ? JSON.stringify(m['citations']) : null,
              m['webSources'] ? JSON.stringify(m['webSources']) : null,
              m['deterministicNotes'] ? JSON.stringify(m['deterministicNotes']) : null,
              m['suggestedFollowUps'] ? JSON.stringify(m['suggestedFollowUps']) : null,
              m['modelUsed'] ? String(m['modelUsed']) : null,
              m['providerUsed'] ? String(m['providerUsed']) : null,
              m['routeReason'] ? String(m['routeReason']) : null,
              m['reasoningTrace'] ? String(m['reasoningTrace']) : null,
              m['memoryStats'] ? JSON.stringify(m['memoryStats']) : null,
              Number(m['timestamp'] ?? Date.now()),
            )
            .run();
        }
      }

      const threads = await loadThreadsForOwner(env, ownerKey);
      return { storageMode: 'd1', threads };
    } catch {
      // Circuit-breaker fallback to in-memory / local
    }
  }

  let bucket = memThreads.get(ownerKey);
  if (!bucket) {
    bucket = new Map();
    memThreads.set(ownerKey, bucket);
  }
  for (const th of incomingThreads.slice(0, 50)) {
    const existing = bucket.get(th.id);
    if (!existing || th.updatedAt >= existing.updatedAt) {
      bucket.set(th.id, th);
    }
  }
  return { storageMode: 'local_only', threads: Array.from(bucket.values()) };
}

export async function loadThreadsForOwner(
  env: EdgeEnv,
  ownerKey: string,
): Promise<PersistedThreadPayload[]> {
  if (env.DB) {
    try {
      const thRows = await env.DB.prepare(
        'SELECT * FROM chat_threads WHERE owner_key = ? ORDER BY pinned DESC, updated_at DESC LIMIT 50',
      )
        .bind(ownerKey)
        .all<Record<string, unknown>>();

      const out: PersistedThreadPayload[] = [];
      for (const r of thRows.results) {
        const msgRows = await env.DB.prepare(
          'SELECT * FROM chat_messages WHERE thread_id = ? AND owner_key = ? ORDER BY created_at ASC LIMIT 80',
        )
          .bind(String(r['id']), ownerKey)
          .all<Record<string, unknown>>();

        const parseJson = (v: unknown): unknown => {
          if (typeof v !== 'string' || !v) return undefined;
          try {
            return JSON.parse(v);
          } catch {
            return undefined;
          }
        };

        out.push({
          id: String(r['id']),
          title: String(r['title'] ?? 'Obrolan Baru'),
          lens: String(r['lens'] ?? 'seimbang'),
          sourceMode: String(r['source_mode'] ?? 'korpus'),
          modelId: String(r['model_id'] ?? 'auto'),
          reasoningMode: String(r['reasoning_mode'] ?? 'fast'),
          groundingProvider: String(r['grounding_provider'] ?? 'google'),
          instructionMode: String(r['instruction_mode'] ?? 'preset'),
          presetInstructionId: String(r['preset_instruction_id'] ?? 'default'),
          customInstruction: String(r['custom_instruction'] ?? ''),
          personaId: r['persona_id'] ? String(r['persona_id']) : null,
          pinned: Boolean(r['pinned']),
          parentThreadId: r['parent_thread_id'] ? String(r['parent_thread_id']) : null,
          deletedAt: typeof r['deleted_at'] === 'number' ? r['deleted_at'] : null,
          createdAt: Number(r['created_at'] ?? Date.now()),
          updatedAt: Number(r['updated_at'] ?? Date.now()),
          messages: msgRows.results.map((m) => ({
            id: String(m['id']),
            role: String(m['role']),
            content: String(m['content']),
            timestamp: Number(m['created_at'] ?? Date.now()),
            quotedMessage: parseJson(m['quoted_json']),
            citations: parseJson(m['citations_json']),
            webSources: parseJson(m['web_sources_json']),
            deterministicNotes: parseJson(m['deterministic_notes_json']),
            suggestedFollowUps: parseJson(m['followups_json']),
            modelUsed: m['model_used'] ? String(m['model_used']) : undefined,
            providerUsed: m['provider_used'] ? String(m['provider_used']) : undefined,
            routeReason: m['route_reason'] ? String(m['route_reason']) : undefined,
            reasoningTrace: m['reasoning_trace'] ? String(m['reasoning_trace']) : undefined,
            memoryStats: parseJson(m['memory_stats_json']),
          })),
        });
      }
      return out;
    } catch {
      // Fallback
    }
  }
  const bucket = memThreads.get(ownerKey);
  return bucket ? Array.from(bucket.values()) : [];
}

export async function listPersonasForOidc(
  env: EdgeEnv,
  oidcSub: string,
): Promise<PersistedPersonaRecord[]> {
  if (env.DB) {
    try {
      const res = await env.DB.prepare(
        'SELECT * FROM custom_personas WHERE owner_oidc_sub = ? ORDER BY updated_at DESC LIMIT 30',
      )
        .bind(oidcSub)
        .all<Record<string, unknown>>();
      return res.results.map((r) => ({
        id: String(r['id']),
        ownerOidcSub: String(r['owner_oidc_sub']),
        name: String(r['name']),
        description: String(r['description'] ?? ''),
        systemPrompt: String(r['system_prompt']),
        defaultModelId: String(r['default_model_id'] ?? 'auto'),
        defaultSourceMode: String(r['default_source_mode'] ?? 'korpus'),
        defaultReasoningMode: String(r['default_reasoning_mode'] ?? 'fast'),
        preferredVoice: String(r['preferred_voice'] ?? 'id-ID-GadisNeural'),
        createdAt: Number(r['created_at'] ?? Date.now()),
        updatedAt: Number(r['updated_at'] ?? Date.now()),
      }));
    } catch {
      // Fallback
    }
  }
  return memPersonas.get(oidcSub) ?? [];
}

export async function upsertPersonaForOidc(
  env: EdgeEnv,
  persona: PersistedPersonaRecord,
): Promise<PersistedPersonaRecord> {
  if (env.DB) {
    try {
      await env.DB.prepare(
        `INSERT INTO custom_personas (
          id, owner_oidc_sub, name, description, system_prompt,
          default_model_id, default_source_mode, default_reasoning_mode,
          preferred_voice, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          description = excluded.description,
          system_prompt = excluded.system_prompt,
          default_model_id = excluded.default_model_id,
          default_source_mode = excluded.default_source_mode,
          default_reasoning_mode = excluded.default_reasoning_mode,
          preferred_voice = excluded.preferred_voice,
          updated_at = excluded.updated_at`,
      )
        .bind(
          persona.id,
          persona.ownerOidcSub,
          persona.name,
          persona.description,
          persona.systemPrompt,
          persona.defaultModelId,
          persona.defaultSourceMode,
          persona.defaultReasoningMode,
          persona.preferredVoice,
          persona.createdAt,
          persona.updatedAt,
        )
        .run();
      return persona;
    } catch {
      // Fallback
    }
  }
  const list = memPersonas.get(persona.ownerOidcSub) ?? [];
  const next = list.some((p) => p.id === persona.id)
    ? list.map((p) => (p.id === persona.id ? persona : p))
    : [persona, ...list];
  memPersonas.set(persona.ownerOidcSub, next);
  return persona;
}

export async function deletePersonaForOidc(
  env: EdgeEnv,
  oidcSub: string,
  personaId: string,
): Promise<void> {
  if (env.DB) {
    try {
      await env.DB.prepare('DELETE FROM custom_personas WHERE id = ? AND owner_oidc_sub = ?')
        .bind(personaId, oidcSub)
        .run();
      return;
    } catch {
      // Fallback
    }
  }
  const list = memPersonas.get(oidcSub) ?? [];
  memPersonas.set(
    oidcSub,
    list.filter((p) => p.id !== personaId),
  );
}

export async function getInstructionProfileForOidc(
  env: EdgeEnv,
  oidcSub: string,
): Promise<{ storageMode: 'd1' | 'local_only'; profile: UserInstructionProfile | null }> {
  if (env.DB) {
    try {
      const row = await env.DB.prepare(
        'SELECT * FROM user_instruction_profiles WHERE owner_oidc_sub = ? LIMIT 1',
      )
        .bind(oidcSub)
        .first<Record<string, unknown>>();
      if (!row) {
        return { storageMode: 'd1', profile: null };
      }
      let presetAddons: Record<string, string> = {};
      let customProfiles: unknown[] = [];
      try {
        presetAddons = JSON.parse(String(row['preset_addons_json'] ?? '{}')) as Record<string, string>;
      } catch {
        presetAddons = {};
      }
      try {
        customProfiles = JSON.parse(String(row['custom_profiles_json'] ?? '[]')) as unknown[];
      } catch {
        customProfiles = [];
      }
      const profile = sanitizeInstructionProfile({
        mode: row['mode'],
        presetId: row['preset_id'],
        presetAddons,
        customProfiles,
        activeCustomId: row['active_custom_id'],
        updatedAt: Number(row['updated_at'] ?? Date.now()),
      });
      return { storageMode: 'd1', profile };
    } catch {
      // Circuit-breaker fallback
    }
  }
  return {
    storageMode: 'local_only',
    profile: memInstructionProfiles.get(oidcSub) ?? null,
  };
}

export async function upsertInstructionProfileForOidc(
  env: EdgeEnv,
  oidcSub: string,
  rawProfile: unknown,
): Promise<{ storageMode: 'd1' | 'local_only'; profile: UserInstructionProfile }> {
  const profile = sanitizeInstructionProfile(rawProfile);
  if (env.DB) {
    try {
      await env.DB.prepare(
        `INSERT INTO user_instruction_profiles (
          owner_oidc_sub, mode, preset_id, preset_addons_json,
          custom_profiles_json, active_custom_id, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(owner_oidc_sub) DO UPDATE SET
          mode = excluded.mode,
          preset_id = excluded.preset_id,
          preset_addons_json = excluded.preset_addons_json,
          custom_profiles_json = excluded.custom_profiles_json,
          active_custom_id = excluded.active_custom_id,
          updated_at = excluded.updated_at
        WHERE excluded.updated_at >= user_instruction_profiles.updated_at`,
      )
        .bind(
          oidcSub,
          profile.mode,
          profile.presetId,
          JSON.stringify(profile.presetAddons),
          JSON.stringify(profile.customProfiles),
          profile.activeCustomId,
          profile.updatedAt,
        )
        .run();
      return { storageMode: 'd1', profile };
    } catch {
      // Circuit-breaker fallback
    }
  }
  memInstructionProfiles.set(oidcSub, profile);
  return { storageMode: 'local_only', profile };
}

export async function saveCollabRoom(env: EdgeEnv, room: CollabRoomPolicySpec): Promise<void> {
  if (env.DB) {
    try {
      await env.DB.prepare(
        `INSERT INTO collab_rooms (
          id, join_code, owner_oidc_sub, owner_name, title, visibility, access_mode,
          pin_hash, waiting_room_enabled, allow_guest_prompt, require_nickname,
          allowed_emails_json, is_active, is_revoked, expires_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          visibility = excluded.visibility,
          access_mode = excluded.access_mode,
          pin_hash = excluded.pin_hash,
          waiting_room_enabled = excluded.waiting_room_enabled,
          allow_guest_prompt = excluded.allow_guest_prompt,
          require_nickname = excluded.require_nickname,
          allowed_emails_json = excluded.allowed_emails_json,
          is_active = excluded.is_active,
          is_revoked = excluded.is_revoked,
          expires_at = excluded.expires_at,
          updated_at = excluded.updated_at`,
      )
        .bind(
          room.id,
          room.joinCode,
          room.ownerOidcSub,
          room.ownerName,
          room.title,
          room.visibility,
          room.accessMode,
          room.pinHash,
          room.waitingRoomEnabled ? 1 : 0,
          room.allowGuestPrompt ? 1 : 0,
          room.requireNickname ? 1 : 0,
          JSON.stringify(room.allowedEmails),
          room.isActive ? 1 : 0,
          room.isRevoked ? 1 : 0,
          room.expiresAt,
          room.createdAt,
          room.updatedAt,
        )
        .run();

      for (const k of room.accessKeys) {
        await env.DB.prepare(
          `INSERT INTO collab_access_keys (id, room_id, label, key_hash, max_uses, used_count, revoked, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET used_count = excluded.used_count, revoked = excluded.revoked`,
        )
          .bind(k.id, room.id, k.label, k.keyHash, k.maxUses, k.usedCount, k.revoked ? 1 : 0, room.createdAt)
          .run();
      }
      return;
    } catch {
      // Fallback
    }
  }
  memCollabRooms.set(room.id, room);
}

export async function listCollabRoomsForOwner(
  env: EdgeEnv,
  ownerSub: string,
): Promise<CollabRoomPolicySpec[]> {
  if (env.DB) {
    try {
      const res = await env.DB.prepare(
        'SELECT * FROM collab_rooms WHERE owner_oidc_sub = ? AND is_revoked = 0 ORDER BY updated_at DESC LIMIT 20',
      )
        .bind(ownerSub)
        .all<Record<string, unknown>>();
      const out: CollabRoomPolicySpec[] = [];
      for (const r of res.results) {
        out.push(await hydrateCollabRoomRow(env, r));
      }
      return out;
    } catch {
      // Fallback
    }
  }
  return Array.from(memCollabRooms.values()).filter((r) => r.ownerOidcSub === ownerSub && !r.isRevoked);
}

export async function findCollabRoomByCodeOrId(
  env: EdgeEnv,
  codeOrId: string,
): Promise<CollabRoomPolicySpec | null> {
  const upper = codeOrId.trim().toUpperCase();
  if (env.DB) {
    try {
      const row = await env.DB.prepare(
        'SELECT * FROM collab_rooms WHERE join_code = ? OR id = ? LIMIT 1',
      )
        .bind(upper, codeOrId.trim())
        .first<Record<string, unknown>>();
      if (!row) return null;
      return hydrateCollabRoomRow(env, row);
    } catch {
      // Fallback
    }
  }
  for (const r of memCollabRooms.values()) {
    if (r.joinCode === upper || r.id === codeOrId.trim()) return r;
  }
  return null;
}

async function hydrateCollabRoomRow(
  env: EdgeEnv,
  r: Record<string, unknown>,
): Promise<CollabRoomPolicySpec> {
  let keys: CollabRoomPolicySpec['accessKeys'] = [];
  if (env.DB) {
    try {
      const kRes = await env.DB.prepare('SELECT * FROM collab_access_keys WHERE room_id = ?')
        .bind(String(r['id']))
        .all<Record<string, unknown>>();
      keys = kRes.results.map((k) => ({
        id: String(k['id']),
        label: String(k['label'] ?? 'Undangan'),
        keyHash: String(k['key_hash']),
        maxUses: Number(k['max_uses'] ?? 25),
        usedCount: Number(k['used_count'] ?? 0),
        revoked: Boolean(k['revoked']),
      }));
    } catch {
      keys = [];
    }
  }

  let allowedEmails: string[] = [];
  try {
    allowedEmails = JSON.parse(String(r['allowed_emails_json'] ?? '[]')) as string[];
  } catch {
    allowedEmails = [];
  }

  return {
    id: String(r['id']),
    joinCode: String(r['join_code']),
    ownerOidcSub: String(r['owner_oidc_sub']),
    ownerName: String(r['owner_name']),
    title: String(r['title']),
    visibility: (String(r['visibility'] ?? 'unlisted') as CollabRoomPolicySpec['visibility']),
    accessMode: (String(r['access_mode'] ?? 'open') as CollabRoomPolicySpec['accessMode']),
    pinHash: r['pin_hash'] ? String(r['pin_hash']) : null,
    waitingRoomEnabled: Boolean(r['waiting_room_enabled']),
    allowGuestPrompt: Boolean(r['allow_guest_prompt']),
    requireNickname: Boolean(r['require_nickname']),
    allowedEmails,
    accessKeys: keys,
    isActive: Boolean(r['is_active']),
    isRevoked: Boolean(r['is_revoked']),
    expiresAt: typeof r['expires_at'] === 'number' ? r['expires_at'] : null,
    createdAt: Number(r['created_at'] ?? Date.now()),
    updatedAt: Number(r['updated_at'] ?? Date.now()),
  };
}

export async function runScheduledCleanup(env: EdgeEnv): Promise<{
  deletedTempDocs: number;
  purgedTrashThreads: number;
}> {
  const now = Date.now();
  const trashCutoff = now - 14 * 24 * 60 * 60 * 1000;
  let deletedTempDocs = 0;
  let purgedTrashThreads = 0;

  if (!env.DB) return { deletedTempDocs, purgedTrashThreads };

  try {
    const expiredDocs = await env.DB.prepare(
      'SELECT id, r2_key FROM uploaded_documents WHERE expires_at < ? LIMIT 100',
    )
      .bind(now)
      .all<Record<string, unknown>>();

    for (const d of expiredDocs.results) {
      const r2Key = d['r2_key'] ? String(d['r2_key']) : null;
      if (r2Key && env.R2_TEMP) {
        try {
          await env.R2_TEMP.delete(r2Key);
        } catch {
          // Continue cleanup
        }
      }
      await env.DB.prepare('DELETE FROM uploaded_doc_chunks WHERE doc_id = ?').bind(String(d['id'])).run();
      await env.DB.prepare('DELETE FROM uploaded_documents WHERE id = ?').bind(String(d['id'])).run();
      deletedTempDocs++;
    }

    const oldTrash = await env.DB.prepare(
      'SELECT id FROM chat_threads WHERE deleted_at IS NOT NULL AND deleted_at < ? LIMIT 100',
    )
      .bind(trashCutoff)
      .all<Record<string, unknown>>();

    for (const t of oldTrash.results) {
      await env.DB.prepare('DELETE FROM chat_messages WHERE thread_id = ?').bind(String(t['id'])).run();
      await env.DB.prepare('DELETE FROM chat_threads WHERE id = ?').bind(String(t['id'])).run();
      purgedTrashThreads++;
    }
  } catch {
    // Cleanup is best-effort
  }

  return { deletedTempDocs, purgedTrashThreads };
}
