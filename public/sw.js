// Skyward Academy offline cache.
// Built assets have content-hashed names, so they are served cache-first. Pages are network-first with a
// cached fallback, so a new deployment is picked up as soon as the device is online.
const CACHE = 'skyward-v2';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// The page sends the list of files it loaded before this worker took control.
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'CACHE_URLS' || !Array.isArray(event.data.urls)) return;
  const urls = event.data.urls.filter((u) => typeof u === 'string' && u.startsWith(self.location.origin));
  // Old builds of the same files (same name, different content hash) are removed, so the cache does not grow with
  // every deployment. Files the page has not loaded yet (for example the 3D hangar) are kept.
  const stem = (u) => { const m = new URL(u).pathname.match(/\/assets\/(.+)-[A-Za-z0-9_-]{6,}\.(js|css)$/); return m ? `${m[1]}.${m[2]}` : null; };
  const current = new Set(urls); const stems = new Set(urls.map(stem).filter(Boolean));
  event.waitUntil(caches.open(CACHE).then(async (c) => {
    await Promise.all(urls.map((u) => c.match(u).then((hit) => hit || fetch(u).then((res) => { if (res.ok) return c.put(u, res); }).catch(() => {}))));
    for (const req of await c.keys()) { const s = stem(req.url); if (s && stems.has(s) && !current.has(req.url)) await c.delete(req); }
  }));
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return; // never touch sign-in or sync requests
  const store = (res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; };
  if (url.pathname.includes('/assets/')) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then(store)));
    return;
  }
  event.respondWith(fetch(req).then(store).catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html'))));
});
