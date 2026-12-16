# 01 — Deploy Cloudflare Workers & Pages Functions (Strategi 2-Tier Build)

## Mengapa Menggunakan 2-Tier Build?
Angular 21 SSR + esbuild + TypeScript memiliki jejak memori lebih besar daripada proyek React/Vite murni saat berjalan di container sandbox berkapasitas RAM terbatas. Agar tidak terkena OOM (Out of Memory) namun tetap 100% lengkap di produksi Cloudflare:

1. **Corpus Bundle Zero-AST (`scripts/bundle-corpus.mjs`)**:
   - Menulis korpus 38 berkas ke `src/lib/generated-corpus.mjs` + definisi 2 baris `src/lib/generated-corpus.d.ts` sehingga `tsc` tidak perlu mem-parsing AST TypeScript raksasa.
2. **Tier 1 — Build Ringan Sandbox / Lokal (`npm run build` / `npm run build:sandbox`)**:
   - Membatasi heap V8 via `NODE_OPTIONS=--max-old-space-size=1024` dan menjaga externalization `["@google/genai", "ws"]` di `angular.json`.
   - Tidak ada fitur yang dibuang; fallback lokal (`localStorage` + in-memory store + `ws` hub) berjalan penuh.
3. **Tier 2 — Build Penuh Produksi Cloudflare (`npm run cf:build`)**:
   - Menjalankan `npm run corpus:bundle` lalu build produksi Angular penuh (`ng build --configuration production`) siap deploy ke Cloudflare Workers Assets maupun Cloudflare Pages.

---

## A. Deploy ke Cloudflare Workers (Disarankan — Mendukung Full Bindings + Cron + Durable Objects)

```bash
# 1. Pasang dependensi & bangun korpus + dist/app/browser
npm ci
npm run cf:build

# 2. Terapkan migrasi skema D1 ke produksi
npx wrangler d1 execute cakrawala-zodiak-db --remote --file=./cloudflare/schema.sql

# 3. Set semua secrets (lihat panduan 03)
npx wrangler secret put SESSION_SIGNING_SECRET
npx wrangler secret put OIDC_CLIENT_ID
npx wrangler secret put OIDC_CLIENT_SECRET
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put TURNSTILE_SECRET_KEY

# 4. Deploy ke route ai.nabhanrp.com/zodiak*
npm run cf:deploy
```

### Verifikasi Route Subpath (Tanpa Subdomain Baru)
Pastikan di `wrangler.toml` bagian route **tetap menggunakan `routes`** dan **BUKAN `custom_domain`**:
```toml
routes = [
  { pattern = "ai.nabhanrp.com/zodiak*", zone_name = "nabhanrp.com" }
]
```
Karena zona `nabhanrp.com` sudah memiliki record wildcard `*.nabhanrp.com AAAA 100::`, pola `routes` ini menghemat jatah 200 DNS record paket gratis Cloudflare.

---

## B. Deploy ke Cloudflare Pages + Pages Functions
Jika ingin men-deploy frontend + API via Cloudflare Pages:
- **Build command**: `npm run cf:build`
- **Build output directory**: `dist/app/browser`
- **Functions directory**: `functions/` (`functions/[[path]].ts` otomatis terdeteksi oleh Pages)
- Atau via CLI:
```bash
npm run cf:pages:deploy
```
> Catatan: Untuk Durable Objects (`COLLAB_ROOMS`) dan Cron Triggers (`0 3 * * *`), gunakan Worker utama (`cloudflare/worker.ts`) atau ikat Service Binding dari Pages ke Worker tersebut.
