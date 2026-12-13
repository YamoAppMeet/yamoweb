/* Service worker : permet d'installer Yamo comme une app.
   Réseau d'abord : on sert toujours la dernière version du site,
   le cache ne sert qu'en cas de coupure réseau. */
const CACHE = 'yamo-v6';
const FILES = [
  './', './index.html', './app.html', './auth.html', './admin.html', './cgu.html', './confidentialite.html', './paiement-retour.html',
  './css/style.css', './css/web.css', './css/admin-web.css', './css/tablet.css',
  './js/config.js', './js/vendor/supabase.js', './js/icons.js', './js/core.js', './js/countries.js',
  './js/app.js', './js/auth.js', './js/admin.js', './js/home.js',
  './manifest.webmanifest',
  './assets/logo.svg', './assets/logo-192.png', './assets/logo-512.png', './assets/favicon.svg', './assets/apple-touch-icon.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(
    FILES.map((f) => c.add(f).catch(() => null))
  )).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  if (!e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res && res.status === 200) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match(e.request).then((hit) => hit || caches.match('./index.html')))
  );
});
