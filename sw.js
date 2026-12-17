// Offline copy of the page itself. Online always gets the newest version. GitHub API calls are never touched.
const CACHE = 'fidget-shell';
const SHELL = ['./', 'index.html', 'ui_en.js', 'sync.js', 'boot.js', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request, {cache: 'no-cache'}).then(r => { if (r.ok){ const c = r.clone(); e.waitUntil(caches.open(CACHE).then(x => x.put(u.pathname, c))); } return r; })
    .catch(async () => (await caches.match(u.pathname)) || (await caches.match(e.request, {ignoreSearch: true})) || Response.error()));
});
