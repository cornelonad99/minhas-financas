const CACHE = 'minhas-financas-v3-auto-update';

const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys.filter(k =>
          k.startsWith('minhas-financas-') && k !== CACHE
        ).map(k => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (
    e.request.method !== 'GET' ||
    new URL(e.request.url).origin !== location.origin
  ) return;

  e.respondWith(
    fetch(e.request, { cache: 'no-store' })
      .then(async r => {
        if (r.ok) {
          const cache = await caches.open(CACHE);
          await cache.put(e.request, r.clone());
        }
        return r;
      })
      .catch(() => caches.match(e.request))
  );
});
