const CACHE_NAME = 'birria-muneco-v36';
const ASSETS = [
  './',
  './index.html',
  './css/style.css?v=36',
  './js/main.js',
  './js/supabase.js',
  './js/kpis.js',
  './js/ventas.js',
  './js/crud.js',
  './js/caja.js',
  './js/comandas.js',
  './js/pos.js',
  './js/auth-pin.js',
  './js/ticket.js',
  './js/config.js',
  './js/logger.js',
  './js/logs.js',
  './js/users-admin.js',
  './js/components/ticket-modal.js',
  './js/components/crud-panel.js',
  './favicon.ico',
  './assets/icons/site.webmanifest',
  './assets/icons/logo-birria.webp',
  './assets/icons/logo-lineart.svg',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/favicon-32x32.png',
  './assets/icons/favicon-16x16.png',
  './assets/icons/android-chrome-192x192.png',
  './assets/icons/android-chrome-512x512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || e.request.url.includes('supabase.co')) return;
  const req = e.request.url.startsWith(self.location.origin)
    ? new Request(e.request, { cache: 'no-cache' })
    : e.request;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(e.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || new Response('', { status: 404 })))
  );
});
