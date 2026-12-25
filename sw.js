// IA GOLD SENTINEL · trabajador de la app instalable
// Siempre intenta la versión más nueva de la red (así la app se actualiza sola al subir cambios a GitHub)
// y guarda una copia para abrir más rápido. Nunca guarda los datos del relevo, de Firebase ni de otros sitios.
const VERSION = 'sentinel-v1';
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;   // relevo, Firebase, TradingView: directo a la red
  e.respondWith(
    fetch(req).then(r => {
      if (r.ok) { const copia = r.clone(); caches.open(VERSION).then(c => c.put(req, copia)); }
      return r;
    }).catch(() => caches.match(req).then(r => r || (req.mode === 'navigate' ? caches.match('./') : Response.error())))
  );
});
