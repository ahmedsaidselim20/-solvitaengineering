// Makes every product photo ONCE, ahead of time: the white-plate version of each photo link in the shop sheet is saved
// as p/<hash>.webp, and p/manifest.js tells the page which links have a ready file (ok) and which have no clean photo (no).
// The page then serves ready files straight from the CDN (no server work per visit) and only asks /api/pcut for a link
// that is not baked yet (a brand-new product), which the next run picks up.
// Runs on GitHub Actions (.github/workflows/bake.yml) every night; it only works on links it has not seen before.
//   node tools/bake.js                 # full run (needs internet)
//   node tools/bake.js --rows f.json --dry   # read the products rows from a JSON file and only list what would be made
const fs = require('fs'), path = require('path'), vm = require('vm');
const { make, OK } = require('../api/_pcutcore.js');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'p');
const SHEET = '1X4tybgTtOdA-kGg8yx6ZNBifGWAkURikYz5AVCo8aAk', GID = { products: 717566397, categories: 857875322 };
const BAKE_V = 1; // bump to make every photo again (when _pcutcore.js changes how photos are made)
const arg = n => { const i = process.argv.indexOf('--' + n); return i < 0 ? null : (process.argv[i + 1] && !/^--/.test(process.argv[i + 1]) ? process.argv[i + 1] : true); };

function csv(t) { const rows = []; let r = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ',') { r.push(f); f = ''; } else if (c === '\n') { r.push(f); rows.push(r); r = []; f = ''; } else if (c !== '\r') f += c; }
  if (f || r.length) { r.push(f); rows.push(r); } return rows; }
async function sheet(name) { const r = await fetch('https://docs.google.com/spreadsheets/d/' + SHEET + '/export?format=csv&gid=' + GID[name], { signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error(name + ' ' + r.status); return csv(await r.text()); }

// the page's own functions decide which links go through the white plate, so the list here can never drift from the page
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const grab = re => { const m = re.exec(html); if (!m) throw new Error('missing in index.html: ' + re); return m[0]; };
const code = [/^var PCUT_V = \d+;/m, /^function cyrb\(.*$/m, /^var PM_OK = .*$/m, /^function pcutApi\(.*$/m, /^function img\([\s\S]*?(?=^function )/m, /^function thumb\(.*$/m, /^function libImg\(.*$/m, /^function pcut\(.*$/m].map(grab).join('\n');
const ctx = { BUILD: '', IMGMAP: {}, CAT: { lib: {} }, window: {}, String, encodeURIComponent, Math, RegExp }; vm.createContext(ctx); vm.runInContext(code, ctx);
const api = o => { const m = /^\/api\/pcut\?v=\d+&u=(.+)$/.exec(o); return m ? decodeURIComponent(m[1]) : null; };
function links(src) { const out = new Set(), s = ctx.img(ctx.libImg(src));
  for (const o of [ctx.pcut(ctx.thumb(s)), ctx.pcut(s)]) { const u = api(o); if (u && OK.test(u)) out.add(u); }
  /* Hegazy store photos (still served raw by the page until baked): make their white-plate files ahead of time */
  const hz = /^https:\/\/cdn\.shopify\.com\/s\/files\/1\/0893\/6960\/8513\//.exec(s) ? s : null; if (hz && OK.test(hz)) out.add(hz);
  return out; }

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  let man = { v: BAKE_V, ok: {}, no: {} };
  try { const m = JSON.parse(fs.readFileSync(path.join(OUT, 'manifest.json'), 'utf8')); if (m.v === BAKE_V) man = m; else for (const h of Object.keys(m.hand || {})) { man.ok[h] = m.ok[h]; (man.hand = man.hand || {})[h] = 1; if (m.rev && m.rev[h]) (man.rev = man.rev || {})[h] = m.rev[h]; } /* hand-finished photos are never remade */ } catch (e) {}
  let prod, cats = [];
  if (arg('rows')) prod = JSON.parse(fs.readFileSync(arg('rows'), 'utf8')); else { prod = await sheet('products'); cats = await sheet('categories'); }
  const want = new Set();
  const col = (rows, name) => rows[0].findIndex(h => String(h).trim() === name);
  const ki = col(prod, 'الصورة'), vi = col(prod, 'يظهر');
  for (const r of prod.slice(1)) { if (vi >= 0 && /^(لا|no)$/i.test(String(r[vi] || '').trim())) continue; const v = String(r[ki] || '').trim(); if (v) links(v).forEach(u => want.add(u)); }
  for (const r of cats.slice(1)) { const v = String(r[4] || '').trim(); if (v) links(v).forEach(u => want.add(u)); }
  /* links to make before their rows go into the sheet, so the photos can be looked at first */
  try { JSON.parse(fs.readFileSync(path.join(__dirname, 'extra-links.json'), 'utf8')).forEach(u => { if (OK.test(u)) want.add(u); }); } catch (e) {}
  const todo = [...want].filter(u => { const h = ctx.cyrb(u); return !man.ok[h] && !man.no[h]; });
  console.log('links', want.size, 'to make', todo.length); if (arg('list')) todo.forEach(u => console.log(u));
  if (arg('dry')) return;
  const save = () => { fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(man)); fs.writeFileSync(path.join(OUT, 'manifest.js'), 'window.PMAN=' + JSON.stringify({ ok: Object.keys(man.ok).join(','), no: Object.keys(man.no).join(','), rev: Object.keys(man.rev || {}).join(',') }) + ';'); };
  let done = 0, ok = 0, no = 0, retry = 0;
  const work = async () => { for (let u; (u = todo.shift()); ) {
    const h = ctx.cyrb(u); let r = await make(u);
    if (r.code === 502) r = await make(u);                       // one more try for a hiccup
    if (r.buf) { fs.writeFileSync(path.join(OUT, h + '.webp'), r.buf); man.ok[h] = u; ok++; }
    else if (r.code === 502) retry++;                            // site down or blocked us: leave it for the next run
    else { man.no[h] = u; no++; console.log('no', r.code, r.why, u); }
    if (++done % 50 === 0) { console.log(done, 'ok', ok, 'no', no, 'retry', retry); save(); } } };
  await Promise.all(Array.from({ length: 6 }, work)); save();
  console.log('done: made', ok, 'no clean photo', no, 'try later', retry);
})().catch(e => { console.error(e); process.exit(1); });
