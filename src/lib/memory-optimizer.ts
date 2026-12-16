export interface MemoryTurnInput {
  role: 'user' | 'assistant';
  content: string;
}

export interface PastThreadSummaryInput {
  id: string;
  title: string;
  updatedAt: number;
  messages: MemoryTurnInput[];
}

export interface MemoryOptimizationStats {
  totalConsidered: number;
  verbatimCount: number;
  compressedTurnsCount: number;
  pastThreadsMerged: number;
  estimatedCharsSaved: number;
}

export interface DeepOptimizedMemoryResult {
  verbatimTurns: MemoryTurnInput[];
  memoryDigest: string;
  stats: MemoryOptimizationStats;
}

function compactSnippet(text: string, maxChars: number): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxChars) return cleaned;
  return `${cleaned.slice(0, maxChars - 1)}…`;
}

export function buildDeepOptimizedMemory(
  currentHistory: MemoryTurnInput[],
  pastThreads: PastThreadSummaryInput[] = [],
  options?: { maxVerbatimTurns?: number; maxPastThreads?: number; maxDigestChars?: number },
): DeepOptimizedMemoryResult {
  const maxVerbatim = options?.maxVerbatimTurns ?? 6;
  const maxPast = options?.maxPastThreads ?? 16;
  const maxDigestChars = options?.maxDigestChars ?? 2800;

  const validHistory = currentHistory.filter(
    (m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim().length > 0,
  );

  const verbatimStart = Math.max(0, validHistory.length - maxVerbatim);
  const olderTurns = validHistory.slice(0, verbatimStart);
  const verbatimTurns = validHistory.slice(verbatimStart).map((m) => ({
    role: m.role,
    content: compactSnippet(m.content, 1600),
  }));

  const digestLines: string[] = [];
  let rawChars = 0;

  if (olderTurns.length > 0) {
    digestLines.push('Ringkasan bagian awal percakapan ini:');
    for (const turn of olderTurns.slice(-14)) {
      rawChars += turn.content.length;
      const label = turn.role === 'user' ? 'Pengguna' : 'Asisten';
      digestLines.push(`- ${label}: ${compactSnippet(turn.content, 120)}`);
    }
  }

  const recentPast = pastThreads
    .filter((t) => Array.isArray(t.messages) && t.messages.length > 0)
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
    .slice(0, maxPast);

  if (recentPast.length > 0) {
    digestLines.push(`Konteks terkompresi dari ${recentPast.length} percakapan sebelumnya:`);
    for (const thread of recentPast) {
      for (const m of thread.messages) rawChars += m.content.length;
      const lastUser = [...thread.messages].reverse().find((m) => m.role === 'user');
      const lastAi = [...thread.messages].reverse().find((m) => m.role === 'assistant');
      const parts = [
        `[${compactSnippet(thread.title || 'Obrolan', 48)}]`,
        lastUser ? `Tanya: ${compactSnippet(lastUser.content, 75)}` : '',
        lastAi ? `Inti: ${compactSnippet(lastAi.content, 90)}` : '',
      ].filter(Boolean);
      digestLines.push(`- ${parts.join(' · ')}`);
    }
  }

  let memoryDigest = digestLines.join('\n');
  if (memoryDigest.length > maxDigestChars) {
    memoryDigest = `${memoryDigest.slice(0, maxDigestChars - 1)}…`;
  }

  const estimatedCharsSaved = Math.max(0, rawChars - memoryDigest.length);

  return {
    verbatimTurns,
    memoryDigest,
    stats: {
      totalConsidered: validHistory.length + recentPast.reduce((acc, t) => acc + t.messages.length, 0),
      verbatimCount: verbatimTurns.length,
      compressedTurnsCount: olderTurns.length,
      pastThreadsMerged: recentPast.length,
      estimatedCharsSaved,
    },
  };
}
