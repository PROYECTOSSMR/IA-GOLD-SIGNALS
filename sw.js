// Service worker · IA Gold Signals
// Sube el número de VERSION cada vez que publiques una versión nueva de la app.
var VERSION = 'iags-v34';
var SHELL = ['./', './index.html', './app.js', './i18n.js', './i18n_dic.js', './lightweight-charts.mjs', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (/googleapis\.com|firebaseio\.com|firebaseapp\.com/.test(url.host)) return;      // datos en vivo: nunca en caché
  var misma = url.origin === self.location.origin;
  var lib = url.host === 'www.gstatic.com' && url.pathname.indexOf('/firebasejs/') === 0;
  if (!misma && !lib) return;
  if (misma && /\.ex5$/.test(url.pathname)) return;                                   // descarga del indicador: siempre la última
  if (req.mode === 'navigate' || (misma && /\.(html?|m?js)$/.test(url.pathname) && !/sw\.js$/.test(url.pathname))) {
    e.respondWith(fetch(req).then(function (r) { var cp = r.clone(); caches.open(VERSION).then(function (c) { c.put(req, cp); }); return r; })
      .catch(function () { return caches.match(req).then(function (m) { return m || caches.match('./index.html'); }); }));
    return;
  }
  e.respondWith(caches.match(req).then(function (m) {
    var red = fetch(req).then(function (r) { if (r && r.ok) { var cp = r.clone(); caches.open(VERSION).then(function (c) { c.put(req, cp); }); } return r; }).catch(function () { return m; });
    return m || red;
  }));
});
