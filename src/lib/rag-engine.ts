import {
  analyzePlacement,
  detectAspectBetween,
  normalizePlanet,
  normalizeSign,
  SIGN_ORDER,
  ZodiacSignName,
} from './astrology-engine';
import { BUNDLED_CORPUS_FILES } from './generated-corpus.mjs';

export interface RagChunk {
  id: string;
  title: string;
  section: string;
  category: string;
  tags: string[];
  text: string;
  tokens: string[];
}

export interface RagCitation {
  id: string;
  title: string;
  category: string;
  excerpt: string;
  score: number;
}

export interface RagRetrievalResult {
  chunks: RagChunk[];
  citations: RagCitation[];
  deterministicNotes: string[];
  contextPrompt: string;
}

export interface EdgeSemanticHit {
  id: string;
  title: string;
  category: string;
  text: string;
  score: number;
  source: 'ai-search' | 'vectorize';
}

export interface UploadedDocChunk {
  id: string;
  fileName: string;
  chunkIndex: number;
  content: string;
}

export interface StrictDocRetrievalResult {
  citations: RagCitation[];
  contextPrompt: string;
  hasMatchingContext: boolean;
}

export interface ZodiacCatalog {
  signs: Record<string, unknown>[];
  houses: Record<string, unknown>;
  planets: Record<string, unknown>;
  studies: Record<string, unknown>[];
  decans: Record<string, string>[];
  matrix144: Record<string, string>[];
}

const STOPWORDS = new Set([
  'yang', 'dan', 'di', 'ke', 'dari', 'pada', 'untuk', 'dengan', 'adalah', 'ini', 'itu',
  'atau', 'juga', 'karena', 'jika', 'bila', 'kalau', 'apa', 'apakah', 'bagaimana', 'mengapa',
  'kenapa', 'siapa', 'kapan', 'mana', 'saya', 'aku', 'kamu', 'anda', 'dia', 'mereka', 'kita',
  'kami', 'tidak', 'bukan', 'belum', 'sudah', 'akan', 'bisa', 'dapat', 'harus', 'seperti',
  'tentang', 'dalam', 'sebagai', 'lebih', 'sangat', 'paling', 'saat', 'ketika', 'oleh',
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were', 'have', 'has',
]);

const FRIENDLY_TITLES: Record<string, { title: string; category: string }> = {
  '00_glossary_bahasa_zodiak.md': { title: 'Glosarium Bahasa Zodiak', category: 'Fondasi' },
  '01_sejarah_dan_sistem_zodiak.md': { title: 'Sejarah & 3 Sistem Zodiak (Tropis, Sidereal, IAU)', category: 'Fondasi' },
  '02_taksonomi_elemen_modalitas_polaritas.md': { title: 'Taksonomi Elemen, Modalitas & Polaritas', category: 'Fondasi' },
  '03_big_three_dan_peta_kelahiran.md': { title: 'Big Three & Anatomi Peta Kelahiran', category: 'Peta Kelahiran' },
  '04_dua_belas_rumah_astrologi.md': { title: '12 Rumah Astrologi & Sistem Rumah', category: 'Peta Kelahiran' },
  '05_planet_dignities_dan_aspek.md': { title: 'Planet, Essential Dignity & Aspek 360°', category: 'Teknik Klasik' },
  '06_36_dekan_dan_cusp_myths.md': { title: '36 Dekan & Fakta Cusp', category: 'Teknik Klasik' },
  '07_transit_siklus_dan_retrograde.md': { title: 'Transit, Siklus & Astronomi Retrograde', category: 'Siklus & Transit' },
  '08_sinastri_dan_dinamika_relasi.md': { title: 'Sinastri & Dinamika Relasi', category: 'Relasi' },
  '09_evaluasi_ilmiah_dan_psikologi_kognitif.md': { title: 'Evaluasi Ilmiah & Psikologi Kognitif', category: 'Lensa Ilmiah' },
  '01_epistemic_honesty_policy.md': { title: 'Kebijakan Kejujuran Epistemik', category: 'Panduan Analisis' },
  '02_relationship_and_decision_safety.md': { title: 'Etika Refleksi Relasi & Keputusan', category: 'Panduan Analisis' },
};

export function tokenizeIndonesian(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9°\s]/g, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !STOPWORDS.has(tok));
}

function stripFrontmatter(raw: string): { body: string; tags: string[] } {
  const match = raw.match(/^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)$/);
  if (!match) {
    return { body: raw, tags: [] };
  }
  const fm = match[1];
  const body = match[2];
  const tagsMatch = fm.match(/tags:\s*\[([^\]]+)\]/);
  const tags = tagsMatch
    ? tagsMatch[1].split(',').map((t) => t.trim().replace(/^["']|["']$/g, '')).filter(Boolean)
    : [];
  return { body, tags };
}

function parseCsvSimple(csvText: string): Record<string, string>[] {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const splitRow = (line: string): string[] => {
    const out: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    out.push(current.trim());
    return out;
  };

  const headers = splitRow(lines[0]);
  return lines.slice(1).map((line) => {
    const cols = splitRow(line);
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = cols[idx] ?? '';
    });
    return row;
  });
}

export function chunkUploadedDocumentText(
  rawText: string,
  fileName: string,
  docId: string,
  maxChars = 900,
): UploadedDocChunk[] {
  const cleaned = rawText.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  const paragraphs = cleaned.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const chunks: UploadedDocChunk[] = [];
  let buf = '';
  let idx = 0;

  for (const para of paragraphs) {
    if (buf.length > 0 && buf.length + para.length + 2 > maxChars) {
      chunks.push({ id: `${docId}-c${idx}`, fileName, chunkIndex: idx, content: buf });
      idx++;
      buf = para.slice(0, maxChars);
    } else {
      buf = buf ? `${buf}\n\n${para}` : para;
      while (buf.length > maxChars) {
        chunks.push({ id: `${docId}-c${idx}`, fileName, chunkIndex: idx, content: buf.slice(0, maxChars) });
        idx++;
        buf = buf.slice(maxChars);
      }
    }
  }
  if (buf.trim()) {
    chunks.push({ id: `${docId}-c${idx}`, fileName, chunkIndex: idx, content: buf.trim() });
  }
  return chunks;
}

export function retrieveStrictUploadedDocs(
  query: string,
  uploadedChunks: UploadedDocChunk[],
  topK = 6,
): StrictDocRetrievalResult {
  if (!uploadedChunks || uploadedChunks.length === 0) {
    return {
      citations: [],
      hasMatchingContext: false,
      contextPrompt:
        '### Mode Dokumen Terunggah Saja (Ketat — Anti-Halusinasi):\n' +
        'Belum ada berkas yang diunggah pengguna. Sampaikan dengan sopan bahwa pengguna perlu mengunggah dokumen terlebih dahulu untuk menggunakan mode ini. DILARANG mengarang isi dokumen atau menjawab dari luar berkas.',
    };
  }

  const qTokens = tokenizeIndonesian(query);
  const scored = uploadedChunks.map((chunk) => {
    const cTokens = tokenizeIndonesian(chunk.content);
    const freq = new Map<string, number>();
    for (const t of cTokens) freq.set(t, (freq.get(t) ?? 0) + 1);
    let score = 0;
    for (const qt of qTokens) {
      const f = freq.get(qt) ?? 0;
      if (f > 0) score += 1 + Math.log(1 + f);
    }
    return { chunk, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const matched = scored.filter((s) => s.score > 0).slice(0, topK);
  const picked = matched.length > 0 ? matched : scored.slice(0, Math.min(3, scored.length));

  const citations: RagCitation[] = picked.map(({ chunk, score }) => ({
    id: chunk.id,
    title: `${chunk.fileName} (Bagian ${chunk.chunkIndex + 1})`,
    category: 'Dokumen Unggahan Anda',
    excerpt:
      chunk.content.replace(/\s+/g, ' ').trim().slice(0, 180) +
      (chunk.content.length > 180 ? '…' : ''),
    score: Number(score.toFixed(2)),
  }));

  const contextPrompt =
    '### Mode Dokumen Terunggah Saja (Ketat — Anti-Halusinasi):\n' +
    'ATURAN WAJIB: Jawab HANYA berdasarkan potongan dokumen unggahan pengguna di bawah ini. ' +
    'DILARANG keras mengarang fakta, angka, tanggal, atau asumsi dari luar dokumen. ' +
    'Jika informasi yang ditanyakan tidak tertulis di potongan dokumen berikut, katakan terus terang bahwa informasi tersebut tidak ditemukan dalam dokumen yang diunggah.\n\n' +
    picked
      .map(
        ({ chunk }, i) =>
          `[Dokumen ${i + 1}: ${chunk.fileName} · Bagian ${chunk.chunkIndex + 1}]\n${chunk.content}`,
      )
      .join('\n\n');

  return {
    citations,
    contextPrompt,
    hasMatchingContext: matched.length > 0,
  };
}

export function mergeHybridRagResults(
  bm25: RagRetrievalResult,
  edgeHits: EdgeSemanticHit[],
  maxTotal = 7,
): RagRetrievalResult {
  if (!edgeHits || edgeHits.length === 0) return bm25;

  const rrfK = 60;
  const combined = new Map<
    string,
    { id: string; title: string; category: string; text: string; rrfScore: number }
  >();

  bm25.chunks.forEach((c, idx) => {
    combined.set(c.id, {
      id: c.id,
      title: c.title,
      category: c.category,
      text: c.text,
      rrfScore: 1 / (rrfK + idx + 1),
    });
  });

  edgeHits.forEach((hit, idx) => {
    const existing = combined.get(hit.id);
    const boost = 1.15 / (rrfK + idx + 1);
    if (existing) {
      existing.rrfScore += boost;
    } else {
      combined.set(hit.id, {
        id: hit.id,
        title: hit.title,
        category: hit.category,
        text: hit.text,
        rrfScore: boost,
      });
    }
  });

  const ranked = Array.from(combined.values())
    .sort((a, b) => b.rrfScore - a.rrfScore)
    .slice(0, maxTotal);

  const citations: RagCitation[] = ranked.map((r) => {
    const clean = r.text.replace(/^[^\n]+\n/, '').replace(/[#*`_>]+/g, '').replace(/\s+/g, ' ').trim();
    return {
      id: r.id,
      title: r.title,
      category: r.category,
      excerpt: clean.length > 175 ? `${clean.slice(0, 175)}…` : clean,
      score: Number((r.rrfScore * 100).toFixed(2)),
    };
  });

  const sections: string[] = [];
  if (bm25.deterministicNotes.length > 0) {
    sections.push(
      '### Hasil Perhitungan Eksak (Gunakan angka ini secara presisi):\n' +
        bm25.deterministicNotes.map((n) => `- ${n}`).join('\n'),
    );
  }
  if (ranked.length > 0) {
    sections.push(
      '### Referensi Basis Pengetahuan Zodiak (Hibrida Semantik & BM25):\n' +
        ranked
          .map((r, idx) => `[Sumber ${idx + 1}: ${r.title} (${r.category})]\n${r.text.slice(0, 1200)}`)
          .join('\n\n'),
    );
  }

  return {
    chunks: bm25.chunks,
    citations,
    deterministicNotes: bm25.deterministicNotes,
    contextPrompt: sections.join('\n\n'),
  };
}

export class ZodiacRagIndex {
  readonly chunks: RagChunk[] = [];
  readonly catalog: ZodiacCatalog;
  readonly systemInstructionBase: string;
  private readonly docFreq = new Map<string, number>();
  private readonly avgDocLen: number;

  constructor(private readonly corpusFiles: Readonly<Record<string, string>> = BUNDLED_CORPUS_FILES) {
    this.systemInstructionBase = this.loadSystemPrompt();
    this.catalog = this.loadDatasets();
    this.indexKnowledgeMarkdown();
    this.indexStructuredDatasets();

    let totalLen = 0;
    for (const chunk of this.chunks) {
      totalLen += chunk.tokens.length;
      const seen = new Set(chunk.tokens);
      for (const tok of seen) {
        this.docFreq.set(tok, (this.docFreq.get(tok) ?? 0) + 1);
      }
    }
    this.avgDocLen = this.chunks.length > 0 ? totalLen / this.chunks.length : 1;
  }

  private readBundled(relPath: string): string {
    return this.corpusFiles[relPath] ?? '';
  }

  private loadSystemPrompt(): string {
    const sysFiles = [
      '00_system/system_prompt_id.md',
      '00_system/guardrails/01_epistemic_honesty_policy.md',
      '00_system/guardrails/02_relationship_and_decision_safety.md',
    ];
    const parts = sysFiles
      .map((f) => this.readBundled(f))
      .filter(Boolean)
      .map((raw) => stripFrontmatter(raw).body);

    return [
      'Kamu adalah asisten AI spesialis Bahasa Zodiak bernama Cakrawala Zodiak.',
      'Jawab sesuai bahasa pengguna (Bahasa Indonesia atau English) secara jernih, terstruktur, hangat, dan tidak pernah menyebut detail teknis server, nama file internal, atau struktur direktori.',
      ...parts,
    ].join('\n\n');
  }

  private loadDatasets(): ZodiacCatalog {
    const readJson = (rel: string, fallback: unknown) => {
      const txt = this.readBundled(rel);
      if (!txt) return fallback;
      try {
        return JSON.parse(txt);
      } catch {
        return fallback;
      }
    };

    const signs = readJson('02_rag/datasets/zodiac_12_signs.json', []) as Record<string, unknown>[];
    const houses = readJson('02_rag/datasets/houses_12_structure.json', { houses: [], metadata: {} }) as Record<string, unknown>;
    const planets = readJson('02_rag/datasets/planets_dignities_and_speeds.json', { planets: [], metadata: {} }) as Record<string, unknown>;
    const studies = readJson('02_rag/datasets/scientific_studies_astrology.json', []) as Record<string, unknown>[];
    const decansCsv = this.readBundled('02_rag/datasets/decans_36_lookup.csv');
    const matrixCsv = this.readBundled('02_rag/datasets/zodiac_aspects_144_matrix.csv');

    return {
      signs,
      houses,
      planets,
      studies,
      decans: decansCsv ? parseCsvSimple(decansCsv) : [],
      matrix144: matrixCsv ? parseCsvSimple(matrixCsv) : [],
    };
  }

  private indexKnowledgeMarkdown(): void {
    let counter = 0;
    const keys = Object.keys(this.corpusFiles).sort();

    for (const relPath of keys) {
      if (!relPath.endsWith('.md')) continue;
      if (!relPath.startsWith('01_knowledge/') && !relPath.startsWith('00_system/guardrails/')) continue;

      const baseName = relPath.split('/').pop() ?? relPath;
      const raw = this.corpusFiles[relPath];
      const { body, tags } = stripFrontmatter(raw);

      let meta = FRIENDLY_TITLES[baseName];
      if (!meta) {
        const signMatch = baseName.replace('.md', '');
        const normalized = normalizeSign(signMatch);
        if (normalized) {
          meta = { title: `Profil Zodiak ${normalized}`, category: '12 Zodiak' };
        } else {
          meta = { title: baseName.replace('.md', '').replace(/_/g, ' '), category: 'Referensi Zodiak' };
        }
      }

      const sections = body.split(/\n(?=##\s)/);
      for (const sec of sections) {
        const trimmed = sec.trim();
        if (trimmed.length < 30) continue;
        const firstLine = trimmed.split('\n')[0].replace(/^#+\s*/, '').trim();
        counter += 1;
        const fullText = `${meta.title} — ${firstLine}\n${trimmed}`;
        this.chunks.push({
          id: `md-${counter}`,
          title: meta.title,
          section: firstLine,
          category: meta.category,
          tags,
          text: fullText,
          tokens: tokenizeIndonesian(`${fullText} ${tags.join(' ')}`),
        });
      }
    }
  }

  private indexStructuredDatasets(): void {
    let counter = 0;

    for (const study of this.catalog.studies) {
      counter += 1;
      const authors = String(study['authors'] ?? '');
      const year = String(study['year'] ?? '');
      const scope = String(study['scope'] ?? '');
      const method = String(study['method'] ?? '');
      const finding = String(study['finding'] ?? '');
      const text = `Studi Ilmiah ${authors} (${year}) — ${scope}. Metode: ${method}. Temuan: ${finding}`;
      this.chunks.push({
        id: `study-${counter}`,
        title: `Studi Empiris ${authors} (${year})`,
        section: scope,
        category: 'Lensa Ilmiah',
        tags: ['ilmiah', 'empiris', 'studi', 'sains'],
        text,
        tokens: tokenizeIndonesian(text),
      });
    }

    const housesList = (this.catalog.houses['houses'] as Record<string, unknown>[] | undefined) ?? [];
    for (const h of housesList) {
      counter += 1;
      const num = String(h['number'] ?? '');
      const name = String(h['name'] ?? '');
      const cat = String(h['category'] ?? '');
      const angle = h['angle'] ? ` (${String(h['angle'])})` : '';
      const joy = h['planetary_joy'] ? ` Planetary Joy: ${String(h['planetary_joy'])}.` : '';
      const domains = Array.isArray(h['domains']) ? (h['domains'] as string[]).join(', ') : '';
      const text = `Rumah ${num}: ${name}${angle} [${cat}]. Arena hidup: ${domains}.${joy}`;
      this.chunks.push({
        id: `house-${counter}`,
        title: `Rumah ${num} — ${name}`,
        section: cat,
        category: '12 Rumah Astrologi',
        tags: ['rumah', 'house', cat.toLowerCase()],
        text,
        tokens: tokenizeIndonesian(text),
      });
    }

    const planetsList = (this.catalog.planets['planets'] as Record<string, unknown>[] | undefined) ?? [];
    for (const pl of planetsList) {
      counter += 1;
      const nameId = String(pl['name_id'] ?? '');
      const nameEn = String(pl['name_en'] ?? '');
      const speed = String(pl['avg_daily_speed'] ?? '');
      const retro = String(pl['retrograde_cycle'] ?? '');
      const domain = String(pl['psychological_domain'] ?? '');
      const text = `Planet ${nameId} (${nameEn}) — Kecepatan rata-rata ${speed}/hari, siklus retrograde: ${retro}. Domain psikologis: ${domain}.`;
      this.chunks.push({
        id: `planet-${counter}`,
        title: `Planet ${nameId}`,
        section: String(pl['category'] ?? 'Planet'),
        category: '10 Planet & Dignity',
        tags: ['planet', nameId.toLowerCase(), nameEn.toLowerCase()],
        text,
        tokens: tokenizeIndonesian(text),
      });
    }
  }

  extractDeterministicNotes(query: string): string[] {
    const notes: string[] = [];

    const pairRegex =
      /\b(aries|taurus|gemini|cancer|leo|virgo|libra|scorpio|sagitarius|sagittarius|capricorn|aquarius|pisces)\s+(\d{1,2}(?:[.,]\d+)?)\s*°?|\b(\d{1,2}(?:[.,]\d+)?)\s*°?\s+(aries|taurus|gemini|cancer|leo|virgo|libra|scorpio|sagitarius|sagittarius|capricorn|aquarius|pisces)\b/gi;
    const foundPoints: { sign: ZodiacSignName; degree: number }[] = [];
    let match: RegExpExecArray | null;
    while ((match = pairRegex.exec(query)) !== null) {
      const signRaw = match[1] ?? match[4];
      const degRaw = (match[2] ?? match[3] ?? '').replace(',', '.');
      const sign = normalizeSign(signRaw);
      const deg = Number(degRaw);
      if (sign && Number.isFinite(deg) && deg >= 0 && deg < 30) {
        foundPoints.push({ sign, degree: deg });
      }
    }

    if (foundPoints.length >= 2) {
      const p1 = foundPoints[0];
      const p2 = foundPoints[1];
      const aspectRes = detectAspectBetween(p1.sign, p1.degree, p2.sign, p2.degree);
      notes.push(
        `Perhitungan Aspek Eksak (${p1.sign} ${p1.degree}° vs ${p2.sign} ${p2.degree}°): ` +
          `Bujur absolut ${aspectRes.point1.absoluteLon}° vs ${aspectRes.point2.absoluteLon}°, sudut terpendek ${aspectRes.actualAngle}°, ` +
          `aspek ${aspectRes.aspect} (${aspectRes.aspectLabelId}), orb ${aspectRes.orb ?? '-'}°. ${aspectRes.interpretationNote}`,
      );
    }

    const planetRegex =
      /\b(matahari|sun|bulan|moon|merkurius|mercury|venus|mars|jupiter|saturnus|saturn|uranus|neptunus|neptune|pluto)\b/i;
    const pMatch = query.match(planetRegex);
    if (pMatch && foundPoints.length >= 1) {
      const planet = normalizePlanet(pMatch[1]);
      if (planet) {
        const pt = foundPoints[0];
        const placement = analyzePlacement(planet, pt.sign, pt.degree, 2026);
        notes.push(
          `Perhitungan Essential Dignity & Sidereal (${planet} @ ${placement.input.tropicalFormatted}): ` +
            `Kondisi ${placement.essentialDignity.conditions.join(', ')}` +
            (placement.essentialDignity.computedScoreExTriplicity !== null
              ? ` (skor ex-Triplicity: ${placement.essentialDignity.computedScoreExTriplicity >= 0 ? '+' : ''}${placement.essentialDignity.computedScoreExTriplicity})`
              : '') +
            `. Dekan ${placement.decans.decanNumber} (${placement.decans.degreeBand}): Triplisitas ${placement.decans.modernTriplicity.subSign} (${placement.decans.modernTriplicity.subRuler}), ` +
            `Chaldean Face: ${placement.decans.traditionalChaldeanFaceRuler}, Egyptian Term: ${placement.egyptianTermRuler}. ` +
            `Sidereal Lahiri 2026 (Ayanamsa ${placement.siderealLahiri.ayanamsaDms}): ${placement.siderealLahiri.siderealFormatted}.`,
        );
      }
    }

    const mentionedSigns: ZodiacSignName[] = [];
    const lowerQ = query.toLowerCase();
    for (const sign of SIGN_ORDER) {
      const variants = sign === 'Sagitarius' ? ['sagitarius', 'sagittarius'] : [sign.toLowerCase()];
      if (variants.some((v) => new RegExp(`\\b${v}\\b`, 'i').test(lowerQ))) {
        mentionedSigns.push(sign);
      }
    }

    if (mentionedSigns.length >= 2) {
      const [sA, sB] = mentionedSigns;
      const row = this.catalog.matrix144.find((r) => r['sign_a'] === sA && r['sign_b'] === sB);
      if (row) {
        notes.push(
          `Matriks Relasi 144 Pasangan (${sA} ↔ ${sB}): Sudut tanda ${row['angle_deg']}° (${row['aspect']} — ${row['category']}). Pola struktural: ${row['structural_pattern']}.`,
        );
      }
    }

    return notes;
  }

  retrieve(query: string, topK = 6): RagRetrievalResult {
    const queryTokens = tokenizeIndonesian(query);
    const deterministicNotes = this.extractDeterministicNotes(query);

    const k1 = 1.4;
    const b = 0.72;
    const N = Math.max(1, this.chunks.length);

    const lowerQuery = query.toLowerCase();
    const mentionedSigns = SIGN_ORDER.filter((s) => {
      const variants = s === 'Sagitarius' ? ['sagitarius', 'sagittarius'] : [s.toLowerCase()];
      return variants.some((v) => lowerQuery.includes(v));
    });

    const scored = this.chunks.map((chunk) => {
      const tfMap = new Map<string, number>();
      for (const t of chunk.tokens) {
        tfMap.set(t, (tfMap.get(t) ?? 0) + 1);
      }

      let score = 0;
      const docLen = Math.max(1, chunk.tokens.length);
      for (const qTok of queryTokens) {
        const tf = tfMap.get(qTok) ?? 0;
        if (tf === 0) continue;
        const df = this.docFreq.get(qTok) ?? 1;
        const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
        score += idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * docLen) / this.avgDocLen)));
      }

      for (const sign of mentionedSigns) {
        if (chunk.title.toLowerCase().includes(sign.toLowerCase())) {
          score += 3.2;
        }
      }

      return { chunk, score };
    });

    scored.sort((a, bItem) => bItem.score - a.score);
    const selected = scored.filter((item) => item.score > 0.15).slice(0, topK);

    const needsScience =
      /cocok|nikah|pasangan|akurat|ilmiah|sains|bukti|keputusan|ramalan|nasib|jodoh|retrograde|scientific|accurate|marriage|compatibility/i.test(
        query,
      );
    if (needsScience && !selected.some((s) => s.chunk.category === 'Lensa Ilmiah')) {
      const sciChunk =
        this.chunks.find((c) => c.title.includes('Evaluasi Ilmiah')) ??
        this.chunks.find((c) => c.category === 'Lensa Ilmiah');
      if (sciChunk) {
        selected.push({ chunk: sciChunk, score: 1.5 });
      }
    }

    const dedupedByTitle = new Map<string, RagCitation>();
    for (const { chunk, score } of selected) {
      if (!dedupedByTitle.has(chunk.title)) {
        const cleanExcerpt = chunk.text
          .replace(/^[^\n]+\n/, '')
          .replace(/[#*`_>]+/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 175);
        dedupedByTitle.set(chunk.title, {
          id: chunk.id,
          title: chunk.title,
          category: chunk.category,
          excerpt: cleanExcerpt.length >= 175 ? `${cleanExcerpt}…` : cleanExcerpt,
          score: Number(score.toFixed(2)),
        });
      }
    }

    const chunks = selected.map((s) => s.chunk);
    const citations = Array.from(dedupedByTitle.values());

    const contextSections: string[] = [];
    if (deterministicNotes.length > 0) {
      contextSections.push(
        '### Hasil Perhitungan Eksak (Gunakan angka ini secara presisi):\n' +
          deterministicNotes.map((n) => `- ${n}`).join('\n'),
      );
    }
    if (chunks.length > 0) {
      contextSections.push(
        '### Referensi Basis Pengetahuan Zodiak:\n' +
          chunks
            .map((c, idx) => `[Sumber ${idx + 1}: ${c.title} (${c.category})]\n${c.text.slice(0, 1200)}`)
            .join('\n\n'),
      );
    }

    return {
      chunks,
      citations,
      deterministicNotes,
      contextPrompt: contextSections.join('\n\n'),
    };
  }
}

let cachedIndex: ZodiacRagIndex | null = null;

export function getZodiacRagIndex(): ZodiacRagIndex {
  if (!cachedIndex) {
    cachedIndex = new ZodiacRagIndex(BUNDLED_CORPUS_FILES);
  }
  return cachedIndex;
}
