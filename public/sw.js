/* Cakrawala Zodiak — Lightweight Offline Service Worker */
const CACHE_VERSION = 'cakrawala-zodiak-v2-1';
const SHELL_CACHE = `${CACHE_VERSION}-shell`;
const DATA_CACHE = `${CACHE_VERSION}-data`;

const SCOPE_PATH = new URL(self.registration.scope).pathname.replace(/\/$/, '');
const withScope = (p) => `${SCOPE_PATH}${p.startsWith('/') ? p : `/${p}`}`;

const PRECACHE_URLS = [
  withScope('/'),
  withScope('/manifest.webmanifest'),
  withScope('/icon.svg'),
  withScope('/favicon.ico'),
  withScope('/pwa-192x192.png'),
  withScope('/pwa-512x512.png'),
  withScope('/apple-touch-icon.png'),
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('cakrawala-zodiak-') && !k.startsWith(CACHE_VERSION))
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isDynamicApiPath(pathname) {
  return (
    pathname.includes('/api/chat') ||
    pathname.includes('/api/auth') ||
    pathname.includes('/api/sync') ||
    pathname.includes('/api/session-code') ||
    pathname.includes('/api/instructions') ||
    pathname.includes('/api/personas') ||
    pathname.includes('/api/collab') ||
    pathname.includes('/api/voice') ||
    pathname.includes('/api/analyze-document') ||
    pathname.includes('/auth/callback')
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Never cache live AI, auth, sync, voice, or collab endpoints
  if (isDynamicApiPath(url.pathname)) {
    return;
  }

  // Encyclopedia & zodiac catalog API: Stale-While-Revalidate for offline access
  if (url.origin === self.location.origin && url.pathname.endsWith('/api/catalog')) {
    event.respondWith(
      caches.open(DATA_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((res) => {
            if (res && res.ok) cache.put(request, res.clone());
            return res;
          })
          .catch(() => cached);
        return cached || networkPromise;
      }),
    );
    return;
  }

  // App shell HTML navigations: Network-First with offline shell fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy));
          }
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(SHELL_CACHE);
          return (
            (await cache.match(request)) ||
            (await cache.match(withScope('/'))) ||
            new Response('Offline — buka kembali setelah terhubung ke internet.', {
              status: 503,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            })
          );
        }),
    );
    return;
  }

  // Static assets (JS, CSS, fonts, icons): Stale-While-Revalidate
  const isStaticAsset =
    url.origin === self.location.origin &&
    /\.(?:js|mjs|css|png|jpg|jpeg|webp|svg|ico|woff2?|webmanifest)$/i.test(url.pathname);
  const isGoogleFont =
    url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com';

  if (isStaticAsset || isGoogleFont) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((res) => {
            if (res && (res.ok || res.type === 'opaque')) {
              cache.put(request, res.clone());
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkPromise;
      }),
    );
  }
});
