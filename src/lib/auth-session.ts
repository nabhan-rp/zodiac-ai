export const OIDC_SESSION_COOKIE = 'zodiak_oidc_sid';
export const OIDC_STATE_COOKIE = 'zodiak_oidc_state';
export const HASH_SESSION_HEADER = 'x-session-code';

const SAFE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function randomBytesWeb(length: number): Uint8Array {
  const buf = new Uint8Array(length);
  crypto.getRandomValues(buf);
  return buf;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sha256HexWeb(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const hashBuf = await crypto.subtle.digest('SHA-256', encoded);
  return bytesToHex(new Uint8Array(hashBuf));
}

export async function createPkcePair(): Promise<{ verifier: string; challenge: string }> {
  const verifier = bytesToBase64Url(randomBytesWeb(32));
  const encoded = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  const challenge = bytesToBase64Url(new Uint8Array(digest));
  return { verifier, challenge };
}

export function generateVikingSessionCode(): string {
  const bytes = randomBytesWeb(16);
  const groups: string[] = [];
  for (let g = 0; g < 4; g++) {
    let chunk = '';
    for (let i = 0; i < 4; i++) {
      chunk += SAFE_ALPHABET[bytes[g * 4 + i] % SAFE_ALPHABET.length];
    }
    groups.push(chunk);
  }
  return `ZK-${groups.join('-')}`;
}

export function normalizeSessionCode(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().toUpperCase();
  if (/^ZK-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

export function parseCookieHeader(header: string | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function buildOAuthCookie(
  name: string,
  value: string,
  options: { path?: string; maxAgeSeconds?: number },
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${options.path ?? '/'}`,
    'HttpOnly',
    'Secure',
    'SameSite=None',
  ];
  if (typeof options.maxAgeSeconds === 'number') {
    parts.push(`Max-Age=${Math.max(0, Math.floor(options.maxAgeSeconds))}`);
  }
  return parts.join('; ');
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function isAllowedMutationOrigin(
  originHeader: string | null | undefined,
  appUrl: string,
  extraAllowedOrigins: string[] = [],
): boolean {
  if (!originHeader) return false;
  try {
    const reqOrigin = new URL(originHeader).origin;
    const allowed = new Set<string>([new URL(appUrl).origin]);
    for (const extra of extraAllowedOrigins) {
      try {
        allowed.add(new URL(extra).origin);
      } catch {
        // Skip invalid origin
      }
    }
    return allowed.has(reqOrigin);
  } catch {
    return false;
  }
}

export function renderOAuthPopupCallbackHtml(success: boolean, reason?: string): string {
  const safePayload = JSON.stringify({
    type: success ? 'OAUTH_AUTH_SUCCESS' : 'OAUTH_AUTH_ERROR',
    reason: reason ?? '',
  }).replace(/</g, '\\u003c');
  const title = success ? 'Berhasil Masuk — Cakrawala Zodiak' : 'Autentikasi Gagal — Cakrawala Zodiak';
  const msg = success
    ? 'Autentikasi berhasil. Jendela ini akan tertutup otomatis.'
    : 'Autentikasi tidak dapat diselesaikan. Silakan tutup jendela ini dan coba lagi.';

  return `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title}</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; }
      .box { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 24px; max-width: 380px; text-align: center; }
      p { font-size: 14px; color: #475569; line-height: 1.5; margin: 8px 0 0; }
    </style>
  </head>
  <body>
    <div class="box">
      <strong>${success ? 'Akun Terhubung' : 'Autentikasi Gagal'}</strong>
      <p>${msg}</p>
    </div>
    <script>
      (function() {
        var payload = ${safePayload};
        if (window.opener && !window.opener.closed) {
          try { window.opener.postMessage(payload, window.location.origin); } catch (e) {}
        }
        setTimeout(function() { window.close(); }, ${success ? 400 : 1800});
      })();
    </script>
  </body>
</html>`;
}
