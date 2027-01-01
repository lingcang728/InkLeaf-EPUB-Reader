// InkLeaf Offline Shell Service Worker (Network-First with Cache Fallback)
const CACHE_NAME = 'inkleaf-shell-v6';
const SHELL_ASSETS = [
  './',
  './index.html',
  './app.css',
  './app.js',
  './lib/i18n.js',
  './lib/zip.js',
  './lib/epub.js',
  './lib/db.js',
  './lib/annotations.js',
  './lib/reader.js',
  './lib/shelf.js',
  './lib/importer.js',
  './icon.svg',
  './manifest.webmanifest',
  './privacy.html',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then((cached) => cached || caches.match('./index.html')),
      ),
  );
});
