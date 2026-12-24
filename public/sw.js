// Rend le jeu jouable sans connexion. La version change à chaque nouvelle fabrication du jeu.
const VERSION = 'turbo-lagon-a498ed304f';
const FICHIERS = ['./', 'three.min.js', 'manifest.webmanifest', 'icones/192.png', 'icones/512.png', 'icones/apple-180.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(noms => Promise.all(noms.filter(n => n.startsWith('turbo-lagon-') && n !== VERSION).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // les comptes, le classement et les salles ont toujours besoin du serveur
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  // la page : la plus récente si le réseau répond vite, sinon celle gardée sur le téléphone
  if (e.request.mode === 'navigate') {
    e.respondWith((async () => {
      const cache = await caches.open(VERSION);
      try {
        const r = await fetch(e.request, { signal: AbortSignal.timeout(3500) });
        if (r.ok) return r;
      } catch (x) { /* hors ligne ou trop lent */ }
      return (await cache.match('./')) || Response.error();
    })());
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
