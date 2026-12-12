// Offline support for the English app: the page and its pictures work without a connection.
const V = 'solvita-english-1797115078';
const CORE = ['/english/', '/english/manifest.webmanifest', '/english/icon-192.png', '/english/apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.indexOf('solvita-english') === 0 && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname === '/english/v.txt') return;
  if (r.mode === 'navigate' && u.pathname.startsWith('/english')) {
    e.respondWith(fetch(new Request(u.href, { cache: 'no-store', credentials: 'same-origin' })).then(res => { const cp = res.clone(); caches.open(V).then(c => c.put('/english/', cp)); return res; }).catch(() => caches.match('/english/')));
    return;
  }
  if (!(u.pathname.startsWith('/english/') || /^\/[a-z0-9-]+\.webp$/.test(u.pathname))) return;
  e.respondWith(caches.match(r).then(hit => {
    const net = fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; }).catch(() => hit);
    return hit || net;
  }));
});
