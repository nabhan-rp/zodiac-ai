import assert from 'node:assert/strict';
import test from 'node:test';
import { AI_MODEL_CATALOG, resolveSmartModel } from './ai-router';
import {
  generateVikingSessionCode,
  normalizeSessionCode,
  sha256HexWeb,
} from './auth-session';
import {
  evaluateCollabAccess,
  generateCollabJoinCode,
  hashSecretValue,
} from './collab-policy';
import { buildDeepOptimizedMemory } from './memory-optimizer';
import { evaluateQuotaSnapshot, QUOTA_LIMITS_BY_TIER } from './quota-policy';

test('AI_MODEL_CATALOG never contains paid Gemini models', () => {
  const forbidden = ['gemini-2.5-pro', 'gemini-3-pro', 'gemini-3.5-pro', 'carbon', 'neon', 'hydrogen'];
  for (const m of AI_MODEL_CATALOG) {
    for (const bad of forbidden) {
      assert.ok(!m.id.toLowerCase().includes(bad), `Forbidden model id found: ${m.id}`);
    }
  }
});

test('resolveSmartModel switches dynamically per turn for auto mode', () => {
  const providers = {
    hasWorkersAi: true,
    hasGemini: true,
    hasHuggingFace: false,
    hasSelfHosted: false,
  };

  const simple = resolveSmartModel({
    requestedModelId: 'auto',
    prompt: 'Apa elemen zodiak Aries?',
    reasoningMode: 'fast',
    sourceMode: 'korpus',
    historyCount: 0,
    hasUploadedDocs: false,
    providers,
  });
  assert.ok(simple.modelId.includes('8b') || simple.modelId.includes('flash-lite'));

  const coding = resolveSmartModel({
    requestedModelId: 'auto',
    prompt: 'Tolong tulis fungsi TypeScript untuk menghitung sudut aspek planet dengan unit test.',
    reasoningMode: 'fast',
    sourceMode: 'murni',
    historyCount: 2,
    hasUploadedDocs: false,
    providers,
  });
  assert.ok(coding.modelId.toLowerCase().includes('coder') || coding.modelId.toLowerCase().includes('qwen'));

  const hardReasoning = resolveSmartModel({
    requestedModelId: 'auto',
    prompt: 'Bandingkan secara mendalam sistem rumah Whole Sign vs Placidus serta kritik metodologis studi Shawn Carlson 1985.',
    reasoningMode: 'hard',
    sourceMode: 'korpus',
    historyCount: 6,
    hasUploadedDocs: false,
    providers,
  });
  assert.ok(hardReasoning.modelId.toLowerCase().includes('gpt-oss-120b'));
});

test('buildDeepOptimizedMemory preserves recent turns and merges up to 16 past threads', () => {
  const history = Array.from({ length: 12 }, (_, i) => ({
    role: (i % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
    content: `Pesan ke-${i + 1} membahas aspek Mars dan Saturnus dengan rincian yang cukup panjang.`,
  }));
  const pastThreads = Array.from({ length: 20 }, (_, i) => ({
    id: `t-${i}`,
    title: `Diskusi Zodiak #${i + 1}`,
    updatedAt: Date.now() - i * 1000,
    messages: [{ role: 'user' as const, content: `Pertanyaan lama ke-${i + 1}` }],
  }));

  const res = buildDeepOptimizedMemory(history, pastThreads);
  assert.ok(res.verbatimTurns.length <= 6);
  assert.equal(res.stats.pastThreadsMerged, 16);
  assert.ok(res.stats.compressedTurnsCount > 0);
});

test('Quota policy enforces exact 3-tier limits (guest 10/25/80, hash 15/40/150, oidc 60/200/800)', () => {
  assert.deepEqual(QUOTA_LIMITS_BY_TIER.guest, { window3h: 10, windowDay: 25, windowWeek: 80 });
  assert.deepEqual(QUOTA_LIMITS_BY_TIER.hash, { window3h: 15, windowDay: 40, windowWeek: 150 });
  assert.deepEqual(QUOTA_LIMITS_BY_TIER.oidc, { window3h: 60, windowDay: 200, windowWeek: 800 });

  const exceeded = evaluateQuotaSnapshot('guest', { count3h: 10, countDay: 10, countWeek: 10 });
  assert.equal(exceeded.exceededWindow, '3h');
  assert.equal(exceeded.window3h.remaining, 0);
});

test('Vikingfile session code generation, normalization, and SHA-256 hashing', async () => {
  const code = generateVikingSessionCode();
  assert.equal(normalizeSessionCode(code.toLowerCase()), code);
  const hash1 = await sha256HexWeb(code);
  const hash2 = await sha256HexWeb(code);
  assert.equal(hash1.length, 64);
  assert.equal(hash1, hash2);
});

test('Collab room access policy handles PIN, access key, allowlist, and waiting room', async () => {
  const joinCode = generateCollabJoinCode();
  assert.equal(joinCode.length, 6);

  const pinHash = await hashSecretValue('2026');
  const now = Date.now();
  const baseRoom = {
    id: 'r1',
    joinCode,
    ownerOidcSub: 'owner-1',
    ownerName: 'Host',
    title: 'Ruang Uji',
    visibility: 'unlisted' as const,
    accessMode: 'pin' as const,
    pinHash,
    waitingRoomEnabled: true,
    allowGuestPrompt: true,
    requireNickname: true,
    allowedEmails: [],
    accessKeys: [],
    isActive: true,
    isRevoked: false,
    expiresAt: now + 3600_000,
    createdAt: now,
    updatedAt: now,
  };

  const missingPin = await evaluateCollabAccess(baseRoom, {
    isOwner: false,
    isAuthenticatedOidc: false,
    guestNickname: 'Tamu',
  });
  assert.equal(missingPin.status, 'pin_required');

  const validPinWaiting = await evaluateCollabAccess(baseRoom, {
    isOwner: false,
    isAuthenticatedOidc: false,
    guestNickname: 'Tamu',
    pin: '2026',
  });
  assert.equal(validPinWaiting.status, 'waiting_room');

  const ownerBypass = await evaluateCollabAccess(baseRoom, {
    isOwner: true,
    isAuthenticatedOidc: true,
    userEmail: 'owner@test.dev',
  });
  assert.equal(ownerBypass.status, 'admitted');
});
