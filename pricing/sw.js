// Offline support for the pricing app: the app itself, its fonts and PDF libraries work without a connection.
// Prices, settings and quotes live in the owner's Firestore (pricing/), with Firestore's own offline copy.
const V = 'solvita-pricing-4';
const CORE = ['/pricing/', '/pricing/manifest.webmanifest', '/pricing/icon-192.png', '/pricing/apple-touch-icon.png'];
const LIBS = /^https:\/\/(cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|www\.gstatic\.com\/firebasejs)\//;
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.indexOf('solvita-pricing') === 0 && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET') return;
  if (r.mode === 'navigate' && u.origin === location.origin && u.pathname.startsWith('/pricing')) {
    e.respondWith(fetch(r).then(res => { const cp = res.clone(); caches.open(V).then(c => c.put('/pricing/', cp)); return res; }).catch(() => caches.match('/pricing/')));
    return;
  }
  const mine = u.origin === location.origin && (u.pathname.startsWith('/pricing/') || u.pathname.startsWith('/api/img'));
  if (!mine && !LIBS.test(r.url)) return;
  e.respondWith(caches.match(r).then(hit => {
    const net = fetch(r).then(res => { if (res.ok || res.type === 'opaque') { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; }).catch(() => hit);
    return hit || net;
  }));
});
