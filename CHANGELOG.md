# Changelog (Internal Developer Log)

> File ini disimpan khusus untuk catatan pengembang di repositori Git. Catatan pembaruan ramah pengguna publik berada di komponen `PublicChangelogModal` (`src/app/components/public-changelog-modal.ts`).

## [2.0.0] - 2026-12-16
### Added — Ekosistem Full-Stack Cloudflare & Workspace AI Lengkap
- **Cloudflare Hybrid Deployment (`wrangler.toml`, `cloudflare/worker.ts`, `functions/[[path]].ts`)**:
  - Konfigurasi subpath `routes` (`ai.nabhanrp.com/zodiak*`, `zone_name = "nabhanrp.com"`) tanpa DNS subdomain baru.
  - Integrasi lengkap bindings: D1 (`DB`), KV (`KV`), R2 (`BUCKET`), Workers AI (`AI`), AI Search (`AI_SEARCH`), Vectorize (`VECTORIZE`), Durable Object (`COLLAB_ROOMS`), dan Cron Triggers (`0 3 * * *`).
- **2-Tier Memory-Safe Build Architecture**:
  - `scripts/bundle-corpus.mjs` memancarkan `src/lib/generated-corpus.mjs` + `src/lib/generated-corpus.d.ts` (zero TypeScript AST overhead).
  - Externalisasi `["@google/genai", "ws"]` di `angular.json` + pembatasan heap `NODE_OPTIONS=--max-old-space-size=1024` untuk `build` / `build:sandbox` dan full build produksi via `cf:build`.
- **4 Mode Sumber & Auto Smart Routing Dinamis (`src/lib/ai-router.ts`, `cloudflare/ai-providers.ts`)**:
  - Mode `korpus` (Hibrida AI Search + Vectorize + BM25 + matematika astronomi), `dokumen` (ketat anti-halusinasi khusus berkas unggahan), `web` (Google / Brave grounding), dan `murni`.
  - Routing otomatis per giliran berdasarkan kompleksitas pertanyaan dan mode penalaran (`fast`, `low`, `high`, `hard`) lintas Workers AI, Gemini Free Tier (`gemini-3.5-flash-lite` + Gemma), Hugging Face, dan Self-Hosted (`ai.unul.dev`).
- **Kontrol Percakapan Granular & Memori 16 Obrolan (`src/lib/memory-optimizer.ts`)**:
  - Pin, Pencarian, Duplicate (seluruh percakapan), Fork (dari balasan AI mana pun), Recycle Bin 14 hari, kutip-balas teks parsial, hapus pesan individual (pengguna & AI), Preset + Custom Instruction, dan memori lintas 16 percakapan terakhir.
- **Identitas Ganda, Kuota Keras & Anti-Abuse (`src/lib/auth-session.ts`, `src/lib/quota-policy.ts`)**:
  - Kode Sesi Anonim bergaya Vikingfile (`ZK-XXXX-XXXX-XXXX-XXXX`, disimpan sebagai SHA-256 di D1) + VZ Account OIDC PKCE pop-up (`accounts.vz.gay`).
  - Kuota keras 3 tingkat (`guest: 10/25/80`, `hash: 15/40/150`, `oidc: 60/200/800`) dan verifikasi Cloudflare Turnstile.
  - Sinkronisasi otomatis D1 ↔ `localStorage` saat koneksi kembali pulih.
- **Studio Persona AI Kustom & Ruang Kolaborasi Real-Time (`cloudflare/collab-room-do.ts`, `src/lib/collab-policy.ts`)**:
  - Persona AI kustom (khusus login OIDC) dengan model, sumber, dan penalaran default.
  - Ruang kolaborasi WebSocket (Durable Object di Cloudflare, `ws` hub di SSR lokal) dengan tautan `?room=CODE`, kode 6 karakter, PIN, Kunci Akses, Daftar Email, dan Ruang Tunggu Host.
- **Suara Dua Arah, Antarmuka Dwibahasa (`ID`/`EN`), Theme Switcher (`system`/`light`/`dark`) & Live Public Changelog**:
  - Azure Speech TTS / browser fallback & Workers AI Whisper / Gemini STT.
  - Layanan `UiPrefs` (`src/app/services/ui-prefs.ts`) + anti-FOUC dark mode (`src/index.html`, `src/styles.css`).
  - Modal `PublicChangelogModal` di antarmuka publik dan panduan deployment internal di `/docs/`.

## [1.0.0] - 2026-12-16
### Added — Rilis Perdana Cakrawala Zodiak
- Mesin kalkulasi astronomi deterministik (`src/lib/astrology-engine.ts`), BM25 RAG korpus bahasa zodiak (`src/lib/rag-engine.ts`), Kalkulator 360°, Ensiklopedia 12 Zodiak/Rumah/Planet/36 Dekan/7 Studi Ilmiah, dan Analisis Dokumen.
