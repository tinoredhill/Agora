/* Agora Service Worker – Cache agora-v1c, alles vorab, offline lauffaehig */
const CACHE = 'agora-v1c';
const DATEIEN = [
  './', 'index.html', 'style.css', 'grafik.js', 'lernen.js', 'store.js', 'app.js', 'manifest.webmanifest',
  'data/index.json', 'data/griechisch.json', 'data/flieger.json', 'data/einmaleins.json', 'data/funk.json', 'sprechtest.html',
  'fonts/cinzel.woff2', 'fonts/inter.woff2', 'fonts/noto-sans.woff2', 'fonts/noto-serif.woff2',
  'assets/meander.svg', 'assets/marble.svg', 'assets/helmet.svg',
  'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/favicon-32.png'
];
self.addEventListener('install', ev => {
  ev.waitUntil(caches.open(CACHE).then(c => c.addAll(DATEIEN)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', ev => {
  ev.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('agora-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', ev => {
  const req = ev.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  ev.respondWith(
    caches.match(req, { ignoreSearch: true }).then(treffer => {
      const netz = fetch(req).then(antw => {
        if (antw && antw.ok && antw.type === 'basic') { const kopie = antw.clone(); caches.open(CACHE).then(c => c.put(req, kopie)); }
        return antw;
      });
      if (treffer) { netz.catch(() => {}); return treffer; }
      return netz.catch(() => req.mode === 'navigate' ? caches.match('index.html') : Response.error());
    })
  );
});
