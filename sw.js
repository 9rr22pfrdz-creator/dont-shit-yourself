// Cache con versione. I file con ?v= si servono dalla cache, il resto prima dalla rete,
// così una nuova versione (?v= nuovo) arriva sempre anche su Safari di iPhone.
const VERSION = new URL(self.location).searchParams.get('v') || 'dev';
const CACHE = 'dont-shit-yourself-' + VERSION;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const versioned = new URL(req.url).searchParams.has('v');
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (versioned) { const hit = await cache.match(req); if (hit) return hit; }
    try {
      const res = await fetch(req, { cache: 'no-cache' });
      if (res.ok && res.status === 200) cache.put(req, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(req);
      if (hit) return hit;
      throw err;
    }
  })());
});
