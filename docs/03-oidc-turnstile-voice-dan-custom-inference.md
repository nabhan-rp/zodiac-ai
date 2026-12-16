# 03 — VZ Account OIDC, Turnstile, Voice (TTS/STT) & Custom Inference

## 1. VZ Account OIDC (`accounts.vz.gay`)
Gunakan alur Authorization Code + PKCE (`S256`) berbasis pop-up dengan state cookie `HttpOnly; Secure; SameSite=None` dan verifikasi `event.origin` + `event.source` di client.

### Callback URLs yang Wajib Didaftarkan di OIDC Provider
- **Produksi**: `https://ai.nabhanrp.com/zodiak/auth/callback`
- **Development Sandbox**: `https://ais-dev-jikiusrmjwpmgqm324xasw-911975799872.asia-northeast1.run.app/auth/callback`
- **Shared Preview**: `https://ais-pre-jikiusrmjwpmgqm324xasw-911975799872.asia-northeast1.run.app/auth/callback`

### Secrets Wajib
```bash
npx wrangler secret put OIDC_CLIENT_ID
npx wrangler secret put OIDC_CLIENT_SECRET
npx wrangler secret put SESSION_SIGNING_SECRET   # minimal 32 byte acak
```

## 2. Cloudflare Turnstile (Anti-Abuse)
- Set `TURNSTILE_SITE_KEY` pada `[vars]` di `wrangler.toml`.
- Set `TURNSTILE_SECRET_KEY` sebagai Wrangler Secret:
```bash
npx wrangler secret put TURNSTILE_SECRET_KEY
```
- Aktif otomatis saat membuat Kode Sesi Anonim baru (`/api/session-code/create`) dan saat tamu memulai sesi percakapan baru (`/api/chat` dengan `isNewSession: true`).

## 3. Multi-Model, Auto Smart Routing & Kebijakan Bebas Model Gemini Berbayar
- **Model Gemini yang diizinkan**: Hanya `gemini-3.5-flash-lite` dan keluarga `gemma-3`/`gemma-4` (gratis). Model Gemini berbayar tidak pernah didaftarkan ataupun dipanggil.
- **Provider Pendukung**:
  - **Cloudflare Workers AI** (binding `AI` — Llama 3.1 8B, Llama 3.3 70B, DeepSeek R1 Distill Qwen 32B, Qwen 2.5 Coder 32B, Whisper).
  - **Gemini Free Tier**: `GEMINI_API_KEY`.
  - **Hugging Face Inference**: `HF_API_TOKEN`.
  - **Self-Hosted OpenAI-Compatible** (`ai.unul.dev` / vLLM / Ollama): `CUSTOM_LLM_BASE_URL`, `CUSTOM_LLM_API_KEY`, `CUSTOM_LLM_MODEL`.

## 4. Web Search Grounding (Google & Brave)
- **Brave Search API**: `BRAVE_SEARCH_API_KEY`.
- **Google Search Grounding**: Menggunakan `GEMINI_API_KEY` dengan tool `googleSearch` pada `gemini-3.5-flash-lite`.

## 5. Voice TTS & STT
- **Azure Speech TTS** (prioritas utama): `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION` (default `southeastasia`). Fallback otomatis ke Web Speech API browser jika belum dikonfigurasi.
- **STT (Speech-to-Text)**: Prioritas Cloudflare Workers AI `@cf/openai/whisper` → fallback Gemini audio transcription (`GEMINI_API_KEY`).
