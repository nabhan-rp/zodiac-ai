import { getZodiacRagIndex } from './rag-engine';

const DEFAULT_PUBLIC_BASE_URL = 'https://ai.nabhanrp.com/zodiak';

function normalizeBaseUrl(raw?: string): string {
  if (!raw) return DEFAULT_PUBLIC_BASE_URL;
  return raw.replace(/\/+$/, '');
}

export const AI_CRAWLER_SUMMARY_PATHS = new Set([
  '/llms',
  '/llms.txt',
  '/llvm',
  '/llvm.txt',
]);

export const AI_CRAWLER_FULL_PATHS = new Set([
  '/llms-full',
  '/llms-full.txt',
  '/llms-ful.txt',
  '/llvm-full',
  '/llvm-full.txt',
  '/lllvm-full',
]);

export function buildLlmsSummaryText(baseUrl?: string): string {
  const base = normalizeBaseUrl(baseUrl);
  return `# Cakrawala Zodiak

> Bilingual (Indonesian & English) AI Assistant, 360° Deterministic Astrology Calculator, Symbolic & Scientific Encyclopedia, and Document Analysis Workspace.

## Overview
Cakrawala Zodiak explores zodiac symbolism through a balanced **Dual-Lens methodology**: combining classical and modern astrological structure (12 signs, 36 decans, 12 houses, essential dignities, aspects, Tropical vs. Sidereal Lahiri) with objective astronomical mechanics and empirical cognitive psychology studies (1949–2024).

## Public Pages & Interactive Tools
- [Tanya AI / Ask AI Workspace](${base}/): Multi-mode Q&A assistant supporting 4 source modes (Zodiac Library, Uploaded Docs Only with strict grounding, Web Search, and Pure AI), dynamic smart model routing, 3-mode Custom Instructions (Off, Pure Custom multi-profile, and Preset with independent per-preset addenda), and granular conversation management (pin, search, fork, duplicate, quote-reply, individual message delete, 14-day recycle bin).
- [Kalkulator Astronomi 360° / Calculator](${base}/kalkulator): Deterministic 360° aspect geometry calculator (including out-of-sign aspect detection), William Lilly classical Essential Dignity scorer, 36 Decans lookup (Chaldean & Modern Triplicity), Tropical-to-Sidereal Lahiri converter, and 144-pair Synastry Matrix.
- [Ensiklopedia Zodiak / Encyclopedia](${base}/ensiklopedia): Reference atlas of all 12 Zodiac Signs, 12 Astrological Houses, 10 Planets, 36 Decans, and 7 peer-reviewed Empirical Scientific Studies (1949–2024).
- [Analisis Dokumen / Document Analyzer](${base}/dokumen): Upload and index PDF, DOCX, XLSX, PPTX, TXT, CSV, MD, and JSON documents for structured summaries, data extraction, and strict uploaded-document-only Q&A.

## Offline & PWA Support
- Installable Progressive Web App across Android, iOS/iPadOS, Windows, macOS, and Linux.
- Offline-ready App Shell, 360° Calculator, Zodiac Encyclopedia, and local conversation history.

## Machine-Readable Discovery Files
- Concise AI index: ${base}/llms.txt (aliases: /llms, /llvm, /llvm.txt)
- Full knowledge index: ${base}/llms-full.txt (aliases: /llms-full, /llms-ful.txt, /llvm-full, /llvm-full.txt, /lllvm-full)
- XML Sitemap: ${base}/sitemap.xml
- Robots policy: ${base}/robots.txt
`;
}

export function buildLlmsFullText(baseUrl?: string): string {
  const base = normalizeBaseUrl(baseUrl);
  const { catalog } = getZodiacRagIndex();
  const str = (rec: Record<string, unknown>, key: string): string => String(rec[key] ?? '');

  const signsSection = catalog.signs
    .map(
      (s) =>
        `### ${str(s, 'index')}. ${str(s, 'name')} (${str(s, 'sanskrit')}) — ${str(s, 'ecliptic_start')}°–${str(s, 'ecliptic_end')}°\n` +
        `- Tropical dates: ${str(s, 'tropical_dates')} | Sidereal (2026): ${str(s, 'sidereal_dates_2026')} | IAU constellation: ${str(s, 'iau_dates')}\n` +
        `- Element: ${str(s, 'element')} | Modality: ${str(s, 'modality')} | Polarity: ${str(s, 'polarity')}\n` +
        `- Traditional Ruler: ${str(s, 'traditional_ruler')} | Modern Ruler: ${str(s, 'modern_ruler')} | Natural House: ${str(s, 'natural_house')} | Opposite: ${str(s, 'opposite')}\n` +
        `- Archetype: ${str(s, 'archetype')}\n` +
        `- Integrated expression: ${str(s, 'integrated')}\n` +
        `- Shadow pattern: ${str(s, 'shadow')}\n` +
        `- Communication & memory: ${str(s, 'memory_comm')}\n` +
        `- Work strength: ${str(s, 'work_strength')} | Challenge: ${str(s, 'work_challenge')}`,
    )
    .join('\n\n');

  const housesArr = Array.isArray(catalog.houses['houses'])
    ? (catalog.houses['houses'] as Record<string, unknown>[])
    : [];
  const housesSection = housesArr
    .map((h) => {
      const domains = Array.isArray(h['domains']) ? (h['domains'] as string[]).join(', ') : '';
      const angle = h['angle'] ? `, Angle: ${String(h['angle'])}` : '';
      const joy = h['planetary_joy'] ? ` | Planetary Joy: ${String(h['planetary_joy'])}` : '';
      return `- House ${str(h, 'number')} (${str(h, 'name')}, ${str(h, 'category')}${angle}): ${domains}${joy}`;
    })
    .join('\n');

  const planetsArr = Array.isArray(catalog.planets['planets'])
    ? (catalog.planets['planets'] as Record<string, unknown>[])
    : [];
  const planetsSection = planetsArr
    .map(
      (p) =>
        `- ${str(p, 'name_id')} / ${str(p, 'name_en')} (${str(p, 'category')}): ~${str(p, 'approx_per_sign')} per sign, avg speed ${str(p, 'avg_daily_speed')}, retrograde ${str(p, 'retrograde_cycle')}. Domain: ${str(p, 'psychological_domain')}`,
    )
    .join('\n');

  const studiesSection = catalog.studies
    .map(
      (st) =>
        `- ${str(st, 'year')} (${str(st, 'authors')}): ${str(st, 'scope')} — Method: ${str(st, 'method')}. Finding: ${str(st, 'finding')}`,
    )
    .join('\n');

  return `${buildLlmsSummaryText(base)}
---

## Detailed Reference Knowledge Corpus

### Dual-Lens Philosophy
1. **Symbolic Lens (Lensa Simbolis)**: Treats zodiac placements, houses, aspects, decans, and planetary dignities as a structured symbolic language for self-reflection, narrative clarity, and interpersonal communication.
2. **Scientific Lens (Lensa Ilmiah)**: Clarifies physical astronomy (axial precession ~24.2° Lahiri ayanamsa vs. tropical vernal equinox, IAU constellation boundaries) and cognitive psychology (Forer/Barnum effect, confirmation bias, empirical double-blind evaluations).

---

## 12 Zodiac Signs Reference

${signsSection}

---

## 12 Astrological Houses

${housesSection}

---

## 10 Planets & Luminaries

${planetsSection}

---

## Empirical Scientific Studies (1949–2024)

${studiesSection}

---

## Calculator & Workspace Capabilities
- **360° Aspect Calculator**: Computes exact angular separation (0° Conjunction, 60° Sextile, 90° Square, 120° Trine, 180° Opposition, plus minor aspects), orb tolerance, and out-of-sign aspect warnings.
- **Essential Dignity Scorer**: Evaluates classical Domicile (+5), Exaltation (+4), Triplicity (+3), Term (+2), Face/Decan (+1), Peregrine (-5), Detriment (-5), and Fall (-4).
- **36 Decans System**: Maps every 10° ecliptic segment across both Chaldean Face rulers and Modern Triplicity sub-rulers.
- **144-Pair Synastry Matrix**: Structural aspect and element/modality comparison across all 12×12 sign combinations.
- **Custom Instructions (3-Mode)**: Off (preserves drafts), Pure Custom (supports multiple saved profiles without preset injection), and Preset mode (independent per-preset custom addendum).
- **Bilingual & Theme Ready**: Full Indonesian (ID) and English (EN) interface with System, Light, and Dark modes.
`;
}

export function buildRobotsTxt(baseUrl?: string): string {
  const base = normalizeBaseUrl(baseUrl);
  return `User-agent: *
Allow: /
Disallow: /api/
Disallow: /zodiak/api/
Disallow: /auth/
Disallow: /zodiak/auth/

# AI Crawler Knowledge Indexes
# Summary: ${base}/llms.txt
# Full: ${base}/llms-full.txt

Sitemap: ${base}/sitemap.xml
`;
}

export function buildSitemapXml(baseUrl?: string): string {
  const base = normalizeBaseUrl(baseUrl);
  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    { loc: `${base}/`, priority: '1.0', changefreq: 'weekly' },
    { loc: `${base}/kalkulator`, priority: '0.9', changefreq: 'monthly' },
    { loc: `${base}/ensiklopedia`, priority: '0.9', changefreq: 'monthly' },
    { loc: `${base}/dokumen`, priority: '0.8', changefreq: 'monthly' },
    { loc: `${base}/llms.txt`, priority: '0.6', changefreq: 'weekly' },
    { loc: `${base}/llms-full.txt`, priority: '0.6', changefreq: 'weekly' },
  ];
  const entries = urls
    .map(
      (u) =>
        `  <url>\n    <loc>${u.loc}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`;
}
