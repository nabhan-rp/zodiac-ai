# Dokumentasi Internal Deployment — Cakrawala Zodiak (`ai.nabhanrp.com/zodiak/*`)

> **INTERNAL REPOSITORY ONLY**: Folder `/docs/` dan `/CHANGELOG.md` disimpan khusus di repositori Git dan tidak pernah dipublikasikan ke antarmuka web publik.

## Daftar Panduan
1. [01 — Deploy Cloudflare Workers & Pages Functions (2-Tier Build)](./01-deploy-cloudflare-workers-dan-pages.md)
2. [02 — Konfigurasi Bindings: D1, KV, R2, AI Search, Vectorize, Cron & Durable Objects](./02-bindings-d1-kv-r2-ai-search-vectorize-do.md)
3. [03 — VZ Account OIDC, Turnstile, Voice (Azure TTS / Whisper STT), & Self-Hosted Inference](./03-oidc-turnstile-voice-dan-custom-inference.md)

## Ringkasan Arsitektur Ekosistem Cloudflare
- **Frontend**: Angular 21 Zoneless SSR + Tailwind CSS v4 (`dist/app/browser`) dengan dukungan dwibahasa (`ID`/`EN`), Theme Switcher (`system`/`light`/`dark`), dan Live Public Changelog modal.
- **Hybrid Runtime**:
  - **Cloudflare Workers**: `cloudflare/worker.ts` (mengikat `ASSETS`, `DB`, `KV`, `BUCKET`, `AI`, `AI_SEARCH`, `VECTORIZE`, `COLLAB_ROOMS` Durable Object, plus Cron `scheduled()` 03:00 UTC).
  - **Cloudflare Pages Functions**: `functions/[[path]].ts` (catch-all bridge ke `cloudflare/edge-api.ts` untuk deployment Pages).
- **Routing Subpath Hemat DNS**: Menggunakan `routes` (`pattern = "ai.nabhanrp.com/zodiak*"`, `zone_name = "nabhanrp.com"`) di atas wildcard `*.nabhanrp.com AAAA 100::` tanpa menambah DNS record subdomain baru.
