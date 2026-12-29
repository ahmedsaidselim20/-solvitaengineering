// «المنتجات» (#products, Ahmed 2026-12-29): he adds and edits products from his phone without opening the shop sheet. The sheet stays the book: this only writes the cells he changed.
// Called from invoice.js (kind 'prod', after his sign-in is checked), from cut.js (POST: his photo) and from folder.js (/ph/<id>.webp). Rows are never deleted: «يظهر» = لا hides a product.
const o = require('./_orders.js'), crypto = require('crypto');
const SHOP = process.env.SHEET_ID || '1X4tybgTtOdA-kGg8yx6ZNBifGWAkURikYz5AVCo8aAk', PT = 'صور الموقع', LT = 'سجل المنتجات', SITE = 'https://www.solvitaengineering.com';
const BOSS = ['ahmedsaid2022selimhassouna@gmail.com', 'solvitaengineering@gmail.com'], ORIGIN = /^https:\/\/((www\.)?solvitaengineering\.com|solvitaengineering\.vercel\.app)$/;
const COLS = { id: 'الكود', cat: 'القسم', nar: 'الاسم بالعربي', nen: 'الاسم بالإنجليزي', price: 'السعر', old: 'السعر قبل الخصم', uar: 'الوحدة', uen: 'الوحدة بالإنجليزي', stock: 'متوفر', feat: 'مميز', img: 'الصورة', dar: 'الوصف بالعربي', den: 'الوصف بالإنجليزي', specs: 'المواصفات', brand: 'الماركة', show: 'يظهر', kind: 'النوع' };
const NEED = ['id', 'cat', 'nar', 'price', 'stock', 'img', 'show'], MAXL = { nar: 200, nen: 200, uar: 30, uen: 30, img: 900, dar: 1500, den: 1500, specs: 1500, brand: 80, kind: 80 };
const S = v => String(v == null ? '' : v).trim(), wait = ms => new Promise(r => setTimeout(r, ms)), L = i => String.fromCharCode(65 + i);
async function shop(p, opt, n = 0) {
  const r = await fetch('https://sheets.googleapis.com/v4/spreadsheets/' + SHOP + p, Object.assign({ headers: { authorization: 'Bearer ' + await o.token(), 'content-type': 'application/json' } }, opt)), j = await r.json().catch(() => ({}));
  if (n < 4 && (r.status === 429 || (r.status >= 500 && !opt))) { await wait(o.WAIT * 2 ** n + Math.random() * 400); return shop(p, opt, n + 1); }
  if (!r.ok) { const e = new Error('shop ' + r.status + ' ' + ((j.error || {}).status || '')); e.status = r.status; throw e; } return j;
}
const post = b => ({ method: 'POST', body: JSON.stringify(b) });
async function table() {
  const v = (await shop('/values/' + encodeURIComponent('products!A1:Z9000') + '?valueRenderOption=UNFORMATTED_VALUE')).values || [], idx = {};
  (v[0] || []).forEach((h, i) => { for (const k in COLS) if (COLS[k] === S(h) && idx[k] == null) idx[k] = i; });
  if (NEED.some(k => idx[k] == null)) throw new Error('columns'); return { v, idx }; // a renamed column stops everything: nothing is written in the wrong place
}
const pick = (r, idx) => { const x = {}; for (const k in COLS) x[k] = idx[k] == null ? '' : S(r[idx[k]]); return x; };
const mark = x => crypto.createHash('sha1').update(JSON.stringify(x)).digest('base64url').slice(0, 12);
const no = x => /^(لا|no|n|0|false)$/i.test(S(x)), key = s => S(s).toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[|–\-_,.()#]+/g, ' ').replace(/\s+/g, ' ').trim();
async function list() {
  const { v, idx } = await table(), out = [];
  for (let i = 1; i < v.length; i++) { const x = pick(v[i] || [], idx); if (x.nar || x.nen) out.push([i + 1, x.id, x.cat, x.nar || x.nen, x.price, no(x.stock) ? 0 : 1, no(x.show) ? 0 : 1, x.img, x.brand, x.kind, x.uar]); }
  return { list: out };
}
function find(t, b) { // the row may have moved since the list was read: the code decides, the row number only for products without a code
  const id = S(b.id), at = +b.row - 1, cell = i => S((t.v[i] || [])[t.idx.id]); if (at > 0 && t.v[at] && cell(at) === id) return at;
  if (!id) return -1; const l = []; for (let i = 1; i < t.v.length; i++) if (cell(i) === id) l.push(i); return l.length === 1 ? l[0] : -1;
}
async function get(b) { const t = await table(), i = find(t, b); if (i < 0) return { code: 404, err: 'none' }; const p = pick(t.v[i], t.idx); return { row: i + 1, p, was: mark(p) }; }
function clean(x) { // what he typed → what goes in the cells, or { err }
  const p = {}; for (const k in MAXL) if (x[k] !== undefined) p[k] = S(x[k]).slice(0, MAXL[k]);
  for (const k of ['nar', 'nen', 'uar', 'uen', 'brand', 'kind']) if (p[k] !== undefined) p[k] = p[k].replace(/\s+/g, ' ');
  for (const k of ['price', 'old']) if (x[k] !== undefined) { const t = o.west(S(x[k])).replace(/[,\s٬]/g, '').replace('٫', '.').replace(/(ج\.?م\.?|جنيه|egp)$/i, ''); if (!t) p[k] = ''; else if (!/^\d+(\.\d+)?$/.test(t) || +t > 5e6) return { err: 'price' }; else p[k] = +t ? Math.round(t * 100) / 100 : ''; }
  for (const k of ['stock', 'show', 'feat']) if (x[k] !== undefined) p[k] = x[k] === false || no(x[k]) ? 'لا' : 'نعم';
  if (p.img && !/^(https:\/\/[^\s"'<>]+|\/?img\/[\w./-]+|[\w-]+)$/.test(p.img)) return { err: 'img' };
  if (x.cat !== undefined) p.cat = S(x.cat); return { p };
}
async function save(b) {
  const c = clean(b.p || {}); if (c.err) return { code: 400, err: c.err }; const p = c.p, isNew = !!b.add; if (p.nar !== undefined && p.nar.length < 3) return { code: 400, err: 'name' };
  const t = await table(), idx = t.idx; let i = -1, now = {};
  if (!isNew) { i = find(t, b); if (i < 0) return { code: 404, err: 'none' }; now = pick(t.v[i], idx); if (mark(now) !== b.was) return { code: 409, err: 'changed' }; }
  const cat = p.cat !== undefined ? p.cat : now.cat, nar = p.nar !== undefined ? p.nar : now.nar;
  if (isNew && (!p.nar || !cat)) return { code: 400, err: p.nar ? 'cat' : 'name' };
  if (p.cat !== undefined && p.cat !== now.cat) { const cs = (await shop('/values/' + encodeURIComponent('categories!A2:C200'))).values || []; if (!cs.some(r => S(r[2]) === cat)) return { code: 400, err: 'cat' }; }
  const price = p.price !== undefined ? p.price : +o.west(now.price) || '', old = p.old !== undefined ? p.old : +o.west(now.old) || ''; if ((p.old !== undefined || p.price !== undefined) && old && !(price && old > price)) return { code: 400, err: 'old' };
  // the shop shows one name once in a section: a second one with the same name would never appear
  if ((isNew || p.nar !== undefined && key(p.nar) !== key(now.nar) || p.cat !== undefined && p.cat !== now.cat)) { const k = key(nar); for (let j = 1; j < t.v.length; j++) { if (j === i) continue; const x = t.v[j] || []; if (S(x[idx.cat]) === cat && key(x[idx.nar]) === k && !no(x[idx.show])) return { code: 409, err: 'name2' }; } }
  let id = now.id;
  if (isNew) {
    const have = new Set(t.v.map(r => S((r || [])[idx.id]).toLowerCase())); id = S(b.p.id).toLowerCase(); if (id && (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(id) || /^(ship|fix)-/.test(id))) return { code: 400, err: 'code' }; if (id && have.has(id)) return { code: 409, err: 'code2' };
    while (!id || have.has(id)) id = 'my-' + crypto.randomBytes(4).toString('hex').slice(0, 6);
    const full = Object.assign({ uar: 'قطعة', uen: 'piece', stock: 'نعم', feat: 'لا', show: 'نعم' }, p, { id }); for (const k of ['uar', 'uen']) full[k] = full[k] || (k === 'uar' ? 'قطعة' : 'piece'); full.nen = full.nen || full.nar;
    const row = Array(Math.max(...Object.values(idx)) + 1).fill(''); for (const k in idx) row[idx[k]] = full[k] == null ? '' : full[k];
    const r = await shop('/values/' + encodeURIComponent('products!A' + t.v.length) + ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS', post({ values: [row] })), at = +((/![A-Z]+(\d+)/.exec((r.updates || {}).updatedRange || '') || [])[1]) || 0;
    await log([[id, nar, 'منتج جديد', '', price === '' ? '' : String(price)]]); const g = pick(row, idx); return { id, row: at, p: g, was: mark(g) };
  }
  const ch = Object.keys(p).filter(k => k !== 'id' && idx[k] != null && S(p[k]) !== S(now[k])); if (!ch.length) return { id, row: i + 1, p: now, was: mark(now), same: true };
  const data = ch.map(k => ({ range: 'products!' + L(idx[k]) + (i + 1), values: [[p[k]]] }));
  const chk = S((((await shop('/values/' + encodeURIComponent('products!' + L(idx.id) + (i + 1)))).values || [])[0] || [])[0]); if (chk !== now.id) return { code: 409, err: 'changed' }; // rows moved in the last second
  await shop('/values:batchUpdate', post({ valueInputOption: 'RAW', data })); await log(ch.map(k => [id, nar, COLS[k], now[k], S(p[k])]));
  const g = Object.assign({}, now); ch.forEach(k => { g[k] = S(p[k]); }); return { id, row: i + 1, p: g, was: mark(g) };
}
// what he changed, with the value before it: in his PRIVATE sheet, hidden from the shop sheet that anyone can read
async function log(rows) {
  const at = new Date().toLocaleString('sv-SE', { timeZone: 'Africa/Cairo' }).slice(0, 16), add = () => o.api('/values/' + encodeURIComponent("'" + LT + "'!A1") + ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS', post({ values: rows.map(r => [at].concat(r)) }));
  try { await add(); } catch (e) { try { await o.api(':batchUpdate', post({ requests: [{ addSheet: { properties: { title: LT, rightToLeft: true, gridProperties: { frozenRowCount: 1, rowCount: 200, columnCount: 8 } } } }] })); await o.api('/values/' + encodeURIComponent("'" + LT + "'!A1:F1") + '?valueInputOption=RAW', { method: 'PUT', body: JSON.stringify({ values: [['الوقت', 'الكود', 'المنتج', 'اتغيّر', 'كان', 'بقى']] }) }); await add(); } catch (e2) { console.error('prod log', e2.message); } }
}
/* ---------- photos ---------- */
const PIECE = 45000;
async function keep(buf, id) { // a finished 800x800 photo, as text in the shop sheet (the site's Google account has no Drive space of its own)
  const s = buf.toString('base64'), r = [id, new Date().toISOString().slice(0, 10), buf.length]; for (let k = 0; k < s.length; k += PIECE) r.push(s.slice(k, k + PIECE));
  const add = () => shop('/values/' + encodeURIComponent("'" + PT + "'!A1") + ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS', post({ values: [r] }));
  try { await add(); } catch (e) { if (e.status !== 400) throw e; await shop(':batchUpdate', post({ requests: [{ addSheet: { properties: { title: PT, rightToLeft: true, gridProperties: { frozenRowCount: 1, rowCount: 50, columnCount: 14 } } } }] })); await shop('/values/' + encodeURIComponent("'" + PT + "'!A1:D1") + '?valueInputOption=RAW', { method: 'PUT', body: JSON.stringify({ values: [['الصورة', 'اليوم', 'الحجم', 'محتوى الصورة، ماتمسحش من هنا حاجة']] }) }); await add(); }
}
async function show(req, res) {
  const id = S((req.query || {}).ph), bad = c => { res.statusCode = c; res.setHeader('Cache-Control', c === 404 ? 'public, max-age=30' : 'no-store'); res.end(''); }; if (!/^[a-z0-9]{12}$/.test(id)) return bad(404);
  try {
    const a = (await shop('/values/' + encodeURIComponent("'" + PT + "'!A1:A9000"))).values || [], i = a.findIndex(r => r[0] === id); if (i < 1) return bad(404);
    const r = ((await shop('/values/' + encodeURIComponent("'" + PT + "'!A" + (i + 1) + ':Z' + (i + 1)) + '?valueRenderOption=UNFORMATTED_VALUE')).values || [])[0] || [], buf = Buffer.from(r.slice(3).join(''), 'base64'); if (r[0] !== id || buf.length !== +r[2]) return bad(502);
    res.setHeader('Content-Type', 'image/webp'); res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable'); res.end(buf);
  } catch (e) { console.error('ph', e.message); if (e.status === 400) return bad(404); bad(502); }
}
// his photo (from the phone, or by link) → the shop's white square. A plain light background is only evened out; anything else is cut out, and he looks at it before using it
async function photo(b, cutout) {
  const net = require('./_net.js'), sharp = require('sharp'); let buf;
  if (b.url) {
    let u = S(b.url); const d = /(?:drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)|lh3\.googleusercontent\.com\/d\/)([\w-]+)/.exec(u); if (d) u = 'https://lh3.googleusercontent.com/d/' + d[1] + '=w1600-rj';
    const r = await net.photo(u, { 'user-agent': 'Mozilla/5.0 (Solvita shop images)', accept: 'image/jpeg,image/png,image/webp,*/*;q=0.5' }, 12e6).catch(() => ({ status: 502 })); if (r.status !== 200 || !/^image\//i.test(r.type) || /svg/i.test(r.type)) return { code: 422, err: d ? 'drive' : 'link' }; buf = r.buf;
  } else { const m = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(S(b.data)); if (!m || m[1].length > 4.2e6) return { code: 400, err: 'photo' }; buf = Buffer.from(m[1], 'base64'); }
  let how = 'plain', out = null; try { const m = await sharp(buf).metadata(); if (!(m.width >= 200 && m.height >= 200)) return { code: 422, err: 'small' }; } catch (e) { return { code: 422, err: 'photo' }; }
  if (!b.cut) out = (await require('./_pcutcore.js').make(buf)).buf || null;
  if (!out) { const png = await cutout(await sharp(buf).rotate().flatten({ background: '#ffffff' }).resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 92 }).toBuffer()); if (!png) return { code: 422, err: 'cut' }; how = 'cut'; out = await sharp(png).flatten({ background: '#ffffff' }).webp({ quality: 86 }).toBuffer(); }
  const id = crypto.createHash('sha256').update(out).digest('hex').slice(0, 12); await keep(out, id);
  return { url: SITE + '/ph/' + id + '.webp', how, view: 'data:image/webp;base64,' + out.toString('base64') };
}
async function photoCall(req, res, cutout) {
  const end = (c, j) => { res.statusCode = c; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(j)); }, net = require('./_net.js');
  if (!ORIGIN.test(String(req.headers.origin || ''))) return end(403, { error: 'origin' }); if (net.many('ph' + net.ipOf(req), 80)) return end(429, { error: 'busy' });
  let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } } if (!b) return end(400, { error: 'bad' });
  try { const who = await o.whoIs(b.token); if (!who || !BOSS.includes(who)) return end(403, { error: 'owner' }); const r = await photo(b, cutout); return r.code ? end(r.code, { error: r.err }) : end(200, r); } catch (e) { console.error('photo', e.message); return end(502, { error: 'book' }); }
}
module.exports = { run: b => ({ list, get: () => get(b), save: () => save(b) }[['list', 'get', 'save'].includes(b.do) ? b.do : ''] || (() => ({ code: 400, err: 'bad' })))(), show, photoCall, photo, _t: { clean, key } };
