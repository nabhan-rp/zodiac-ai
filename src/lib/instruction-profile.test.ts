import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultInstructionProfile,
  mergeInstructionProfiles,
  resolveEffectiveInstructionForPrompt,
  sanitizeInstructionProfile,
} from './instruction-profile';
import { detectPwaPlatformProfile } from './pwa-platform';
import {
  AI_CRAWLER_FULL_PATHS,
  AI_CRAWLER_SUMMARY_PATHS,
  buildLlmsFullText,
  buildLlmsSummaryText,
  buildRobotsTxt,
  buildSitemapXml,
} from './ai-crawler-docs';

test('instruction mode OFF sends zero preset and zero custom text while preserving drafts', () => {
  const resolved = resolveEffectiveInstructionForPrompt({
    instructionMode: 'off',
    presetInstructionId: 'dekan_dignity',
    customInstruction: 'Selalu balas dalam 3 poin.',
  });
  assert.equal(resolved.mode, 'off');
  assert.equal(resolved.presetDirective, '');
  assert.equal(resolved.customText, '');
  assert.deepEqual(resolved.systemBlocks, []);
});

test('instruction mode CUSTOM_ONLY injects pure custom text with ZERO preset directive', () => {
  const resolved = resolveEffectiveInstructionForPrompt({
    instructionMode: 'custom_only',
    presetInstructionId: 'dekan_dignity',
    customInstruction: 'Jawab murni bergaya jurnalistik ringkas.',
  });
  assert.equal(resolved.mode, 'custom_only');
  assert.equal(resolved.presetDirective, '');
  assert.equal(resolved.customText, 'Jawab murni bergaya jurnalistik ringkas.');
  assert.equal(resolved.systemBlocks.length, 1);
  assert.match(resolved.systemBlocks[0], /Jawab murni bergaya jurnalistik ringkas/);
  assert.doesNotMatch(resolved.systemBlocks[0], /Gaya Preset/);
});

test('instruction mode PRESET injects chosen preset directive plus independent per-preset addendum', () => {
  const resolved = resolveEffectiveInstructionForPrompt({
    instructionMode: 'preset',
    presetInstructionId: 'audit_ilmiah',
    customInstruction: 'Sertakan tahun publikasi studi empiris.',
  });
  assert.equal(resolved.mode, 'preset');
  assert.match(resolved.presetDirective, /empiris/i);
  assert.equal(resolved.systemBlocks.length, 2);
  assert.match(resolved.systemBlocks[0], /Audit Ilmiah/);
  assert.match(resolved.systemBlocks[1], /tahun publikasi/);
});

test('sanitize and merge preserve multiple (>1) pure custom profiles and independent per-preset addenda', () => {
  const local = sanitizeInstructionProfile({
    mode: 'custom_only',
    presetId: 'dekan_dignity',
    presetAddons: {
      dekan_dignity: 'Fokus skor Lilly.',
      audit_ilmiah: 'Fokus bias kognitif.',
    },
    customProfiles: [
      { id: 'custom-1', name: 'Singkat', text: 'Maksimal 4 kalimat.', updatedAt: 1000 },
      { id: 'custom-2', name: 'Analitis', text: 'Gunakan tabel markdown.', updatedAt: 2000 },
    ],
    activeCustomId: 'custom-2',
    updatedAt: 2000,
  });

  const remote = sanitizeInstructionProfile({
    mode: 'preset',
    presetId: 'refleksi_hangat',
    presetAddons: {
      refleksi_hangat: 'Bahasa lembut.',
    },
    customProfiles: [
      { id: 'custom-1', name: 'Singkat', text: 'Maksimal 3 kalimat.', updatedAt: 1500 },
      { id: 'custom-3', name: 'Inggris Formal', text: 'Always answer in formal English.', updatedAt: 3000 },
    ],
    activeCustomId: 'custom-3',
    updatedAt: 3000,
  });

  const merged = mergeInstructionProfiles(local, remote);
  assert.equal(merged.mode, 'preset');
  assert.equal(merged.presetAddons['dekan_dignity'], 'Fokus skor Lilly.');
  assert.equal(merged.presetAddons['audit_ilmiah'], 'Fokus bias kognitif.');
  assert.equal(merged.presetAddons['refleksi_hangat'], 'Bahasa lembut.');
  assert.equal(merged.customProfiles.length, 3);
  assert.equal(merged.customProfiles.find((c) => c.id === 'custom-1')?.text, 'Maksimal 3 kalimat.');
  assert.equal(merged.customProfiles.find((c) => c.id === 'custom-2')?.text, 'Gunakan tabel markdown.');
  assert.equal(merged.customProfiles.find((c) => c.id === 'custom-3')?.name, 'Inggris Formal');
});

test('default instruction profile has valid initial pure-custom entry', () => {
  const def = createDefaultInstructionProfile(500);
  assert.equal(def.mode, 'preset');
  assert.equal(def.customProfiles.length, 1);
  assert.equal(def.activeCustomId, def.customProfiles[0].id);
});

test('PWA platform detector identifies multi-OS and multi-browser user agents', () => {
  const iosSafari = detectPwaPlatformProfile(
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    5,
  );
  assert.equal(iosSafari.os, 'ios');
  assert.equal(iosSafari.browser, 'safari');
  assert.equal(iosSafari.supportsNativePrompt, false);

  const ipadDesktop = detectPwaPlatformProfile(
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
    5,
  );
  assert.equal(ipadDesktop.os, 'ios');

  const androidChrome = detectPwaPlatformProfile(
    'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    5,
  );
  assert.equal(androidChrome.os, 'android');
  assert.equal(androidChrome.browser, 'chrome');
  assert.equal(androidChrome.supportsNativePrompt, true);

  const winEdge = detectPwaPlatformProfile(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
    0,
  );
  assert.equal(winEdge.os, 'windows');
  assert.equal(winEdge.browser, 'edge');
  assert.equal(winEdge.supportsNativePrompt, true);

  const macSafari = detectPwaPlatformProfile(
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
    0,
  );
  assert.equal(macSafari.os, 'macos');
  assert.equal(macSafari.browser, 'safari');
  assert.equal(macSafari.supportsNativePrompt, false);
});

test('AI crawler routes cover all llms/llvm summary and full aliases cleanly', () => {
  for (const p of ['/llms', '/llms.txt', '/llvm', '/llvm.txt']) {
    assert.equal(AI_CRAWLER_SUMMARY_PATHS.has(p), true, `Missing summary alias ${p}`);
  }
  for (const p of ['/llms-full', '/llms-full.txt', '/llms-ful.txt', '/llvm-full', '/llvm-full.txt', '/lllvm-full']) {
    assert.equal(AI_CRAWLER_FULL_PATHS.has(p), true, `Missing full alias ${p}`);
  }

  const summary = buildLlmsSummaryText('https://ai.nabhanrp.com/zodiak');
  assert.match(summary, /# Cakrawala Zodiak/);
  assert.match(summary, /https:\/\/ai\.nabhanrp\.com\/zodiak\/kalkulator/);
  assert.doesNotMatch(summary, /wrangler|GEMINI_API_KEY|Cloudflare D1/i);

  const full = buildLlmsFullText('https://ai.nabhanrp.com/zodiak');
  assert.match(full, /Aries/);
  assert.match(full, /Pisces/);
  assert.match(full, /Empirical Scientific Studies/);

  const robots = buildRobotsTxt('https://ai.nabhanrp.com/zodiak');
  assert.match(robots, /Sitemap: https:\/\/ai\.nabhanrp\.com\/zodiak\/sitemap\.xml/);

  const sitemap = buildSitemapXml('https://ai.nabhanrp.com/zodiak');
  assert.match(sitemap, /<loc>https:\/\/ai\.nabhanrp\.com\/zodiak\/ensiklopedia<\/loc>/);
});
