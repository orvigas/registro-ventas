const CACHE_NAME = 'birria-muneco-v27';
const ASSETS = [
  './',
  './index.html',
  './css/style.css',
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
  './favicon.ico',
  './assets/icons/site.webmanifest',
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
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const clone = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(e.request, clone));
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || new Response('', { status: 404 })))
  );
});
