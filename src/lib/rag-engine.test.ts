import assert from 'node:assert/strict';
import test from 'node:test';
import {
  chunkUploadedDocumentText,
  getZodiacRagIndex,
  mergeHybridRagResults,
  retrieveStrictUploadedDocs,
} from './rag-engine';

test('getZodiacRagIndex loads bundled corpus and returns top grounded citations', () => {
  const index = getZodiacRagIndex();
  const res = index.retrieve('perbedaan zodiak tropis sidereal lahiri dan iau', 4);
  assert.ok(res.citations.length > 0, 'Expected at least 1 grounded RAG citation');
  assert.ok(res.chunks.length > 0, 'Expected non-empty chunks');
  assert.ok(res.citations[0].score > 0, 'Top hit must have positive BM25 score');
});

test('ZodiacRagIndex always includes Lensa Ilmiah chunk for compatibility/scientific questions', () => {
  const index = getZodiacRagIndex();
  const res = index.retrieve('apakah zodiak gemini cocok nikah dengan scorpio secara ilmiah?', 4);
  assert.ok(res.citations.length > 0);
  const hasScientific = res.chunks.some((c) => c.category === 'Lensa Ilmiah');
  assert.ok(hasScientific, 'Expected Lensa Ilmiah chunk for compatibility/scientific query');
});

test('chunkUploadedDocumentText and retrieveStrictUploadedDocs enforce strict uploaded-only grounding', () => {
  const text = Array.from(
    { length: 18 },
    (_, i) => `Paragraf ${i + 1}: Matahari di Taurus 12 derajat rumah kesepuluh untuk laporan pribadi.`,
  ).join('\n\n');
  const chunks = chunkUploadedDocumentText(text, 'laporan-natal.pdf', 'doc-1');
  assert.ok(chunks.length >= 2, 'Expected multiple chunks for long uploaded text');
  assert.equal(chunks[0].fileName, 'laporan-natal.pdf');

  const strictRes = retrieveStrictUploadedDocs('Matahari di Taurus rumah kesepuluh', chunks, 4);
  assert.equal(strictRes.hasMatchingContext, true);
  assert.ok(strictRes.citations.length > 0);
  assert.ok(strictRes.contextPrompt.includes('DILARANG keras mengarang fakta'));
});

test('mergeHybridRagResults fuses BM25 hits with AI Search / Vectorize edge hits via RRF', () => {
  const index = getZodiacRagIndex();
  const bm25 = index.retrieve('gemini scorpio komunikasi', 3);
  const fused = mergeHybridRagResults(
    bm25,
    [
      {
        id: 'vec-1',
        title: 'AI Search Match',
        category: 'AI Search',
        text: 'Catatan tambahan dari Vectorize mengenai komunikasi Gemini dan Scorpio.',
        score: 0.91,
        source: 'ai-search',
      },
    ],
    4,
  );
  assert.ok(fused.citations.length >= 2);
  assert.ok(
    fused.citations.some((f) => f.id === 'vec-1'),
    'Expected edge hit to be fused into final citations',
  );
  assert.ok(fused.contextPrompt.includes('AI Search Match'));
});
