// OSA / LUX ONO product photos from the maker's own shop (osatim.com), matched to our catalogue codes.
//   /api/osa?img=<our code>  -> the maker's photo for that product (cached at the edge); falls back to our catalogue crop
//   /api/osa?sheet=1          -> a review page: our crop next to the maker's photo
const ROWS = require('./_osa-rows.json');
let MAP = null, AT = 0;
const norm = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const words = s => String(s || '').replace(/[–\-|+]/g, ' ').split(/\s+/).filter(w => w.length > 1 && !/^(أوسا|لوكس|أونو|كود|اوسا)$/.test(w));
function pick(img) {
  // a ~600px size from WordPress' srcset when there is one
  const set = String(img.srcset || '').split(',').map(x => x.trim().split(' ')).filter(x => x[0]);
  const w = set.map(x => [x[0], parseInt(x[1]) || 0]).filter(x => x[1] >= 500).sort((a, b) => a[1] - b[1])[0];
  return (w && w[0]) || img.src;
}
async function build() {
  if (MAP && Date.now() - AT < 6 * 3600e3) return MAP;
  const all = [];
  for (let p = 1; p <= 12; p++) {
    const r = await fetch('https://osatim.com/wp-json/wc/store/v1/products?per_page=100&page=' + p, { headers: { 'user-agent': 'Mozilla/5.0' } });
    if (!r.ok) break; const a = await r.json(); if (!a.length) break;
    a.forEach(x => { if ((x.images || []).length) all.push({ name: String(x.name || '').replace(/&#8211;/g, '–'), sku: norm(x.sku), codes: (String(x.name).match(/[A-Za-z]{1,3}-?\d{3,5}[A-Za-z0-9-]*/g) || []).map(norm), img: pick(x.images[0]) }); });
  }
  const map = {};
  ROWS.forEach(r => {
    const sup = ((/كود المورد:\s*([^|]+)/.exec(r[13] || '') || [])[1] || '').trim();
    const ours = r[0].startsWith('lux-') ? ['L' + norm(sup).replace(/^L/, '')] : [norm(sup), norm(sup).replace(/[A-Z]+$/, '')];
    const want = words(r[2]);
    let best = null, bs = -1;
    all.forEach(x => {
      const exact = x.sku && ours.indexOf(x.sku) === 0 || x.codes.indexOf(ours[0]) >= 0, loose = !exact && ours[1] && (x.sku === ours[1] || x.codes.indexOf(ours[1]) >= 0);
      if (!exact && !loose) return;
      const sc = (exact ? 100 : 50) + want.filter(w => x.name.indexOf(w) >= 0).length;
      if (sc > bs) { bs = sc; best = x; }
    });
    if (best) map[r[0]] = { img: best.img, name: best.name, sc: bs };
  });
  MAP = map; AT = Date.now(); return map;
}
module.exports = async (req, res) => {
  const q = req.query || {};
  let map = {};
  try { map = await build(); } catch (e) {}
  if (q.img) {
    const code = String(q.img).replace(/\.jpg$/, ''), m = map[code];
    if (m) {
      try {
        const r = await fetch(m.img, { headers: { 'user-agent': 'Mozilla/5.0' } });
        if (r.ok && /^image\//.test(r.headers.get('content-type') || '')) {
          res.setHeader('Content-Type', r.headers.get('content-type'));
          res.setHeader('Cache-Control', 'public, max-age=604800, s-maxage=2592000, stale-while-revalidate=31536000');
          return res.end(Buffer.from(await r.arrayBuffer()));
        }
      } catch (e) {}
    }
    res.statusCode = 302; res.setHeader('Cache-Control', 'public, max-age=3600'); res.setHeader('Location', '/img/cat/_crop/' + encodeURIComponent(code) + '.jpg'); return res.end();
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const miss = ROWS.filter(r => !map[r[0]]).map(r => r[0]);
  res.end('<meta charset=utf-8><body style="font:12px sans-serif;background:#fff;direction:rtl"><h3>matched ' + Object.keys(map).length + ' / ' + ROWS.length + '</h3><p>missing: ' + miss.join(' ') + '</p><div style="display:grid;grid-template-columns:repeat(6,1fr);gap:8px">' +
    ROWS.filter(r => map[r[0]]).map(r => '<div style="border:1px solid #ccc;padding:4px"><b>' + r[0] + '</b><br>' + esc(r[2]) + '<br><i>' + esc(map[r[0]].name) + ' (' + map[r[0]].sc + ')</i><div style="display:flex;gap:2px"><img src="/img/cat/' + r[0] + '.jpg" style="width:50%"><img src="' + esc(map[r[0]].img) + '" style="width:50%"></div></div>').join('') + '</div>');
};
