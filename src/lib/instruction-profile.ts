import { PRESET_INSTRUCTIONS } from './ai-router';

export type InstructionMode = 'off' | 'custom_only' | 'preset';

export interface CustomInstructionEntry {
  id: string;
  name: string;
  text: string;
  updatedAt: number;
}

export interface UserInstructionProfile {
  mode: InstructionMode;
  presetId: string;
  /** Per-preset custom addendum text, independent for each preset id. */
  presetAddons: Record<string, string>;
  /** Multiple saved pure-custom instructions (used when mode === 'custom_only'). */
  customProfiles: CustomInstructionEntry[];
  /** Currently selected pure-custom instruction id. */
  activeCustomId: string;
  updatedAt: number;
}

export const DEFAULT_CUSTOM_PROFILE_ID = 'custom-1';

export function normalizeInstructionMode(raw: unknown): InstructionMode {
  if (raw === 'off' || raw === 'custom_only' || raw === 'preset') {
    return raw;
  }
  return 'preset';
}

export function createDefaultInstructionProfile(now = Date.now()): UserInstructionProfile {
  return {
    mode: 'preset',
    presetId: 'default',
    presetAddons: {},
    customProfiles: [
      {
        id: DEFAULT_CUSTOM_PROFILE_ID,
        name: 'Kustom 1',
        text: '',
        updatedAt: now,
      },
    ],
    activeCustomId: DEFAULT_CUSTOM_PROFILE_ID,
    updatedAt: now,
  };
}

export function sanitizeInstructionProfile(
  raw: unknown,
  fallbackNow = Date.now(),
): UserInstructionProfile {
  const base = createDefaultInstructionProfile(fallbackNow);
  if (!raw || typeof raw !== 'object') return base;

  const obj = raw as Record<string, unknown>;
  const mode = normalizeInstructionMode(obj['mode']);
  const rawPresetId = typeof obj['presetId'] === 'string' && obj['presetId'].trim()
    ? obj['presetId'].trim().slice(0, 64)
    : 'default';
  const validPreset = PRESET_INSTRUCTIONS.some((p) => p.id === rawPresetId) ? rawPresetId : 'default';

  const presetAddons: Record<string, string> = {};
  if (obj['presetAddons'] && typeof obj['presetAddons'] === 'object') {
    for (const [k, v] of Object.entries(obj['presetAddons'] as Record<string, unknown>)) {
      if (typeof v === 'string' && k.trim()) {
        presetAddons[k.trim().slice(0, 64)] = v.slice(0, 1500);
      }
    }
  }

  const customProfiles: CustomInstructionEntry[] = [];
  if (Array.isArray(obj['customProfiles'])) {
    const seen = new Set<string>();
    for (const item of (obj['customProfiles'] as unknown[]).slice(0, 20)) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const id = typeof rec['id'] === 'string' && rec['id'].trim()
        ? rec['id'].trim().slice(0, 64)
        : `custom-${customProfiles.length + 1}`;
      if (seen.has(id)) continue;
      seen.add(id);
      const name = typeof rec['name'] === 'string' && rec['name'].trim()
        ? rec['name'].trim().slice(0, 48)
        : `Kustom ${customProfiles.length + 1}`;
      const text = typeof rec['text'] === 'string' ? rec['text'].slice(0, 2000) : '';
      const updatedAt = typeof rec['updatedAt'] === 'number' && Number.isFinite(rec['updatedAt'])
        ? rec['updatedAt']
        : fallbackNow;
      customProfiles.push({ id, name, text, updatedAt });
    }
  }

  if (customProfiles.length === 0) {
    customProfiles.push(base.customProfiles[0]);
  }

  const rawActiveCustomId = typeof obj['activeCustomId'] === 'string' ? obj['activeCustomId'].trim() : '';
  const activeCustomId = customProfiles.some((c) => c.id === rawActiveCustomId)
    ? rawActiveCustomId
    : customProfiles[0].id;

  const updatedAt = typeof obj['updatedAt'] === 'number' && Number.isFinite(obj['updatedAt'])
    ? obj['updatedAt']
    : fallbackNow;

  return {
    mode,
    presetId: validPreset,
    presetAddons,
    customProfiles,
    activeCustomId,
    updatedAt,
  };
}

export function getActiveCustomEntry(profile: UserInstructionProfile): CustomInstructionEntry {
  return (
    profile.customProfiles.find((c) => c.id === profile.activeCustomId) ??
    profile.customProfiles[0] ?? {
      id: DEFAULT_CUSTOM_PROFILE_ID,
      name: 'Kustom 1',
      text: '',
      updatedAt: profile.updatedAt,
    }
  );
}

export function getActivePresetAddon(profile: UserInstructionProfile, presetId = profile.presetId): string {
  return profile.presetAddons[presetId] ?? '';
}

export interface ResolvedInstructionPrompt {
  mode: InstructionMode;
  presetDirective: string;
  customText: string;
  systemBlocks: string[];
}

/**
 * Resolves exact prompt directives sent to the AI model for all 3 modes:
 * - 'off': sends ZERO preset and ZERO custom instruction (preserves saved drafts).
 * - 'custom_only': sends ONLY pure custom text with ZERO preset injection.
 * - 'preset': sends chosen preset directive + optional per-preset addendum text.
 */
export function resolveEffectiveInstructionForPrompt(params: {
  instructionMode: unknown;
  presetInstructionId?: string;
  customInstruction?: string;
}): ResolvedInstructionPrompt {
  const mode = normalizeInstructionMode(params.instructionMode);
  const customText = String(params.customInstruction ?? '').trim().slice(0, 2000);

  if (mode === 'off') {
    return {
      mode: 'off',
      presetDirective: '',
      customText: '',
      systemBlocks: [],
    };
  }

  if (mode === 'custom_only') {
    return {
      mode: 'custom_only',
      presetDirective: '',
      customText,
      systemBlocks: customText ? [`Instruksi Khusus Pengguna (Murni Tanpa Preset):\n${customText}`] : [],
    };
  }

  const presetId = String(params.presetInstructionId ?? 'default').trim();
  const presetObj = PRESET_INSTRUCTIONS.find((p) => p.id === presetId) ?? PRESET_INSTRUCTIONS[0];
  const presetDirective = presetObj ? presetObj.directive : '';
  const systemBlocks: string[] = [];
  if (presetDirective) {
    systemBlocks.push(`Gaya Preset (${presetObj.shortLabel}): ${presetDirective}`);
  }
  if (customText) {
    systemBlocks.push(`Instruksi Tambahan Preset:\n${customText}`);
  }
  return {
    mode: 'preset',
    presetDirective,
    customText,
    systemBlocks,
  };
}

/**
 * Merges local and remote instruction profiles for logged-in cross-device sync.
 * Newer profile wins for top-level mode/selection, while distinct custom entries
 * and non-empty per-preset addons are merged safely without losing user drafts.
 */
export function mergeInstructionProfiles(
  local: UserInstructionProfile,
  remote: UserInstructionProfile | null,
): UserInstructionProfile {
  if (!remote) return local;
  const primary = remote.updatedAt >= local.updatedAt ? remote : local;
  const secondary = remote.updatedAt >= local.updatedAt ? local : remote;

  const mergedAddons: Record<string, string> = { ...secondary.presetAddons };
  for (const [k, v] of Object.entries(primary.presetAddons)) {
    mergedAddons[k] = v;
  }

  const customMap = new Map<string, CustomInstructionEntry>();
  for (const entry of secondary.customProfiles) {
    customMap.set(entry.id, entry);
  }
  for (const entry of primary.customProfiles) {
    const prev = customMap.get(entry.id);
    if (!prev || entry.updatedAt >= prev.updatedAt) {
      customMap.set(entry.id, entry);
    }
  }
  const mergedCustoms = Array.from(customMap.values()).slice(0, 20);
  const activeCustomId = mergedCustoms.some((c) => c.id === primary.activeCustomId)
    ? primary.activeCustomId
    : mergedCustoms[0]?.id ?? DEFAULT_CUSTOM_PROFILE_ID;

  return {
    mode: primary.mode,
    presetId: primary.presetId,
    presetAddons: mergedAddons,
    customProfiles: mergedCustoms.length > 0 ? mergedCustoms : createDefaultInstructionProfile().customProfiles,
    activeCustomId,
    updatedAt: Math.max(local.updatedAt, remote.updatedAt),
  };
}
