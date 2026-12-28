// Honey: offline service worker. Precaches the page, the jar, the Home pictures, icons and the words of every recording.
// Recordings (audio) are never intercepted: iOS asks for them in byte ranges, which a cache cannot answer.
// On activate only caches named 'honey-' are deleted: every joe-ray-sites app shares this ONE origin.
// Bump CACHE on every change to any published file (root sw.js and publish/sw.js stay identical).
const CACHE = 'honey-v3';
const PRECACHE = [
  "./",
  "index.html",
  "manifest.json",
  "assets/transcripts.json",
  "assets/jar/jar.js",
  "assets/scenes/morning.webp",
  "assets/scenes/waters.webp",
  "assets/scenes/heavens.webp",
  "assets/scenes/tree.webp",
  "assets/scenes/light.webp",
  "assets/icon-192.png",
  "assets/icon-512.png",
  "assets/apple-touch-icon.png"
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE).then((cache) =>
      // per-URL add: a missing file skips, it does not fail the install
      Promise.all(PRECACHE.map((url) =>
        cache.add(new Request(url, { cache: 'reload' })).catch((err) => console.warn('[sw] precache skip', url, err))
      ))
    )
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k.startsWith('honey-') && k !== CACHE).map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;            // fonts: never intercepted
  if (/\.(mp3|m4a|mp4|webm|ogg|wav)$/i.test(url.pathname)) return;

  e.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      }).catch(() => {
        if (req.mode === 'navigate') {
          return caches.match('index.html').then((page) => page || caches.match('./'));
        }
        return cached || Response.error();
      });
    })
  );
});
