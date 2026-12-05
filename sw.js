/* Agora Service Worker – Cache agora-v1e, alles vorab, offline lauffaehig */
const CACHE = 'agora-v1e';
const DATEIEN = [
  './', 'index.html', 'style.css', 'grafik.js', 'lernen.js', 'store.js', 'app.js', 'manifest.webmanifest',
  'data/index.json', 'data/griechisch.json', 'data/flieger.json', 'data/einmaleins.json', 'data/funk.json', 'data/kyrillisch.json', 'sprechtest.html',
  'fonts/cinzel.woff2', 'fonts/inter.woff2', 'fonts/noto-sans.woff2', 'fonts/noto-serif.woff2', 'fonts/noto-serif-kyrillisch.woff2',
  'assets/meander.svg', 'assets/marble.svg', 'assets/helmet.svg',
  'assets/ton/ky/01.m4a', 'assets/ton/ky/02.m4a', 'assets/ton/ky/03.m4a', 'assets/ton/ky/04.m4a', 'assets/ton/ky/05.m4a', 'assets/ton/ky/06.m4a', 'assets/ton/ky/07.m4a', 'assets/ton/ky/08.m4a', 'assets/ton/ky/09.m4a', 'assets/ton/ky/10.m4a', 'assets/ton/ky/11.m4a', 'assets/ton/ky/12.m4a', 'assets/ton/ky/13.m4a', 'assets/ton/ky/14.m4a', 'assets/ton/ky/15.m4a', 'assets/ton/ky/16.m4a', 'assets/ton/ky/17.m4a', 'assets/ton/ky/18.m4a', 'assets/ton/ky/19.m4a', 'assets/ton/ky/20.m4a', 'assets/ton/ky/21.m4a', 'assets/ton/ky/22.m4a', 'assets/ton/ky/23.m4a', 'assets/ton/ky/24.m4a', 'assets/ton/ky/25.m4a', 'assets/ton/ky/26.m4a', 'assets/ton/ky/27.m4a', 'assets/ton/ky/28.m4a', 'assets/ton/ky/29.m4a', 'assets/ton/ky/30.m4a', 'assets/ton/ky/31.m4a', 'assets/ton/ky/32.m4a', 'assets/ton/ky/33.m4a',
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
        if (antw && antw.status === 200 && antw.type === 'basic') { const kopie = antw.clone(); caches.open(CACHE).then(c => c.put(req, kopie)); }
        return antw;
      });
      if (treffer) { netz.catch(() => {}); return treffer; }
      return netz.catch(() => req.mode === 'navigate' ? caches.match('index.html') : Response.error());
    })
  );
});
