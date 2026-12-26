/* Ludo service worker — cache-first, full offline support. */
const CACHE = 'ludo-v3';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
  './js/board.js',
  './js/storage.js',
  './js/game.js',
  './js/ai.js',
  './js/ui.js',
  './js/app.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-512-maskable.png',
  './icons/icon-180.png',
'./img/wood-board.png',
  './img/wood-frame.png',
  './splash/splash-1125x2436.png',
  './splash/splash-1170x2532.png',
  './splash/splash-1179x2556.png',
  './splash/splash-1206x2622.png',
  './splash/splash-1242x2208.png',
  './splash/splash-1242x2688.png',
  './splash/splash-1284x2778.png',
  './splash/splash-1290x2796.png',
  './splash/splash-1320x2868.png',
  './splash/splash-1334x750.png',
  './splash/splash-1488x2266.png',
  './splash/splash-1536x2048.png',
  './splash/splash-1620x2160.png',
  './splash/splash-1640x2360.png',
  './splash/splash-1668x2388.png',
  './splash/splash-1792x828.png',
  './splash/splash-2048x1536.png',
  './splash/splash-2048x2732.png',
  './splash/splash-2160x1620.png',
  './splash/splash-2208x1242.png',
  './splash/splash-2266x1488.png',
  './splash/splash-2360x1640.png',
  './splash/splash-2388x1668.png',
  './splash/splash-2436x1125.png',
  './splash/splash-2532x1170.png',
  './splash/splash-2556x1179.png',
  './splash/splash-2622x1206.png',
  './splash/splash-2688x1242.png',
  './splash/splash-2732x2048.png',
  './splash/splash-2778x1284.png',
  './splash/splash-2796x1290.png',
  './splash/splash-2868x1320.png',
  './splash/splash-750x1334.png',
  './splash/splash-828x1792.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match('./index.html')))
  );
});
