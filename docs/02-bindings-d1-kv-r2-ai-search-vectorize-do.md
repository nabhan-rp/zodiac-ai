# 02 — Konfigurasi Bindings: D1, KV, R2, AI Search, Vectorize, Cron & Durable Objects

## 1. Membuat Resource di Cloudflare Dashboard / Wrangler CLI

```bash
# D1 Database (Riwayat percakapan, Kode Sesi Anonim, Persona, Ruang Kolaborasi, Chunk Dokumen)
npx wrangler d1 create cakrawala-zodiak-db

# KV Namespace (Cache katalog, rate-limit anti-abuse, hard quota 3j/harian/mingguan)
npx wrangler kv namespace create ZODIAK_KV

# R2 Bucket (Lampiran sementara pengguna, dibersihkan otomatis oleh Cron)
npx wrangler r2 bucket create cakrawala-zodiak-uploads

# Vectorize Index (768 dimensi sesuai @cf/baai/bge-base-en-v1.5)
npx wrangler vectorize create cakrawala-zodiak-vec --dimensions=768 --metric=cosine
```

Salin `database_id` (D1) dan `id` (KV) yang dihasilkan ke `wrangler.toml`.

## 2. Menginisialisasi Skema D1
```bash
# Lokal
npx wrangler d1 execute cakrawala-zodiak-db --local --file=./cloudflare/schema.sql

# Produksi
npx wrangler d1 execute cakrawala-zodiak-db --remote --file=./cloudflare/schema.sql
```

Tabel utama pada `cloudflare/schema.sql`:
- `session_codes` — Hash SHA-256 kode sesi anonim bergaya `ZK-XXXX-XXXX-XXXX-XXXX` (tidak pernah menyimpan plaintext).
- `chat_threads` & `chat_messages` — Multi-percakapan, `pinned`, `parent_thread_id` (fork/duplicate), `deleted_at` (Recycle Bin 14 hari), metadata model & kutipan.
- `user_personas` — Studio Persona AI Kustom (khusus akun OIDC).
- `uploaded_documents` & `uploaded_doc_chunks` — Berkas terunggah + potongan teks untuk Mode Dokumen Saja anti-halusinasi.
- `collab_rooms` & `collab_room_keys` — Pengaturan privasi ruang kolaborasi (`visibility`, `access_mode`, `pin_hash`, `allowed_emails_json`, `waiting_room_enabled`, `allow_guest_prompt`, `expires_at`, `is_revoked`).

## 3. Hibrida RAG 3-Lapis (AI Search + Vectorize + BM25)
- **Cloudflare AI Search (AutoRAG)**: Ikat indeks AI Search pada binding `AI_SEARCH` (atau isi `AI_SEARCH_NAME`) dan unggah korpus `public/assets/aistudio/` ke R2 sumber AI Search.
- **Cloudflare Vectorize**: Ikat pada `VECTORIZE` dengan embedding Workers AI `@cf/baai/bge-base-en-v1.5`.
- **BM25 Terbundel (`src/lib/generated-corpus.mjs`)**: Selalu tersedia sebagai lapis dasar zero-latency dan digabung memakai Reciprocal Rank Fusion (`mergeHybridRagResults`).

## 4. Cron Maintenance (`0 3 * * *` UTC)
Handler `scheduled()` pada `cloudflare/worker.ts` secara otomatis:
- Menghapus permanen percakapan di Recycle Bin yang berumur > 14 hari (`deleted_at < now - 14d`).
- Menghapus berkas sementara di R2 dan baris `uploaded_documents` yang sudah kedaluwarsa.
- Menonaktifkan `collab_rooms` yang sudah melewati `expires_at`.

## 5. Durable Objects (`ZodiacCollabRoomDO`)
Kelas `ZodiacCollabRoomDO` pada `cloudflare/collab-room-do.ts` menggunakan WebSocket Hibernation API untuk mengelola kehadiran peserta real-time, antrean Ruang Tunggu (Admit/Deny oleh Host), dan broadcast balasan AI ke seluruh peserta.
