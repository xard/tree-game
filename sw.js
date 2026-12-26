// Офлайн-кеш. При изменении файлов игры поднимайте VERSION.
const VERSION = 'tree-v35';
const FILES = [
  './',
  'index.html',
  'style.css',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'src/i18n.js',
  'src/engine/engine.js',
  'src/engine/board.js',
  'src/engine/cards.js',
  'src/engine/rng.js',
  'src/engine/rules.js',
  'src/ui/app.js',
  'src/ui/log.js',
  'src/ui/anim.js',
  'src/ui/render.js',
  'src/ui/sprites.js',
  'src/ui/art.js',
  'src/ui/art-birds.js',
  'src/ui/art-beasts.js',
  'src/ui/art-icons.js',
  'src/ui/art-boss.js',
  'src/ui/anim-boss.js',
  'src/ui/ambience.js',
  'fonts/Rubik.ttf',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Сначала сеть (чтобы обновления доходили сразу), без сети — кеш.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});
