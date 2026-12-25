/* App shell cache for the installed web app. Bump VERSION whenever content or code changes. */
var VERSION = 'opd-2026-12-25-1';
var FILES = ['./', 'index.html', 'vendor/firebase/firebase-app-compat.js', 'vendor/firebase/firebase-auth-compat.js', 'vendor/firebase/firebase-firestore-compat.js', 'secure/auth.js', 'secure/auth.css', 'secure/config.js', 'app.js', 'calc.js', 'vendor/marked.umd.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png',
  ];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(FILES); })); self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); })); }));
  self.clients.claim();
});
// Network first. If the network does not answer within 4 seconds, the saved app shell opens so it can say what is wrong.
// Only the shell is saved here; the sign-in build never opens chapters without a connection (secure/auth.js).
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  var saved = function () { return caches.match(e.request, { ignoreSearch: true }); };
  var net = fetch(e.request).then(function (r) {
    if (r.ok) { var copy = r.clone(); caches.open(VERSION).then(function (c) { c.put(e.request, copy); }); }
    return r;
  });
  var slow = new Promise(function (ok) { setTimeout(ok, 4000); }).then(saved).then(function (r) { return r || net; });
  e.respondWith(Promise.race([net, slow]).catch(function () { return saved().then(function (r) { return r || Response.error(); }); }));
});
