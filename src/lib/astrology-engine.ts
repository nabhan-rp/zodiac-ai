export type ZodiacSignName =
  | 'Aries'
  | 'Taurus'
  | 'Gemini'
  | 'Cancer'
  | 'Leo'
  | 'Virgo'
  | 'Libra'
  | 'Scorpio'
  | 'Sagitarius'
  | 'Capricorn'
  | 'Aquarius'
  | 'Pisces';

export type ZodiacElement = 'Api' | 'Tanah' | 'Udara' | 'Air';

export type PlanetNameId =
  | 'Matahari'
  | 'Bulan'
  | 'Merkurius'
  | 'Venus'
  | 'Mars'
  | 'Jupiter'
  | 'Saturnus'
  | 'Uranus'
  | 'Neptunus'
  | 'Pluto';

export interface SignMeta {
  name: ZodiacSignName;
  symbol: string;
  element: ZodiacElement;
  modality: 'Kardinal' | 'Tetap' | 'Mutable';
  polarity: 'Positif' | 'Negatif';
  startDeg: number;
}

export const SIGN_ORDER: readonly ZodiacSignName[] = [
  'Aries',
  'Taurus',
  'Gemini',
  'Cancer',
  'Leo',
  'Virgo',
  'Libra',
  'Scorpio',
  'Sagitarius',
  'Capricorn',
  'Aquarius',
  'Pisces',
] as const;

export const SIGNS_META: readonly SignMeta[] = [
  { name: 'Aries', symbol: '♈', element: 'Api', modality: 'Kardinal', polarity: 'Positif', startDeg: 0 },
  { name: 'Taurus', symbol: '♉', element: 'Tanah', modality: 'Tetap', polarity: 'Negatif', startDeg: 30 },
  { name: 'Gemini', symbol: '♊', element: 'Udara', modality: 'Mutable', polarity: 'Positif', startDeg: 60 },
  { name: 'Cancer', symbol: '♋', element: 'Air', modality: 'Kardinal', polarity: 'Negatif', startDeg: 90 },
  { name: 'Leo', symbol: '♌', element: 'Api', modality: 'Tetap', polarity: 'Positif', startDeg: 120 },
  { name: 'Virgo', symbol: '♍', element: 'Tanah', modality: 'Mutable', polarity: 'Negatif', startDeg: 150 },
  { name: 'Libra', symbol: '♎', element: 'Udara', modality: 'Kardinal', polarity: 'Positif', startDeg: 180 },
  { name: 'Scorpio', symbol: '♏', element: 'Air', modality: 'Tetap', polarity: 'Negatif', startDeg: 210 },
  { name: 'Sagitarius', symbol: '♐', element: 'Api', modality: 'Mutable', polarity: 'Positif', startDeg: 240 },
  { name: 'Capricorn', symbol: '♑', element: 'Tanah', modality: 'Kardinal', polarity: 'Negatif', startDeg: 270 },
  { name: 'Aquarius', symbol: '♒', element: 'Udara', modality: 'Tetap', polarity: 'Positif', startDeg: 300 },
  { name: 'Pisces', symbol: '♓', element: 'Air', modality: 'Mutable', polarity: 'Negatif', startDeg: 330 },
] as const;

export const PLANET_ORDER: readonly PlanetNameId[] = [
  'Matahari',
  'Bulan',
  'Merkurius',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturnus',
  'Uranus',
  'Neptunus',
  'Pluto',
] as const;

const SIGN_ALIASES: Record<string, ZodiacSignName> = {
  aries: 'Aries',
  taurus: 'Taurus',
  gemini: 'Gemini',
  cancer: 'Cancer',
  leo: 'Leo',
  virgo: 'Virgo',
  libra: 'Libra',
  scorpio: 'Scorpio',
  sagitarius: 'Sagitarius',
  sagittarius: 'Sagitarius',
  capricorn: 'Capricorn',
  aquarius: 'Aquarius',
  pisces: 'Pisces',
};

const PLANET_ALIASES: Record<string, PlanetNameId> = {
  matahari: 'Matahari',
  sun: 'Matahari',
  bulan: 'Bulan',
  moon: 'Bulan',
  merkurius: 'Merkurius',
  mercury: 'Merkurius',
  venus: 'Venus',
  mars: 'Mars',
  jupiter: 'Jupiter',
  saturnus: 'Saturnus',
  saturn: 'Saturnus',
  uranus: 'Uranus',
  neptunus: 'Neptunus',
  neptune: 'Neptunus',
  pluto: 'Pluto',
};

const ASPECT_RULES = [
  { name: 'Conjunction', labelId: 'Konjungsi', exact: 0, maxOrb: 8.0, category: 'Fusi' },
  { name: 'Semi-sextile', labelId: 'Semi-sekstil', exact: 30, maxOrb: 2.0, category: 'Titik Buta' },
  { name: 'Sextile', labelId: 'Sekstil', exact: 60, maxOrb: 5.0, category: 'Harmoni Kooperatif' },
  { name: 'Square', labelId: 'Kuadratur', exact: 90, maxOrb: 7.0, category: 'Ketegangan Dinamis' },
  { name: 'Trine', labelId: 'Trigon', exact: 120, maxOrb: 7.0, category: 'Harmoni Alami' },
  { name: 'Quincunx', labelId: 'Kuinkunks', exact: 150, maxOrb: 3.0, category: 'Penyesuaian Canggung' },
  { name: 'Opposition', labelId: 'Oposisi', exact: 180, maxOrb: 8.0, category: 'Polaritas Tarik-Ulur' },
] as const;

const CHALDEAN_ORDER: readonly PlanetNameId[] = [
  'Mars',
  'Matahari',
  'Venus',
  'Merkurius',
  'Bulan',
  'Saturnus',
  'Jupiter',
];

const BY_ELEMENT_MODERN: Record<ZodiacElement, readonly [ZodiacSignName, PlanetNameId][]> = {
  Api: [
    ['Aries', 'Mars'],
    ['Leo', 'Matahari'],
    ['Sagitarius', 'Jupiter'],
  ],
  Tanah: [
    ['Taurus', 'Venus'],
    ['Virgo', 'Merkurius'],
    ['Capricorn', 'Saturnus'],
  ],
  Udara: [
    ['Gemini', 'Merkurius'],
    ['Libra', 'Venus'],
    ['Aquarius', 'Uranus'],
  ],
  Air: [
    ['Cancer', 'Bulan'],
    ['Scorpio', 'Pluto'],
    ['Pisces', 'Neptunus'],
  ],
};

interface ClassicalDignityRule {
  domicile: readonly ZodiacSignName[];
  exaltation: readonly [ZodiacSignName, number];
  detriment: readonly ZodiacSignName[];
  fall: ZodiacSignName;
}

const CLASSICAL_DIGNITIES: Partial<Record<PlanetNameId, ClassicalDignityRule>> = {
  Matahari: { domicile: ['Leo'], exaltation: ['Aries', 19], detriment: ['Aquarius'], fall: 'Libra' },
  Bulan: { domicile: ['Cancer'], exaltation: ['Taurus', 3], detriment: ['Capricorn'], fall: 'Scorpio' },
  Merkurius: {
    domicile: ['Gemini', 'Virgo'],
    exaltation: ['Virgo', 15],
    detriment: ['Sagitarius', 'Pisces'],
    fall: 'Pisces',
  },
  Venus: {
    domicile: ['Taurus', 'Libra'],
    exaltation: ['Pisces', 27],
    detriment: ['Scorpio', 'Aries'],
    fall: 'Virgo',
  },
  Mars: {
    domicile: ['Aries', 'Scorpio'],
    exaltation: ['Capricorn', 28],
    detriment: ['Libra', 'Taurus'],
    fall: 'Cancer',
  },
  Jupiter: {
    domicile: ['Sagitarius', 'Pisces'],
    exaltation: ['Cancer', 15],
    detriment: ['Gemini', 'Virgo'],
    fall: 'Capricorn',
  },
  Saturnus: {
    domicile: ['Capricorn', 'Aquarius'],
    exaltation: ['Libra', 21],
    detriment: ['Cancer', 'Leo'],
    fall: 'Aries',
  },
};

const MODERN_OUTER: Partial<Record<PlanetNameId, { domicile: readonly ZodiacSignName[]; detriment: readonly ZodiacSignName[] }>> = {
  Uranus: { domicile: ['Aquarius'], detriment: ['Leo'] },
  Neptunus: { domicile: ['Pisces'], detriment: ['Virgo'] },
  Pluto: { domicile: ['Scorpio'], detriment: ['Taurus'] },
};

const EGYPTIAN_TERMS: Record<ZodiacSignName, readonly [number, number, PlanetNameId][]> = {
  Aries: [[0, 6, 'Jupiter'], [6, 12, 'Venus'], [12, 20, 'Merkurius'], [20, 25, 'Mars'], [25, 30, 'Saturnus']],
  Taurus: [[0, 8, 'Venus'], [8, 14, 'Merkurius'], [14, 22, 'Jupiter'], [22, 27, 'Saturnus'], [27, 30, 'Mars']],
  Gemini: [[0, 6, 'Merkurius'], [6, 12, 'Jupiter'], [12, 17, 'Venus'], [17, 24, 'Mars'], [24, 30, 'Saturnus']],
  Cancer: [[0, 7, 'Mars'], [7, 13, 'Venus'], [13, 19, 'Merkurius'], [19, 26, 'Jupiter'], [26, 30, 'Saturnus']],
  Leo: [[0, 6, 'Jupiter'], [6, 11, 'Venus'], [11, 18, 'Saturnus'], [18, 24, 'Merkurius'], [24, 30, 'Mars']],
  Virgo: [[0, 7, 'Merkurius'], [7, 17, 'Venus'], [17, 21, 'Jupiter'], [21, 28, 'Mars'], [28, 30, 'Saturnus']],
  Libra: [[0, 6, 'Saturnus'], [6, 14, 'Merkurius'], [14, 21, 'Jupiter'], [21, 28, 'Venus'], [28, 30, 'Mars']],
  Scorpio: [[0, 7, 'Mars'], [7, 11, 'Venus'], [11, 19, 'Merkurius'], [19, 24, 'Jupiter'], [24, 30, 'Saturnus']],
  Sagitarius: [[0, 12, 'Jupiter'], [12, 17, 'Venus'], [17, 21, 'Merkurius'], [21, 26, 'Saturnus'], [26, 30, 'Mars']],
  Capricorn: [[0, 7, 'Merkurius'], [7, 14, 'Jupiter'], [14, 22, 'Venus'], [22, 26, 'Saturnus'], [26, 30, 'Mars']],
  Aquarius: [[0, 7, 'Merkurius'], [7, 13, 'Venus'], [13, 20, 'Jupiter'], [20, 25, 'Mars'], [25, 30, 'Saturnus']],
  Pisces: [[0, 12, 'Venus'], [12, 16, 'Jupiter'], [16, 19, 'Merkurius'], [19, 28, 'Mars'], [28, 30, 'Saturnus']],
};

export function normalizeSign(raw: string): ZodiacSignName | null {
  return SIGN_ALIASES[raw.trim().toLowerCase()] ?? null;
}

export function normalizePlanet(raw: string): PlanetNameId | null {
  return PLANET_ALIASES[raw.trim().toLowerCase()] ?? null;
}

export function toAbsoluteLongitude(sign: ZodiacSignName, degree: number): number {
  if (!Number.isFinite(degree) || degree < 0 || degree >= 30) {
    throw new Error('Derajat dalam zodiak harus berada pada rentang 0 hingga < 30.');
  }
  const idx = SIGN_ORDER.indexOf(sign);
  return Number((idx * 30 + degree).toFixed(4));
}

export function fromAbsoluteLongitude(lon: number): { sign: ZodiacSignName; degree: number } {
  const normalized = ((lon % 360) + 360) % 360;
  const idx = Math.floor(normalized / 30) % 12;
  const degree = Number((normalized % 30).toFixed(4));
  return { sign: SIGN_ORDER[idx], degree };
}

export function shortestAngle(lon1: number, lon2: number): number {
  const diff = Math.abs(lon1 - lon2) % 360;
  return Number(Math.min(diff, 360 - diff).toFixed(4));
}

export function formatDms(degFloat: number): string {
  let d = Math.floor(degFloat);
  const mFull = (degFloat - d) * 60;
  let m = Math.floor(mFull);
  let s = Math.round((mFull - m) * 60);
  if (s === 60) {
    s = 0;
    m += 1;
  }
  if (m === 60) {
    m = 0;
    d += 1;
  }
  return `${d}°${String(m).padStart(2, '0')}'${String(s).padStart(2, '0')}"`;
}

export function lahiriAyanamsaDeg(year = 2026): number {
  const base2000 = 23 + 51 / 60 + 25.5 / 3600;
  return base2000 + (year - 2000) * (50.29 / 3600);
}

export interface AspectCalculationResult {
  point1: { sign: ZodiacSignName; degree: number; absoluteLon: number };
  point2: { sign: ZodiacSignName; degree: number; absoluteLon: number };
  actualAngle: number;
  aspect: string;
  aspectLabelId: string;
  category: string;
  exactAngle: number | null;
  orb: number | null;
  wholeSignAngle: number;
  isOutOfSign: boolean;
  interpretationNote: string;
}

export function detectAspectBetween(
  sign1: ZodiacSignName,
  deg1: number,
  sign2: ZodiacSignName,
  deg2: number,
): AspectCalculationResult {
  const lon1 = toAbsoluteLongitude(sign1, deg1);
  const lon2 = toAbsoluteLongitude(sign2, deg2);
  const angle = shortestAngle(lon1, lon2);

  const idx1 = SIGN_ORDER.indexOf(sign1);
  const idx2 = SIGN_ORDER.indexOf(sign2);
  const rawSignSteps = Math.abs(idx1 - idx2);
  const minSignSteps = Math.min(rawSignSteps, 12 - rawSignSteps);
  const wholeSignAngle = minSignSteps * 30;

  let best: (typeof ASPECT_RULES)[number] | null = null;
  let bestOrb = Infinity;

  for (const rule of ASPECT_RULES) {
    const orb = Math.abs(angle - rule.exact);
    if (orb <= rule.maxOrb && orb < bestOrb) {
      best = rule;
      bestOrb = orb;
    }
  }

  if (!best) {
    return {
      point1: { sign: sign1, degree: deg1, absoluteLon: lon1 },
      point2: { sign: sign2, degree: deg2, absoluteLon: lon2 },
      actualAngle: angle,
      aspect: 'No Major Aspect',
      aspectLabelId: 'Tidak Ada Aspek Mayor',
      category: 'Netral / Di Luar Orb',
      exactAngle: null,
      orb: null,
      wholeSignAngle,
      isOutOfSign: false,
      interpretationNote: `Selisih sudut ${angle.toFixed(2)}° berada di luar batas toleransi orb aspek mayor maupun minor kunci.`,
    };
  }

  const isOutOfSign = best.exact !== wholeSignAngle;
  const roundedOrb = Number(bestOrb.toFixed(2));
  const interpretationNote = isOutOfSign
    ? `Aspek out-of-sign (dissociate): secara tanda penuh berjarak ${wholeSignAngle}°, namun secara derajat aktual membentuk ${best.name} (${best.exact}°) dengan orb ${roundedOrb}°.`
    : `Aspek in-sign standar: jarak tanda (${wholeSignAngle}°) selaras dengan sudut derajat aktual ${angle.toFixed(2)}° (orb ${roundedOrb}°).`;

  return {
    point1: { sign: sign1, degree: deg1, absoluteLon: lon1 },
    point2: { sign: sign2, degree: deg2, absoluteLon: lon2 },
    actualAngle: angle,
    aspect: best.name,
    aspectLabelId: best.labelId,
    category: best.category,
    exactAngle: best.exact,
    orb: roundedOrb,
    wholeSignAngle,
    isOutOfSign,
    interpretationNote,
  };
}

export function getEgyptianTermRuler(sign: ZodiacSignName, degree: number): PlanetNameId {
  const bands = EGYPTIAN_TERMS[sign];
  for (const [start, end, ruler] of bands) {
    if (degree >= start && degree < end) {
      return ruler;
    }
  }
  return bands[bands.length - 1][2];
}

export interface PlacementAnalysisResult {
  input: {
    planet: PlanetNameId;
    sign: ZodiacSignName;
    element: ZodiacElement;
    degreeInSign: number;
    tropicalAbsoluteDeg: number;
    tropicalFormatted: string;
  };
  decans: {
    decanNumber: 1 | 2 | 3;
    degreeBand: string;
    modernTriplicity: { subSign: ZodiacSignName; subRuler: PlanetNameId };
    traditionalChaldeanFaceRuler: PlanetNameId;
  };
  egyptianTermRuler: PlanetNameId;
  essentialDignity: {
    system: string;
    conditions: string[];
    computedScoreExTriplicity: number | null;
    peregrineCandidate: boolean;
    sectNote: string;
  };
  siderealLahiri: {
    year: number;
    ayanamsaDeg: number;
    ayanamsaDms: string;
    siderealSign: ZodiacSignName;
    siderealDegreeInSign: number;
    siderealFormatted: string;
    shiftedSign: boolean;
  };
}

export function analyzePlacement(
  planetRaw: string,
  signRaw: string,
  degree: number,
  year = 2026,
): PlacementAnalysisResult {
  const planet = normalizePlanet(planetRaw);
  const sign = normalizeSign(signRaw);
  if (!planet) {
    throw new Error(`Planet tidak dikenali: ${planetRaw}`);
  }
  if (!sign) {
    throw new Error(`Zodiak tidak dikenali: ${signRaw}`);
  }
  if (!Number.isFinite(degree) || degree < 0 || degree >= 30) {
    throw new Error('Derajat harus berada pada rentang 0.0 hingga < 30.0.');
  }
  if (!Number.isFinite(year) || year < 1900 || year > 2100) {
    throw new Error('Tahun Ayanamsa harus berada pada rentang 1900 hingga 2100.');
  }

  const signIdx = SIGN_ORDER.indexOf(sign);
  const element = SIGNS_META[signIdx].element;
  const decanIdx = Math.min(2, Math.floor(degree / 10));
  const decanNumber = (decanIdx + 1) as 1 | 2 | 3;

  const elemGroup = BY_ELEMENT_MODERN[element];
  const elemPos = elemGroup.findIndex(([s]) => s === sign);
  const [tripSign, tripRuler] = elemGroup[(elemPos + decanIdx) % 3];
  const chaldeanRuler = CHALDEAN_ORDER[(signIdx * 3 + decanIdx) % 7];

  const termRuler = getEgyptianTermRuler(sign, degree);

  const tropAbs = toAbsoluteLongitude(sign, degree);
  const ayanamsa = lahiriAyanamsaDeg(year);
  const sidAbs = (((tropAbs - ayanamsa) % 360) + 360) % 360;
  const { sign: sidSign, degree: sidDeg } = fromAbsoluteLongitude(sidAbs);

  const classical = CLASSICAL_DIGNITIES[planet];
  let essentialDignity: PlacementAnalysisResult['essentialDignity'];

  if (classical) {
    let score = 0;
    const conditions: string[] = [];
    let hasPositive = false;

    if (classical.domicile.includes(sign)) {
      score += 5;
      conditions.push('Domicile (+5)');
      hasPositive = true;
    }

    const [exSign, exDeg] = classical.exaltation;
    if (sign === exSign) {
      score += 4;
      const exactNote =
        Math.abs(degree - exDeg) <= 1.0 ? ' [derajat eksaltasi eksak]' : ` [eksak di ${exDeg}°]`;
      conditions.push(`Exaltation (+4)${exactNote}`);
      hasPositive = true;
    }

    if (planet === termRuler) {
      score += 2;
      conditions.push('Egyptian Term (+2)');
      hasPositive = true;
    }

    if (planet === chaldeanRuler) {
      score += 1;
      conditions.push('Chaldean Face (+1)');
      hasPositive = true;
    }

    if (classical.detriment.includes(sign)) {
      score -= 5;
      conditions.push('Detriment (-5)');
    }

    if (sign === classical.fall) {
      score -= 4;
      conditions.push('Fall (-4)');
    }

    essentialDignity = {
      system: 'Klasik Ptolemaic / William Lilly',
      conditions:
        conditions.length > 0 ? conditions : ['Tidak ada dignity/debility mayor pada derajat ini'],
      computedScoreExTriplicity: score,
      peregrineCandidate: !hasPositive,
      sectNote:
        'Skor Triplicity (+3) bergantung pada peta siang/malam (sect); verifikasi akhir status Peregrine (-5) memerlukan pengecekan Triplicity.',
    };
  } else {
    const outer = MODERN_OUTER[planet];
    const conditions: string[] = [];
    if (outer?.domicile.includes(sign)) {
      conditions.push('Domicile Modern');
    } else if (outer?.detriment.includes(sign)) {
      conditions.push('Detriment Modern');
    } else {
      conditions.push('Netral (atribusi modern)');
    }

    essentialDignity = {
      system: 'Atribusi Planet Luar Modern',
      conditions,
      computedScoreExTriplicity: null,
      peregrineCandidate: false,
      sectNote: 'Planet luar (Uranus, Neptunus, Pluto) tidak termasuk tabel skor klasik 7 planet Ptolemy.',
    };
  }

  return {
    input: {
      planet,
      sign,
      element,
      degreeInSign: Number(degree.toFixed(4)),
      tropicalAbsoluteDeg: tropAbs,
      tropicalFormatted: `${formatDms(degree)} ${sign}`,
    },
    decans: {
      decanNumber,
      degreeBand: `${decanIdx * 10}°–${(decanIdx + 1) * 10}°`,
      modernTriplicity: { subSign: tripSign, subRuler: tripRuler },
      traditionalChaldeanFaceRuler: chaldeanRuler,
    },
    egyptianTermRuler: termRuler,
    essentialDignity,
    siderealLahiri: {
      year,
      ayanamsaDeg: Number(ayanamsa.toFixed(4)),
      ayanamsaDms: formatDms(ayanamsa),
      siderealSign: sidSign,
      siderealDegreeInSign: sidDeg,
      siderealFormatted: `${formatDms(sidDeg)} ${sidSign}`,
      shiftedSign: sidSign !== sign,
    },
  };
}

export function calculateSynodicPeriodDays(planetSiderealDays: number, earthDays = 365.256): number {
  const diff = Math.abs(1 / earthDays - 1 / planetSiderealDays);
  if (diff === 0) return Infinity;
  return Number((1 / diff).toFixed(1));
}
