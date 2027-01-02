// Offline support: keeps the shop shell and product images available without a connection.
const V = 'solvita-i715478';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k.indexOf('solvita-pricing') !== 0 && k.indexOf('solvita-english') !== 0).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/pricing') || u.pathname.startsWith('/english') || u.pathname.endsWith('/version.json') || u.pathname.startsWith('/api/visit') || u.pathname.startsWith('/api/invoice') || u.pathname.endsWith('.mp4') || u.pathname === '/p/manifest.js' || u.pathname === '/data.json' || /^\/(product|category|catalog|sitemap|[kth]\/|o\/)/.test(u.pathname)) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then(r => { if (r.ok && r.type === 'basic' && new URL(e.request.url).pathname === '/') { const cp = r.clone(); caches.open(V).then(c => c.put('index.html', cp)); } return r; }).catch(() => caches.match('index.html')));
    return;
  }
  e.respondWith(caches.match(e.request).then(hit => {
    const net = fetch(e.request).then(r => { if (r.ok) { const cp = r.clone(); caches.open(V).then(c => c.put(e.request, cp)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
