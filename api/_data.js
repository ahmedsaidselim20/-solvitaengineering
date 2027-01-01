// /data.json: the whole shop sheet in ONE answer, kept at Vercel's edge (2026-12-29). Before this every visitor asked Google eight times; when Google was slow or refused one of them,
// the shop came up with an old copy (17 sections, English section names, empty prices). Only complete answers are given out: a broken one is an error, and the edge goes on with the last good one.
const SHEET = process.env.SHEET_ID || '1X4tybgTtOdA-kGg8yx6ZNBifGWAkURikYz5AVCo8aAk', GID = 717566397, TABS = ['products', 'settings', 'categories', 'services', 'projects', 'texts', 'images', 'الشحن'];
let LAST = null, AT = 0, BUSY = null;
const base = 'https://docs.google.com/spreadsheets/d/' + SHEET, url = n => n === 'products' ? base + '/export?format=csv&gid=' + GID : base + '/gviz/tq?tqx=out:csv&headers=1&sheet=' + encodeURIComponent(n);
const rows = t => (t.match(/\n/g) || []).length;
const OK = { products: t => /الاسم بالعربي/.test(t.slice(0, 2000)) && rows(t) > 1500, categories: t => /الاسم بالعربي/.test(t.slice(0, 1500)) && rows(t) >= 20, settings: t => /إصدار الشيت/.test(t), services: t => /الخدمة بالعربي/.test(t.slice(0, 1500)) };
async function tab(n) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url(n), { headers: { 'user-agent': 'SolvitaShop/1.0' }, signal: AbortSignal.timeout(20000) }), t = r.ok ? await r.text() : '';
      if (t.length > 20 && !/<(html|!doctype)/i.test(t.slice(0, 300)) && (!OK[n] || OK[n](t))) return t; throw new Error(n + ' ' + r.status);
    } catch (e) { if (i >= 2) { if (OK[n]) throw e; return LAST ? LAST[n] : ''; } await new Promise(k => setTimeout(k, 400 * (i + 1))); }
  }
}
async function load() {
  if (LAST && Date.now() - AT < 110000) return LAST;
  BUSY = BUSY || Promise.all(TABS.map(tab)).then(l => { const o = {}; TABS.forEach((n, i) => { o[n] = l[i]; }); LAST = o; AT = Date.now(); return o; }).finally(() => { BUSY = null; });
  try { return await BUSY; } catch (e) { if (LAST && Date.now() - AT < 36e5) return LAST; throw e; }
}
module.exports = async (req, res) => {
  try {
    const o = await load(); res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate'); res.setHeader('CDN-Cache-Control', 'public, s-maxage=120, stale-while-revalidate=86400, stale-if-error=86400'); const t = JSON.stringify(o), tag = 'W/"' + require('crypto').createHash('sha1').update(t).digest('base64url').slice(0, 20) + '"'; res.setHeader('ETag', tag);
    if (String(req.headers['if-none-match'] || '') === tag) { res.statusCode = 304; return res.end(); } res.end(t);
  } catch (e) { console.error('data', e.message); res.statusCode = 502; res.setHeader('Cache-Control', 'no-store'); res.end('{}'); }
};
module.exports.TABS = TABS;
