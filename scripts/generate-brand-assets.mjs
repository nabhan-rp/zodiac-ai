import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

const PUBLIC_DIR = join(process.cwd(), 'public');

// CRC32 table for valid PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, min = 0, max = 1) {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function mixColor(base, overlay, alpha) {
  const a = clamp(alpha);
  return [
    base[0] * (1 - a) + overlay[0] * a,
    base[1] * (1 - a) + overlay[1] * a,
    base[2] * (1 - a) + overlay[2] * a,
  ];
}

/**
 * Renders the Cakrawala Zodiak celestial compass emblem with 2x2 supersampling.
 * maskable=true adds 14% safe-zone padding and full-bleed navy canvas for Android adaptive icons.
 */
function renderEmblemPng(size, { maskable = false, rounded = true } = {}) {
  const rgba = Buffer.alloc(size * size * 4);
  const scale = maskable ? 0.72 : 0.88;
  const cornerRadius = rounded && !maskable ? 0.22 : 0;

  const bgTop = [15, 23, 42]; // #0F172A deep astronomical slate
  const bgBot = [30, 58, 138]; // #1E3A8A celestial indigo-blue
  const ringGold = [226, 200, 135]; // warm editorial brass/gold
  const starCream = [248, 250, 252]; // crisp alabaster white
  const accentBlue = [96, 165, 250]; // subtle sapphire highlight

  const sample = (nx, ny) => {
    // Rounded rect alpha
    let maskAlpha = 1;
    if (cornerRadius > 0) {
      const half = 1 - cornerRadius;
      const qx = Math.max(Math.abs(nx) - half, 0);
      const qy = Math.max(Math.abs(ny) - half, 0);
      const dist = Math.hypot(qx, qy) - cornerRadius;
      maskAlpha = 1 - smoothstep(-0.015, 0.015, dist);
      if (maskAlpha <= 0.001) return [0, 0, 0, 0];
    }

    // Background gradient
    const g = clamp((ny + 1) * 0.5);
    let col = [
      bgTop[0] * (1 - g) + bgBot[0] * g,
      bgTop[1] * (1 - g) + bgBot[1] * g,
      bgTop[2] * (1 - g) + bgBot[2] * g,
    ];

    // Subtle radial zenith glow
    const rFull = Math.hypot(nx, ny);
    const glow = Math.exp(-rFull * rFull * 2.4) * 0.2;
    col = mixColor(col, accentBlue, glow);

    // Coordinate scaled inside safe zone
    const x = nx / scale;
    const y = ny / scale;
    const r = Math.hypot(x, y);
    const angle = Math.atan2(y, x);

    // Outer ecliptic ring
    const outerRingDist = Math.abs(r - 0.78);
    const outerRingAlpha = 1 - smoothstep(0.028, 0.046, outerRingDist);
    col = mixColor(col, ringGold, outerRingAlpha * 0.92);

    // Inner ecliptic ring
    const innerRingDist = Math.abs(r - 0.62);
    const innerRingAlpha = 1 - smoothstep(0.014, 0.028, innerRingDist);
    col = mixColor(col, ringGold, innerRingAlpha * 0.58);

    // 12 zodiac ecliptic tick marks between inner and outer ring
    if (r >= 0.62 && r <= 0.78) {
      const sector = ((angle + Math.PI) / (Math.PI * 2)) * 12;
      const frac = Math.abs(sector - Math.round(sector));
      const angDist = frac * ((Math.PI * 2) / 12) * r;
      const tickAlpha = 1 - smoothstep(0.012, 0.024, angDist);
      col = mixColor(col, ringGold, tickAlpha * 0.78);
    }

    // Primary 4-point compass star (N/E/S/W)
    const ax = Math.abs(x);
    const ay = Math.abs(y);
    const dMain = Math.pow(ax, 0.58) + Math.pow(ay, 0.58);
    const starMainAlpha = 1 - smoothstep(0.57, 0.61, dMain);
    col = mixColor(col, starCream, starMainAlpha * 0.98);

    // Secondary 4-point diagonal star (NE/SE/SW/NW)
    const rx = Math.abs((x + y) * 0.7071);
    const ry = Math.abs((x - y) * 0.7071);
    const dDiag = Math.pow(rx, 0.64) + Math.pow(ry, 0.64);
    const starDiagAlpha = 1 - smoothstep(0.41, 0.45, dDiag);
    col = mixColor(col, ringGold, starDiagAlpha * 0.88);

    // Center zenith dot
    const centerAlpha = 1 - smoothstep(0.08, 0.11, r);
    col = mixColor(col, [15, 23, 42], centerAlpha * 0.92);
    const coreDot = 1 - smoothstep(0.04, 0.06, r);
    col = mixColor(col, ringGold, coreDot);

    return [col[0], col[1], col[2], maskAlpha * 255];
  };

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let rAcc = 0;
      let gAcc = 0;
      let bAcc = 0;
      let aAcc = 0;
      // 2x2 supersampling
      for (let sy = 0; sy < 2; sy++) {
        for (let sx = 0; sx < 2; sx++) {
          const nx = ((px + (sx + 0.5) * 0.5) / size) * 2 - 1;
          const ny = ((py + (sy + 0.5) * 0.5) / size) * 2 - 1;
          const [cr, cg, cb, ca] = sample(nx, ny);
          rAcc += cr;
          gAcc += cg;
          bAcc += cb;
          aAcc += ca;
        }
      }
      const idx = (py * size + px) * 4;
      rgba[idx] = Math.round(rAcc / 4);
      rgba[idx + 1] = Math.round(gAcc / 4);
      rgba[idx + 2] = Math.round(bAcc / 4);
      rgba[idx + 3] = Math.round(aAcc / 4);
    }
  }

  return encodePng(size, size, rgba);
}

/**
 * Generates a crisp 1200x630 OpenGraph social share card PNG with the celestial emblem & orbital grid.
 */
function renderOgCardPng() {
  const width = 1200;
  const height = 630;
  const rgba = Buffer.alloc(width * height * 4);
  const bgA = [11, 17, 32];
  const bgB = [30, 58, 138];
  const ringGold = [226, 200, 135];
  const starCream = [248, 250, 252];

  const cx = width * 0.5;
  const cy = height * 0.5;
  const unit = 230;

  for (let py = 0; py < height; py++) {
    const gy = py / height;
    for (let px = 0; px < width; px++) {
      const gx = px / width;
      const g = clamp(gy * 0.7 + gx * 0.3);
      let col = [
        bgA[0] * (1 - g) + bgB[0] * g,
        bgA[1] * (1 - g) + bgB[1] * g,
        bgA[2] * (1 - g) + bgB[2] * g,
      ];

      // Subtle latitude/longitude ecliptic grid lines
      const x = (px - cx) / unit;
      const y = (py - cy) / unit;
      const r = Math.hypot(x, y);
      const angle = Math.atan2(y, x);

      const radialGlow = Math.exp(-r * r * 0.7) * 0.25;
      col = mixColor(col, [59, 130, 246], radialGlow);

      // Large ambient ecliptic orbit rings
      for (const rr of [1.15, 1.55, 2.05]) {
        const d = Math.abs(r - rr);
        if (d < 0.015) {
          col = mixColor(col, ringGold, (1 - d / 0.015) * 0.16);
        }
      }

      // Main center emblem
      const outerRing = 1 - smoothstep(0.022, 0.036, Math.abs(r - 0.78));
      col = mixColor(col, ringGold, outerRing * 0.92);

      const innerRing = 1 - smoothstep(0.012, 0.022, Math.abs(r - 0.62));
      col = mixColor(col, ringGold, innerRing * 0.58);

      if (r >= 0.62 && r <= 0.78) {
        const sector = ((angle + Math.PI) / (Math.PI * 2)) * 12;
        const frac = Math.abs(sector - Math.round(sector));
        const angDist = frac * ((Math.PI * 2) / 12) * r;
        const tickAlpha = 1 - smoothstep(0.01, 0.02, angDist);
        col = mixColor(col, ringGold, tickAlpha * 0.8);
      }

      const dMain = Math.pow(Math.abs(x), 0.58) + Math.pow(Math.abs(y), 0.58);
      col = mixColor(col, starCream, (1 - smoothstep(0.57, 0.6, dMain)) * 0.98);

      const rx = Math.abs((x + y) * 0.7071);
      const ry = Math.abs((x - y) * 0.7071);
      const dDiag = Math.pow(rx, 0.64) + Math.pow(ry, 0.64);
      col = mixColor(col, ringGold, (1 - smoothstep(0.41, 0.44, dDiag)) * 0.88);

      col = mixColor(col, [15, 23, 42], (1 - smoothstep(0.08, 0.1, r)) * 0.92);
      col = mixColor(col, ringGold, 1 - smoothstep(0.04, 0.055, r));

      const idx = (py * width + px) * 4;
      rgba[idx] = Math.round(col[0]);
      rgba[idx + 1] = Math.round(col[1]);
      rgba[idx + 2] = Math.round(col[2]);
      rgba[idx + 3] = 255;
    }
  }
  return encodePng(width, height, rgba);
}

/**
 * Packs multiple PNG frames (16, 32, 48) into a standard Windows/Browser multi-resolution .ico file.
 */
function buildIcoFromPngs(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // icon type
  header.writeUInt16LE(entries.length, 4);

  const dir = Buffer.alloc(entries.length * 16);
  let offset = 6 + dir.length;

  entries.forEach((entry, i) => {
    const base = i * 16;
    dir[base] = entry.size >= 256 ? 0 : entry.size;
    dir[base + 1] = entry.size >= 256 ? 0 : entry.size;
    dir[base + 2] = 0;
    dir[base + 3] = 0;
    dir.writeUInt16LE(1, base + 4); // planes
    dir.writeUInt16LE(32, base + 6); // bpp
    dir.writeUInt32LE(entry.png.length, base + 8);
    dir.writeUInt32LE(offset, base + 12);
    offset += entry.png.length;
  });

  return Buffer.concat([header, dir, ...entries.map((e) => e.png)]);
}

const brandSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="Cakrawala Zodiak">
  <defs>
    <linearGradient id="czBg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0F172A"/>
      <stop offset="100%" stop-color="#1E3A8A"/>
    </linearGradient>
    <radialGradient id="czGlow" cx="50%" cy="50%" r="48%">
      <stop offset="0%" stop-color="#60A5FA" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#1E3A8A" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#czBg)"/>
  <circle cx="256" cy="256" r="220" fill="url(#czGlow)"/>
  <circle cx="256" cy="256" r="176" fill="none" stroke="#E2C887" stroke-width="11"/>
  <circle cx="256" cy="256" r="140" fill="none" stroke="#E2C887" stroke-opacity="0.62" stroke-width="5"/>
  <g stroke="#E2C887" stroke-width="5" stroke-opacity="0.82">
    <line x1="256" y1="80" x2="256" y2="116"/>
    <line x1="256" y1="396" x2="256" y2="432"/>
    <line x1="80" y1="256" x2="116" y2="256"/>
    <line x1="396" y1="256" x2="432" y2="256"/>
    <line x1="344" y1="103.6" x2="326" y2="134.8"/>
    <line x1="408.4" y1="168" x2="377.2" y2="186"/>
    <line x1="408.4" y1="344" x2="377.2" y2="326"/>
    <line x1="344" y1="408.4" x2="326" y2="377.2"/>
    <line x1="168" y1="408.4" x2="186" y2="377.2"/>
    <line x1="103.6" y1="344" x2="134.8" y2="326"/>
    <line x1="103.6" y1="168" x2="134.8" y2="186"/>
    <line x1="168" y1="103.6" x2="186" y2="134.8"/>
  </g>
  <path d="M256 154 L281 231 L358 256 L281 281 L256 358 L231 281 L154 256 L231 231 Z" fill="#E2C887" opacity="0.88" transform="rotate(45 256 256)"/>
  <path d="M256 122 L284 228 L390 256 L284 284 L256 390 L228 284 L122 256 L228 228 Z" fill="#F8FAFC"/>
  <circle cx="256" cy="256" r="22" fill="#0F172A"/>
  <circle cx="256" cy="256" r="10" fill="#E2C887"/>
</svg>
`;

const png16 = renderEmblemPng(16, { rounded: true });
const png32 = renderEmblemPng(32, { rounded: true });
const png48 = renderEmblemPng(48, { rounded: true });
const png180 = renderEmblemPng(180, { rounded: false });
const png192 = renderEmblemPng(192, { rounded: true });
const png512 = renderEmblemPng(512, { rounded: true });
const pngMaskable512 = renderEmblemPng(512, { maskable: true, rounded: false });
const ogCard = renderOgCardPng();
const ico = buildIcoFromPngs([
  { size: 16, png: png16 },
  { size: 32, png: png32 },
  { size: 48, png: png48 },
]);

writeFileSync(join(PUBLIC_DIR, 'icon.svg'), brandSvg, 'utf8');
writeFileSync(join(PUBLIC_DIR, 'favicon-16x16.png'), png16);
writeFileSync(join(PUBLIC_DIR, 'favicon-32x32.png'), png32);
writeFileSync(join(PUBLIC_DIR, 'favicon.ico'), ico);
writeFileSync(join(PUBLIC_DIR, 'apple-touch-icon.png'), png180);
writeFileSync(join(PUBLIC_DIR, 'pwa-192x192.png'), png192);
writeFileSync(join(PUBLIC_DIR, 'pwa-512x512.png'), png512);
writeFileSync(join(PUBLIC_DIR, 'pwa-maskable-512x512.png'), pngMaskable512);
writeFileSync(join(PUBLIC_DIR, 'og-card.png'), ogCard);

console.log('Generated brand icons, multi-size favicon.ico, maskable PWA icons, and og-card.png in public/.');
