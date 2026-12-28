const fs = require('fs'); const UA = 'Mozilla/5.0 (compatible; SolvitaShopPhotos/1.0; +https://www.solvitaengineering.com)';
const nap = ms => new Promise(r => setTimeout(r, ms));
async function get(u) { const r = await fetch(u, { headers: { 'user-agent': UA, 'accept-language': 'en' }, redirect: 'follow', signal: AbortSignal.timeout(40000) }); return { s: r.status, u: r.url, t: await r.text() }; }
(async () => {
  for (const u of ['https://www.hikvision.com/robots.txt', 'https://www.hikvision.com/mena-en/products/IP-Products/Network-Cameras/value-series/ds-2cd1043g2-liuf-sl/', 'https://www.hikvision.com/en/products/IP-Products/Network-Cameras/value-series/', 'https://www.hikvision.com/en/products/Turbo-HD-Products/Turbo-HD-Cameras/', 'https://www.dahuasecurity.com/products/hdcvi-products/hdcvi-cameras/lite-series/1080p/two-way-talk/hac-hfw1200tlm-il-t', 'https://www.dahuasecurity.com/products/network-products/pt-cameras/ip-pt-1-series/single-lens/sd2a500nb-gny-a-pv'])
    try { const r = await get(u); console.log('##', u, r.s, r.u, r.t.length); fs.writeFileSync('hv/pg-' + u.replace(/[^a-z0-9]+/gi, '_').slice(-60) + '.html', r.t.slice(0, 900000)); await nap(1500); } catch (e) { console.log('##', u, e.message); }
})();
