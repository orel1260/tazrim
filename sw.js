// The service worker keeps only the app's own code, so it opens without a network. Never data: the data lives in
// IndexedDB, and requests to api.github.com are not touched here at all.
// deploy-site.mjs writes the real version below in the copy it uploads. A new version is installed in the background
// and takes over on the next open.
const VERSION = '2026.12.08-8514f2';
const CACHE = `tazrim-${VERSION}`;
const FILES = ['./', 'index.html', 'shell.mjs', 'shell.css', 'app.css', 'render.js', 'contract/validate.mjs', 'manifest.webmanifest', 'demo-data.json', 'brand/brand.json', 'brand/icon-180.png', 'brand/icon-192.png', 'brand/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('tazrim-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // only this site's own files; everything else (api.github.com) goes straight to the network
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const key = e.request.mode === 'navigate' ? 'index.html' : e.request;
    const hit = await c.match(key, { ignoreSearch: true });
    return hit ?? fetch(e.request);
  }));
});
