import { EdgeEnv } from './cloudflare-types';
import {
  checkAndIncrementHashCreateAbuse,
  consumeQuota,
  createOrTouchAnonAccount,
  deletePersonaForOidc,
  findAnonAccountByHash,
  findCollabRoomByCodeOrId,
  getInstructionProfileForOidc,
  kvDeleteKey,
  kvGetString,
  kvPutString,
  listCollabRoomsForOwner,
  listPersonasForOidc,
  loadThreadsForOwner,
  OidcSessionRecord,
  PersistedPersonaRecord,
  PersistedThreadPayload,
  readQuotaSnapshot,
  saveCollabRoom,
  syncThreadsForOwner,
  upsertInstructionProfileForOidc,
  upsertPersonaForOidc,
} from './d1-store';
import {
  executeModelCompletion,
  ProviderChatMessage,
  queryHybridCloudflareRag,
  runBraveWebSearch,
  synthesizeVoiceTts,
  transcribeVoiceStt,
  verifyTurnstileToken,
} from './ai-providers';
import {
  AI_MODEL_CATALOG,
  getReasoningPromptDirective,
  normalizeGroundingProvider,
  normalizeReasoningMode,
  normalizeSourceMode,
  PRESET_INSTRUCTIONS,
  resolveSmartModel,
} from '../src/lib/ai-router';
import {
  normalizeInstructionMode,
  resolveEffectiveInstructionForPrompt,
} from '../src/lib/instruction-profile';
import {
  AI_CRAWLER_FULL_PATHS,
  AI_CRAWLER_SUMMARY_PATHS,
  buildLlmsFullText,
  buildLlmsSummaryText,
  buildRobotsTxt,
  buildSitemapXml,
} from '../src/lib/ai-crawler-docs';
import {
  buildOAuthCookie,
  createPkcePair,
  generateVikingSessionCode,
  HASH_SESSION_HEADER,
  normalizeSessionCode,
  OIDC_SESSION_COOKIE,
  OIDC_STATE_COOKIE,
  parseCookieHeader,
  randomBytesWeb,
  bytesToBase64Url,
  renderOAuthPopupCallbackHtml,
  sha256HexWeb,
} from '../src/lib/auth-session';
import {
  CollabAccessMode,
  CollabRoomPolicySpec,
  CollabVisibility,
  evaluateCollabAccess,
  generateCollabJoinCode,
  hashSecretValue,
} from '../src/lib/collab-policy';
import { buildDeepOptimizedMemory, MemoryTurnInput, PastThreadSummaryInput } from '../src/lib/memory-optimizer';
import { extractOfficeDocumentText, resolveSafeMimeType } from '../src/lib/office-text-extractor';
import { AccountQuotaTier, formatQuotaExceededMessage } from '../src/lib/quota-policy';
import {
  chunkUploadedDocumentText,
  getZodiacRagIndex,
  mergeHybridRagResults,
  retrieveStrictUploadedDocs,
  UploadedDocChunk,
} from '../src/lib/rag-engine';

function jsonRes(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...(extraHeaders ?? {}),
    },
  });
}

function getClientIp(request: Request): string {
  return (
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    '127.0.0.1'
  );
}

function stripBasePrefix(pathname: string): string {
  if (pathname === '/zodiak' || pathname === '/zodiak/') return '/';
  if (pathname.startsWith('/zodiak/')) return pathname.slice('/zodiak'.length);
  return pathname;
}

async function resolveActor(
  request: Request,
  env: EdgeEnv,
): Promise<{
  tier: AccountQuotaTier;
  actorKey: string;
  ownerKey: string | null;
  oidcSession: OidcSessionRecord | null;
  sessionCodeHash: string | null;
  ipHash: string;
}> {
  const ipHash = await sha256HexWeb(`ip:${getClientIp(request)}`);
  const cookies = parseCookieHeader(request.headers.get('cookie'));
  const sid = cookies[OIDC_SESSION_COOKIE];

  if (sid) {
    const raw = await kvGetString(env, `oidc:sid:${sid}`);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as OidcSessionRecord;
        if (parsed.expiresAt > Date.now()) {
          return {
            tier: 'oidc',
            actorKey: `oidc:${parsed.sub}`,
            ownerKey: `oidc:${parsed.sub}`,
            oidcSession: parsed,
            sessionCodeHash: null,
            ipHash,
          };
        }
      } catch {
        // Ignore invalid session JSON
      }
    }
  }

  const rawCode = normalizeSessionCode(request.headers.get(HASH_SESSION_HEADER));
  if (rawCode) {
    const codeHash = await sha256HexWeb(rawCode);
    return {
      tier: 'hash',
      actorKey: `hash:${codeHash.slice(0, 24)}`,
      ownerKey: `hash:${codeHash}`,
      oidcSession: null,
      sessionCodeHash: codeHash,
      ipHash,
    };
  }

  return {
    tier: 'guest',
    actorKey: `guest:${ipHash.slice(0, 24)}`,
    ownerKey: null,
    oidcSession: null,
    sessionCodeHash: null,
    ipHash,
  };
}

function buildPublicRoomSummary(room: CollabRoomPolicySpec, generatedAccessKey?: string | null) {
  return {
    id: room.id,
    joinCode: room.joinCode,
    title: room.title,
    ownerName: room.ownerName,
    visibility: room.visibility,
    accessMode: room.accessMode,
    waitingRoomEnabled: room.waitingRoomEnabled,
    allowGuestPrompt: room.allowGuestPrompt,
    requireNickname: room.requireNickname,
    isActive: room.isActive,
    isRevoked: room.isRevoked,
    expiresAt: room.expiresAt,
    accessKeysCount: room.accessKeys.length,
    generatedAccessKey: generatedAccessKey ?? null,
  };
}

function buildFallbackFollowUps(sourceMode: string, lang: 'id' | 'en'): string[] {
  if (lang === 'en') {
    if (sourceMode === 'dokumen') {
      return [
        'Summarize key dates and facts strictly from my uploaded document',
        'Which parts of the uploaded document still need clarification?',
      ];
    }
    return [
      'Explain the practical communication pattern behind this placement',
      'Compare the Tropical and Sidereal Lahiri perspectives for this topic',
    ];
  }
  if (sourceMode === 'dokumen') {
    return [
      'Ringkas poin angka dan fakta terpenting hanya dari dokumen yang saya unggah',
      'Bagian mana dari dokumen unggahan yang masih perlu klarifikasi lebih lanjut?',
    ];
  }
  return [
    'Jelaskan pola komunikasi praktis dari sudut pandang dua lensa',
    'Bandingkan pembacaan Tropis dan Sidereal Lahiri untuk topik ini',
  ];
}

export async function handleEdgeApiRequest(request: Request, env: EdgeEnv): Promise<Response | null> {
  const url = new URL(request.url);
  const path = stripBasePrefix(url.pathname);
  const isSubpath = url.pathname === '/zodiak' || url.pathname.startsWith('/zodiak/');
  const publicBase = `${url.origin}${isSubpath ? '/zodiak' : ''}`;

  if (request.method === 'GET' || request.method === 'HEAD') {
    const cleanPath = path.length > 1 ? path.replace(/\/+$/, '') : path;
    if (AI_CRAWLER_SUMMARY_PATHS.has(cleanPath)) {
      return new Response(buildLlmsSummaryText(publicBase), {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
          'X-Robots-Tag': 'index, follow',
        },
      });
    }
    if (AI_CRAWLER_FULL_PATHS.has(cleanPath)) {
      return new Response(buildLlmsFullText(publicBase), {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
          'X-Robots-Tag': 'index, follow',
        },
      });
    }
    if (cleanPath === '/robots.txt') {
      return new Response(buildRobotsTxt(publicBase), {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }
    if (cleanPath === '/sitemap.xml') {
      return new Response(buildSitemapXml(publicBase), {
        status: 200,
        headers: {
          'Content-Type': 'application/xml; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }
  }

  if (path === '/auth/callback' && request.method === 'GET') {
    return handleOidcCallback(request, env, url);
  }

  if (!path.startsWith('/api/')) {
    return null;
  }

  const rag = getZodiacRagIndex();
  const actor = await resolveActor(request, env);

  // GET /api/config
  if (path === '/api/config' && request.method === 'GET') {
    const quota = await readQuotaSnapshot(env, actor.tier, actor.actorKey);
    return jsonRes({
      models: AI_MODEL_CATALOG,
      presets: PRESET_INSTRUCTIONS,
      turnstileSiteKey: env.TURNSTILE_SITE_KEY || '',
      turnstileEnforced: Boolean(env.TURNSTILE_SECRET_KEY),
      oidcConfigured: Boolean(env.OIDC_CLIENT_ID && env.OIDC_CLIENT_SECRET),
      providers: {
        workersAi: Boolean(env.AI),
        gemini: Boolean(env.GEMINI_API_KEY),
        huggingface: Boolean(env.HF_API_TOKEN),
        selfHosted: Boolean(env.UNUL_INFERENCE_URL),
        braveSearch: Boolean(env.BRAVE_API_KEY),
        azureTts: Boolean(env.AZURE_SPEECH_KEY && env.AZURE_SPEECH_REGION),
        aiSearch: Boolean(env.CF_ACCOUNT_ID && env.CF_AI_SEARCH_INDEX && env.CF_API_TOKEN),
        vectorize: Boolean(env.VECTORIZE),
        d1: Boolean(env.DB),
      },
      quota,
    });
  }

  // GET /api/catalog
  if (path === '/api/catalog' && request.method === 'GET') {
    return jsonRes(rag.catalog);
  }

  // GET /api/auth/status
  if (path === '/api/auth/status' && request.method === 'GET') {
    const quota = await readQuotaSnapshot(env, actor.tier, actor.actorKey);
    return jsonRes({
      connected: Boolean(actor.oidcSession),
      authMode: actor.tier,
      user: actor.oidcSession
        ? {
            sub: actor.oidcSession.sub,
            name: actor.oidcSession.name,
            email: actor.oidcSession.email,
          }
        : null,
      quota,
    });
  }

  // GET /api/auth/url
  if (path === '/api/auth/url' && request.method === 'GET') {
    if (!env.OIDC_CLIENT_ID || !env.OIDC_CLIENT_SECRET) {
      return jsonRes(
        { error: 'Login VZ Account belum dikonfigurasi pada server ini.' },
        503,
      );
    }
    const issuer = (env.OIDC_ISSUER || 'https://accounts.vz.gay').replace(/\/$/, '');
    const appOrigin = url.origin;
    const isSubpath = url.pathname.startsWith('/zodiak/');
    const redirectUri = `${appOrigin}${isSubpath ? '/zodiak' : ''}/auth/callback`;
    const state = bytesToBase64Url(randomBytesWeb(24));
    const pkce = await createPkcePair();

    await kvPutString(
      env,
      `oidc:state:${state}`,
      JSON.stringify({ verifier: pkce.verifier, redirectUri, createdAt: Date.now() }),
      600,
    );

    const authUrl = new URL(`${issuer}/oauth/authorize`);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('client_id', env.OIDC_CLIENT_ID);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('scope', env.OIDC_SCOPES || 'openid profile email');
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('code_challenge', pkce.challenge);
    authUrl.searchParams.set('code_challenge_method', 'S256');

    return jsonRes(
      { url: authUrl.toString() },
      200,
      { 'Set-Cookie': buildOAuthCookie(OIDC_STATE_COOKIE, state, { maxAgeSeconds: 600 }) },
    );
  }

  // POST /api/auth/logout
  if (path === '/api/auth/logout' && request.method === 'POST') {
    const cookies = parseCookieHeader(request.headers.get('cookie'));
    if (cookies[OIDC_SESSION_COOKIE]) {
      await kvDeleteKey(env, `oidc:sid:${cookies[OIDC_SESSION_COOKIE]}`);
    }
    return jsonRes(
      { ok: true },
      200,
      { 'Set-Cookie': buildOAuthCookie(OIDC_SESSION_COOKIE, '', { maxAgeSeconds: 0 }) },
    );
  }

  // POST /api/session-code/create
  if (path === '/api/session-code/create' && request.method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const validTs = await verifyTurnstileToken(
      env,
      typeof body['turnstileToken'] === 'string' ? body['turnstileToken'] : undefined,
      getClientIp(request),
    );
    if (!validTs) {
      return jsonRes(
        { error: 'Verifikasi Cloudflare Turnstile diperlukan untuk membuat kode sesi baru.', requireTurnstile: true },
        403,
      );
    }

    const abuse = await checkAndIncrementHashCreateAbuse(env, actor.ipHash);
    if (!abuse.allowed) {
      return jsonRes({ error: abuse.reason }, 429);
    }

    const sessionCode = generateVikingSessionCode();
    const codeHash = await sha256HexWeb(sessionCode);
    const created = await createOrTouchAnonAccount(env, codeHash, actor.ipHash);
    const quota = await readQuotaSnapshot(env, 'hash', `hash:${codeHash.slice(0, 24)}`);

    return jsonRes({
      sessionCode,
      storageMode: created.storageMode,
      quota,
    });
  }

  // POST /api/session-code/restore
  if (path === '/api/session-code/restore' && request.method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const normalized = normalizeSessionCode(typeof body['sessionCode'] === 'string' ? body['sessionCode'] : '');
    if (!normalized) {
      return jsonRes({ error: 'Format kode sesi tidak valid. Gunakan format ZK-XXXX-XXXX-XXXX-XXXX.' }, 400);
    }
    const codeHash = await sha256HexWeb(normalized);
    const exists = await findAnonAccountByHash(env, codeHash);
    if (!exists) {
      await createOrTouchAnonAccount(env, codeHash, actor.ipHash);
    }
    const threads = await loadThreadsForOwner(env, `hash:${codeHash}`);
    const quota = await readQuotaSnapshot(env, 'hash', `hash:${codeHash.slice(0, 24)}`);

    return jsonRes({
      sessionCode: normalized,
      storageMode: env.DB ? 'd1' : 'local_only',
      threads,
      quota,
    });
  }

  // POST /api/sync/sessions
  if (path === '/api/sync/sessions' && request.method === 'POST') {
    if (!actor.ownerKey) {
      return jsonRes({ storageMode: 'local_only', threads: [], syncedAt: Date.now() });
    }
    const body = (await request.json().catch(() => ({}))) as { threads?: PersistedThreadPayload[] };
    const incoming = Array.isArray(body.threads) ? body.threads : [];
    const synced = await syncThreadsForOwner(env, actor.ownerKey, incoming);
    return jsonRes({
      storageMode: synced.storageMode,
      threads: synced.threads,
      syncedAt: Date.now(),
    });
  }

  // Personas CRUD (OIDC-gated)
  if (path === '/api/personas' && request.method === 'GET') {
    if (!actor.oidcSession) return jsonRes({ error: 'Masuk dengan VZ Account untuk mengelola persona.' }, 401);
    const personas = await listPersonasForOidc(env, actor.oidcSession.sub);
    return jsonRes({ personas });
  }

  if (path === '/api/personas' && request.method === 'POST') {
    if (!actor.oidcSession) return jsonRes({ error: 'Masuk dengan VZ Account untuk menyimpan persona.' }, 401);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const name = String(body['name'] ?? '').trim().slice(0, 80);
    const systemPrompt = String(body['systemPrompt'] ?? '').trim().slice(0, 4000);
    if (!name || !systemPrompt) {
      return jsonRes({ error: 'Nama persona dan instruksi sistem wajib diisi.' }, 400);
    }
    const now = Date.now();
    const record: PersistedPersonaRecord = {
      id: typeof body['id'] === 'string' && body['id'] ? body['id'] : `per-${now}-${Math.random().toString(36).slice(2, 6)}`,
      ownerOidcSub: actor.oidcSession.sub,
      name,
      description: String(body['description'] ?? '').trim().slice(0, 200),
      systemPrompt,
      defaultModelId: String(body['defaultModelId'] ?? 'auto'),
      defaultSourceMode: normalizeSourceMode(body['defaultSourceMode']),
      defaultReasoningMode: normalizeReasoningMode(body['defaultReasoningMode']),
      preferredVoice: String(body['preferredVoice'] ?? 'id-ID-GadisNeural'),
      createdAt: now,
      updatedAt: now,
    };
    const saved = await upsertPersonaForOidc(env, record);
    return jsonRes({ persona: saved });
  }

  if (path.startsWith('/api/personas/') && request.method === 'DELETE') {
    if (!actor.oidcSession) return jsonRes({ error: 'Autentikasi diperlukan.' }, 401);
    const id = decodeURIComponent(path.slice('/api/personas/'.length));
    await deletePersonaForOidc(env, actor.oidcSession.sub, id);
    return jsonRes({ ok: true });
  }

  // Custom Instruction Profile Sync (OIDC logged-in accounts only; non-logged-in stays browser-local)
  if (path === '/api/instructions/profile' && request.method === 'GET') {
    if (!actor.oidcSession) {
      return jsonRes({ error: 'Masuk dengan VZ Account untuk menyinkronkan instruksi khusus lintas perangkat.' }, 401);
    }
    const result = await getInstructionProfileForOidc(env, actor.oidcSession.sub);
    return jsonRes(result);
  }

  if (path === '/api/instructions/profile' && request.method === 'PUT') {
    if (!actor.oidcSession) {
      return jsonRes({ error: 'Masuk dengan VZ Account untuk menyimpan instruksi khusus lintas perangkat.' }, 401);
    }
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const saved = await upsertInstructionProfileForOidc(env, actor.oidcSession.sub, body['profile'] ?? body);
    return jsonRes(saved);
  }

  // POST /api/chat
  if (path === '/api/chat' && request.method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const message = String(body['message'] ?? '').trim();
    if (!message || message.length > 8000) {
      return jsonRes({ error: 'Pesan tidak boleh kosong atau melebihi 8.000 karakter.' }, 400);
    }

    const isNewSession = Boolean(body['isNewSession']);
    if (isNewSession && env.TURNSTILE_SECRET_KEY) {
      const okTs = await verifyTurnstileToken(
        env,
        typeof body['turnstileToken'] === 'string' ? body['turnstileToken'] : undefined,
        getClientIp(request),
      );
      if (!okTs) {
        return jsonRes(
          { error: 'Verifikasi Cloudflare Turnstile diperlukan untuk memulai sesi baru.', requireTurnstile: true },
          403,
        );
      }
    }

    const quotaCheck = await consumeQuota(env, actor.tier, actor.actorKey);
    if (!quotaCheck.allowed) {
      return jsonRes(
        { error: formatQuotaExceededMessage(quotaCheck.snapshot), quota: quotaCheck.snapshot },
        429,
      );
    }

    const lens = String(body['lens'] ?? 'seimbang');
    const uiLang = body['uiLang'] === 'en' ? 'en' : 'id';
    const sourceMode = normalizeSourceMode(body['sourceMode']);
    const reasoningMode = normalizeReasoningMode(body['reasoningMode']);
    const groundingProvider = normalizeGroundingProvider(body['groundingProvider']);
    const requestedModelId = String(body['modelId'] ?? 'auto');
    const instructionMode = normalizeInstructionMode(body['instructionMode']);
    const presetId = String(body['presetInstructionId'] ?? 'default');
    const customInstruction = String(body['customInstruction'] ?? '').trim().slice(0, 2000);
    const personaId = typeof body['personaId'] === 'string' ? body['personaId'] : null;

    const history = Array.isArray(body['history']) ? (body['history'] as MemoryTurnInput[]) : [];
    const pastThreads = Array.isArray(body['pastThreads'])
      ? (body['pastThreads'] as PastThreadSummaryInput[])
      : [];
    const uploadedDocChunks = Array.isArray(body['uploadedDocChunks'])
      ? (body['uploadedDocChunks'] as UploadedDocChunk[])
      : [];
    const quoted = body['quotedMessage'] as { excerpt?: string; isPartialSelection?: boolean } | undefined;

    const memory = buildDeepOptimizedMemory(history, pastThreads);

    let contextPrompt = '';
    let citations: { id: string; title: string; category: string; excerpt: string; score: number }[] = [];
    let deterministicNotes: string[] = [];
    let braveSources: { title: string; url: string; snippet?: string }[] = [];

    if (sourceMode === 'dokumen') {
      const docRet = retrieveStrictUploadedDocs(message, uploadedDocChunks);
      contextPrompt = docRet.contextPrompt;
      citations = docRet.citations;
    } else if (sourceMode === 'korpus') {
      const bm25 = rag.retrieve(message, 6);
      const edgeHits = await queryHybridCloudflareRag(env, message);
      const merged = mergeHybridRagResults(bm25, edgeHits, 7);
      contextPrompt = merged.contextPrompt;
      citations = merged.citations;
      deterministicNotes = merged.deterministicNotes;
    } else if (sourceMode === 'web') {
      if (groundingProvider === 'brave' && env.BRAVE_API_KEY) {
        const brave = await runBraveWebSearch(env, message);
        braveSources = brave.sources;
        contextPrompt = brave.contextText;
      }
    }

    let personaDirective = '';
    if (personaId && actor.oidcSession) {
      const personas = await listPersonasForOidc(env, actor.oidcSession.sub);
      const activePersona = personas.find((p) => p.id === personaId);
      if (activePersona) {
        personaDirective = `Persona Aktif (${activePersona.name}):\n${activePersona.systemPrompt}`;
      }
    }

    const resolvedInstruction = resolveEffectiveInstructionForPrompt({
      instructionMode,
      presetInstructionId: presetId,
      customInstruction,
    });
    const lensDirective =
      lens === 'simbolis'
        ? 'Fokus Lensa Simbolis: dalami arketipe, dekan, rumah, planet, dan sinastri secara terstruktur.'
        : lens === 'ilmiah'
          ? 'Fokus Lensa Ilmiah: soroti bukti empiris, mekanisme astronomi, dan psikologi kognitif secara objektif.'
          : 'Pendekatan Dua Lensa (Seimbang): gabungkan presisi struktur simbolik zodiak dengan refleksi ilmiah dan perilaku nyata.';

    const langDirective =
      uiLang === 'en'
        ? 'Respond primarily in natural, clear English unless the user explicitly writes in Indonesian.'
        : 'Jawab dalam Bahasa Indonesia yang jernih dan natural kecuali pengguna menulis dalam bahasa lain.';

    const systemParts = [
      sourceMode === 'murni'
        ? 'Kamu adalah asisten AI yang cerdas, jernih, dan jujur bernama Cakrawala Zodiak.'
        : rag.systemInstructionBase,
      langDirective,
      sourceMode === 'korpus' ? lensDirective : '',
      ...resolvedInstruction.systemBlocks,
      personaDirective,
      getReasoningPromptDirective(reasoningMode),
      memory.memoryDigest ? `### Memori Percakapan Teroptimasi:\n${memory.memoryDigest}` : '',
      contextPrompt,
    ].filter(Boolean);

    const route = resolveSmartModel({
      requestedModelId,
      prompt: message,
      reasoningMode,
      sourceMode,
      historyCount: history.length,
      hasUploadedDocs: uploadedDocChunks.length > 0,
      providers: {
        hasWorkersAi: Boolean(env.AI),
        hasGemini: Boolean(env.GEMINI_API_KEY),
        hasHuggingFace: Boolean(env.HF_API_TOKEN),
        hasSelfHosted: Boolean(env.UNUL_INFERENCE_URL),
      },
    });

    const userContent = quoted?.excerpt
      ? `[Konteks Kutipan yang Dibalas: "${quoted.excerpt}"]\n\n${message}`
      : message;

    const providerMessages: ProviderChatMessage[] = [
      { role: 'system', content: systemParts.join('\n\n') },
      ...memory.verbatimTurns.map((t) => ({ role: t.role, content: t.content })),
      { role: 'user', content: userContent },
    ];

    try {
      const completion = await executeModelCompletion({
        env,
        route,
        messages: providerMessages,
        useGoogleWebGrounding: sourceMode === 'web' && groundingProvider === 'google',
        braveSources,
      });

      return jsonRes({
        reply: completion.reply,
        citations,
        webSources: completion.webSources,
        deterministicNotes,
        suggestedFollowUps: buildFallbackFollowUps(sourceMode, uiLang),
        modelUsed: completion.modelUsed,
        providerUsed: completion.providerUsed,
        routeReason: route.routeReason,
        reasoningTrace: completion.reasoningTrace,
        memoryStats: memory.stats,
        quota: quotaCheck.snapshot,
      });
    } catch {
      return jsonRes(
        {
          error: 'Asisten AI sedang sibuk atau belum dikonfigurasi. Silakan coba lagi beberapa saat lagi.',
          quota: quotaCheck.snapshot,
        },
        503,
      );
    }
  }

  // POST /api/analyze-document
  if (path === '/api/analyze-document' && request.method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const fileName = String(body['fileName'] ?? '').trim();
    const base64Data = String(body['base64Data'] ?? '');
    const question = String(body['question'] ?? 'Ringkas poin utama dokumen ini.').trim();
    const mode = String(body['mode'] ?? 'ringkasan');

    const safeMime = resolveSafeMimeType(fileName);
    if (!safeMime || !base64Data) {
      return jsonRes({ error: 'Format berkas tidak didukung atau berkas kosong.' }, 400);
    }

    const quotaCheck = await consumeQuota(env, actor.tier, actor.actorKey);
    if (!quotaCheck.allowed) {
      return jsonRes(
        { error: formatQuotaExceededMessage(quotaCheck.snapshot), quota: quotaCheck.snapshot },
        429,
      );
    }

    const bin = atob(base64Data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    if (bytes.byteLength > 10 * 1024 * 1024) {
      return jsonRes({ error: 'Ukuran berkas melebihi batas maksimal 10 MB.' }, 413);
    }

    const docId = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (env.R2_TEMP) {
      try {
        await env.R2_TEMP.put(`temp/${docId}/${fileName}`, bytes);
      } catch {
        // Optional temp storage
      }
    }

    let extractedText = '';
    if (safeMime === 'text/plain' || safeMime === 'text/markdown' || safeMime === 'text/csv' || safeMime === 'application/json') {
      extractedText = new TextDecoder().decode(bytes);
    } else if (safeMime.includes('officedocument')) {
      extractedText = extractOfficeDocumentText(bytes, fileName);
    } else {
      extractedText = `Dokumen PDF: ${fileName} (${bytes.byteLength} bytes).`;
    }

    const indexedChunks = chunkUploadedDocumentText(extractedText, fileName, docId);
    const excerptForModel = extractedText.slice(0, 14000);

    const route = resolveSmartModel({
      requestedModelId: 'auto',
      prompt: question,
      reasoningMode: 'low',
      sourceMode: 'dokumen',
      historyCount: 0,
      hasUploadedDocs: true,
      providers: {
        hasWorkersAi: Boolean(env.AI),
        hasGemini: Boolean(env.GEMINI_API_KEY),
        hasHuggingFace: Boolean(env.HF_API_TOKEN),
        hasSelfHosted: Boolean(env.UNUL_INFERENCE_URL),
      },
    });

    const promptText =
      `Analisis dokumen "${fileName}" (mode: ${mode}).\n` +
      `Pertanyaan pengguna: ${question}\n\n` +
      `Kembalikan JSON valid dengan struktur: {"summary":"...","keyPoints":["..."],"extractedData":[{"label":"...","value":"..."}],"answer":"...","zodiacInsight":"..."}.\n\n` +
      `Isi dokumen:\n${excerptForModel}`;

    let parsed = {
      summary: excerptForModel.slice(0, 320) || `Berkas ${fileName} berhasil diindeks.`,
      keyPoints: ['Berkas telah diindeks dan siap ditanyakan pada Mode Dokumen Saja.'],
      extractedData: [{ label: 'Nama Berkas', value: fileName }],
      answer: 'Berkas telah diproses. Anda dapat mengajukan pertanyaan lanjutan langsung di Mode Dokumen Saja.',
      zodiacInsight: 'Gunakan hasil ekstraksi dokumen ini sebagai bahan refleksi objektif.',
    };

    try {
      const comp = await executeModelCompletion({
        env,
        route,
        messages: [
          {
            role: 'system',
            content:
              'Kamu adalah analis dokumen presisi. Jawab HANYA dari teks dokumen yang diberikan dan keluarkan JSON murni tanpa pagar markdown.',
          },
          { role: 'user', content: promptText },
        ],
        useGoogleWebGrounding: false,
        braveSources: [],
      });
      const jsonMatch = comp.reply.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const obj = JSON.parse(jsonMatch[0]) as Partial<typeof parsed>;
        parsed = {
          summary: obj.summary || parsed.summary,
          keyPoints: Array.isArray(obj.keyPoints) ? obj.keyPoints : parsed.keyPoints,
          extractedData: Array.isArray(obj.extractedData) ? obj.extractedData : parsed.extractedData,
          answer: obj.answer || parsed.answer,
          zodiacInsight: obj.zodiacInsight || parsed.zodiacInsight,
        };
      } else if (comp.reply) {
        parsed.summary = comp.reply;
      }
    } catch {
      // Keep safe deterministic fallback
    }

    return jsonRes({
      docId,
      fileName,
      fileTypeLabel: safeMime.includes('pdf') ? 'PDF' : safeMime.includes('officedocument') ? 'Office Document' : 'Teks / Data',
      fileSizeBytes: bytes.byteLength,
      indexedChunksCount: indexedChunks.length,
      indexedChunks,
      ...parsed,
      quota: quotaCheck.snapshot,
    });
  }

  // Voice TTS & STT
  if (path === '/api/voice/tts' && request.method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    try {
      const res = await synthesizeVoiceTts(
        env,
        String(body['text'] ?? ''),
        typeof body['voice'] === 'string' ? body['voice'] : 'id-ID-GadisNeural',
        typeof body['lang'] === 'string' ? body['lang'] : 'id-ID',
      );
      return jsonRes(res);
    } catch (err) {
      return jsonRes({ error: err instanceof Error ? err.message : 'TTS tidak tersedia.' }, 503);
    }
  }

  if (path === '/api/voice/stt' && request.method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    try {
      const res = await transcribeVoiceStt(
        env,
        String(body['audioBase64'] ?? ''),
        String(body['mimeType'] ?? 'audio/webm'),
      );
      return jsonRes(res);
    } catch (err) {
      return jsonRes({ error: err instanceof Error ? err.message : 'STT tidak tersedia.' }, 503);
    }
  }

  // Collaborative Rooms API
  if (path === '/api/collab/rooms' && request.method === 'GET') {
    if (!actor.oidcSession) {
      return jsonRes({ rooms: [], canCreate: false });
    }
    const rooms = await listCollabRoomsForOwner(env, actor.oidcSession.sub);
    return jsonRes({ rooms: rooms.map((r) => buildPublicRoomSummary(r)), canCreate: true });
  }

  if (path === '/api/collab/rooms' && request.method === 'POST') {
    if (!actor.oidcSession) {
      return jsonRes({ error: 'Masuk dengan VZ Account untuk membuat ruang kolaborasi.' }, 401);
    }
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const title = String(body['title'] ?? 'Ruang Diskusi Zodiak').trim().slice(0, 80);
    const visibility = (String(body['visibility'] ?? 'unlisted') as CollabVisibility);
    const accessMode = (String(body['accessMode'] ?? 'open') as CollabAccessMode);
    const pin = typeof body['pin'] === 'string' ? body['pin'].trim() : '';
    const expiresInHours = Math.min(168, Math.max(1, Number(body['expiresInHours'] ?? 24)));
    const allowedEmails = Array.isArray(body['allowedEmails'])
      ? (body['allowedEmails'] as unknown[]).map((e) => String(e).trim()).filter(Boolean)
      : [];

    const now = Date.now();
    const roomId = `rm-${now}-${Math.random().toString(36).slice(2, 6)}`;
    const joinCode = generateCollabJoinCode();
    const pinHash = accessMode === 'pin' && pin ? await hashSecretValue(pin) : null;

    let generatedAccessKey: string | null = null;
    const accessKeys: CollabRoomPolicySpec['accessKeys'] = [];
    if (accessMode === 'key') {
      generatedAccessKey = `ZKKEY-${generateCollabJoinCode()}`;
      accessKeys.push({
        id: `key-${now}`,
        label: 'Kunci Utama',
        keyHash: await hashSecretValue(generatedAccessKey),
        maxUses: Math.max(1, Number(body['keyMaxUses'] ?? 25)),
        usedCount: 0,
        revoked: false,
      });
    }

    const room: CollabRoomPolicySpec = {
      id: roomId,
      joinCode,
      ownerOidcSub: actor.oidcSession.sub,
      ownerName: actor.oidcSession.name,
      title,
      visibility,
      accessMode,
      pinHash,
      waitingRoomEnabled: Boolean(body['waitingRoomEnabled']),
      allowGuestPrompt: body['allowGuestPrompt'] !== false,
      requireNickname: body['requireNickname'] !== false,
      allowedEmails,
      accessKeys,
      isActive: true,
      isRevoked: false,
      expiresAt: now + expiresInHours * 3600 * 1000,
      createdAt: now,
      updatedAt: now,
    };

    await saveCollabRoom(env, room);
    return jsonRes({ room: buildPublicRoomSummary(room, generatedAccessKey) });
  }

  if (path === '/api/collab/rooms/join' && request.method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const roomCode = String(body['roomCode'] ?? '').trim().toUpperCase();
    if (!roomCode) return jsonRes({ error: 'Masukkan kode ruang terlebih dahulu.' }, 400);

    const room = await findCollabRoomByCodeOrId(env, roomCode);
    if (!room) return jsonRes({ error: 'Ruang kolaborasi tidak ditemukan.' }, 404);

    const isOwner = Boolean(actor.oidcSession && actor.oidcSession.sub === room.ownerOidcSub);
    const decision = await evaluateCollabAccess(room, {
      isOwner,
      isAuthenticatedOidc: Boolean(actor.oidcSession),
      userEmail: actor.oidcSession?.email,
      guestNickname: typeof body['nickname'] === 'string' ? body['nickname'] : undefined,
      pin: typeof body['pin'] === 'string' ? body['pin'] : undefined,
      accessKey: typeof body['accessKey'] === 'string' ? body['accessKey'] : undefined,
    });

    if (!decision.allowed && decision.status !== 'waiting_room') {
      return jsonRes(
        {
          error: decision.reason,
          decisionStatus: decision.status,
          roomPreview: { title: room.title, accessMode: room.accessMode, requireNickname: room.requireNickname },
        },
        403,
      );
    }

    if (decision.matchedAccessKeyId) {
      const k = room.accessKeys.find((item) => item.id === decision.matchedAccessKeyId);
      if (k) {
        k.usedCount += 1;
        await saveCollabRoom(env, room);
      }
    }

    return jsonRes({
      status: decision.status === 'waiting_room' ? 'waiting_room' : 'admitted',
      isOwner,
      room: buildPublicRoomSummary(room),
    });
  }

  if (path.startsWith('/api/collab/rooms/') && path.endsWith('/ws') && env.COLLAB_ROOM) {
    const roomId = decodeURIComponent(path.slice('/api/collab/rooms/'.length, -'/ws'.length));
    const stub = env.COLLAB_ROOM.get(env.COLLAB_ROOM.idFromName(roomId));
    return stub.fetch(request);
  }

  if (path.startsWith('/api/collab/rooms/') && request.method === 'PATCH') {
    if (!actor.oidcSession) return jsonRes({ error: 'Autentikasi diperlukan.' }, 401);
    const roomId = decodeURIComponent(path.slice('/api/collab/rooms/'.length));
    const room = await findCollabRoomByCodeOrId(env, roomId);
    if (!room || room.ownerOidcSub !== actor.oidcSession.sub) {
      return jsonRes({ error: 'Ruang tidak ditemukan atau bukan milik Anda.' }, 404);
    }
    const patch = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    if (typeof patch['isActive'] === 'boolean') room.isActive = patch['isActive'];
    if (typeof patch['isRevoked'] === 'boolean') room.isRevoked = patch['isRevoked'];
    if (typeof patch['waitingRoomEnabled'] === 'boolean') room.waitingRoomEnabled = patch['waitingRoomEnabled'];
    if (typeof patch['allowGuestPrompt'] === 'boolean') room.allowGuestPrompt = patch['allowGuestPrompt'];
    room.updatedAt = Date.now();
    await saveCollabRoom(env, room);
    return jsonRes({ room: buildPublicRoomSummary(room) });
  }

  return jsonRes({ error: 'Endpoint tidak ditemukan.' }, 404);
}

async function handleOidcCallback(request: Request, env: EdgeEnv, url: URL): Promise<Response> {
  const html = (ok: boolean, reason?: string, cookie?: string) =>
    new Response(renderOAuthPopupCallbackHtml(ok, reason), {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        ...(cookie ? { 'Set-Cookie': cookie } : {}),
      },
    });

  if (!env.OIDC_CLIENT_ID || !env.OIDC_CLIENT_SECRET) {
    return html(false, 'OIDC belum dikonfigurasi.');
  }

  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookies = parseCookieHeader(request.headers.get('cookie'));

  if (!code || !state || cookies[OIDC_STATE_COOKIE] !== state) {
    return html(false, 'Validasi keamanan state OIDC gagal.');
  }

  const storedStateRaw = await kvGetString(env, `oidc:state:${state}`);
  await kvDeleteKey(env, `oidc:state:${state}`);
  if (!storedStateRaw) {
    return html(false, 'Sesi autentikasi kedaluwarsa.');
  }

  const storedState = JSON.parse(storedStateRaw) as { verifier: string; redirectUri: string };
  const issuer = (env.OIDC_ISSUER || 'https://accounts.vz.gay').replace(/\/$/, '');

  try {
    const tokenForm = new URLSearchParams();
    tokenForm.set('grant_type', 'authorization_code');
    tokenForm.set('code', code);
    tokenForm.set('redirect_uri', storedState.redirectUri);
    tokenForm.set('client_id', env.OIDC_CLIENT_ID);
    tokenForm.set('client_secret', env.OIDC_CLIENT_SECRET);
    tokenForm.set('code_verifier', storedState.verifier);

    const tokenResp = await fetch(`${issuer}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: tokenForm.toString(),
    });
    if (!tokenResp.ok) return html(false, 'Gagal menukar token akses OIDC.');

    const tokenData = (await tokenResp.json()) as { access_token?: string };
    if (!tokenData.access_token) return html(false, 'Token akses tidak diterima.');

    const userResp = await fetch(`${issuer}/oauth/userinfo`, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (!userResp.ok) return html(false, 'Gagal memuat profil pengguna.');

    const user = (await userResp.json()) as { sub?: string; name?: string; preferred_username?: string; email?: string };
    if (!user.sub) return html(false, 'Identitas pengguna tidak lengkap.');

    const sid = bytesToBase64Url(randomBytesWeb(32));
    const sessionRec: OidcSessionRecord = {
      sid,
      sub: user.sub,
      name: user.name || user.preferred_username || user.email || 'Pengguna',
      email: user.email || '',
      createdAt: Date.now(),
      expiresAt: Date.now() + 7 * 24 * 3600 * 1000,
    };
    await kvPutString(env, `oidc:sid:${sid}`, JSON.stringify(sessionRec), 7 * 24 * 3600);

    return html(
      true,
      '',
      buildOAuthCookie(OIDC_SESSION_COOKIE, sid, { maxAgeSeconds: 7 * 24 * 3600 }),
    );
  } catch {
    return html(false, 'Terjadi kesalahan saat menyelesaikan proses masuk.');
  }
}
