// Market prices (Ahmed, 2026-12-27): once a day the public price lists of Egyptian shops are read, matched to our products and written in his PRIVATE
// sheet, tab «الأسعار والمكسب» (his purchase prices are there too: never copy anything from it into the shop sheet except the price he approved).
// GET /api/invoice?market=1 does the next step of today's round (one shop at a time, then the tab) and puts approved prices on the site. The place in the
// round is kept in «سوق خام» G1, so calling it more often reads nothing twice. Called by the workflow `market`.
// Nothing changes on the site unless he ticks «اعتمد» or switches a section to automatic in «نسب المكسب».
const o = require('./_orders.js'), SHOP = '1X4tybgTtOdA-kGg8yx6ZNBifGWAkURikYz5AVCo8aAk';
const MAIN = 'الأسعار والمكسب', RATES = 'نسب المكسب', RAW = 'سوق خام', UA = 'SolvitaPriceCheck/1.0 (+https://www.solvitaengineering.com)';
const SRC = {
  hegazy: { name: 'حجازي جروب', url: 'https://hegazy-group.com', kind: 'shopify', cdn: '1/0893/6960/8513/', by: 'id' },
  kandil: { name: 'قنديل', url: 'https://kandilegypt.com', kind: 'shopify', cdn: '1/0985/5238/1716/', by: 'sku', slow: 1 },
  tawredaat: { name: 'توريدات', url: 'https://tawredaat.com', kind: 'shopify', cdn: '1/0813/6602/4410/', by: 'img', path: ['/collections/junction-boxes'] },
  tawredaat2: { name: 'توريدات', url: 'https://tawredaat.com', kind: 'shopify', by: 'tws', path: ['/collections/conduits'] },
  tawredaat3: { name: 'توريدات', url: 'https://tawredaat.com', kind: 'shopify', by: 'tws', path: ['/collections/electrical-panels'] },
  tawredaat4: { name: 'توريدات', url: 'https://tawredaat.com', kind: 'shopify', by: 'ref', path: ['/collections/circuit-breakers-panels'] },
  tawredaat5: { name: 'توريدات', url: 'https://tawredaat.com', kind: 'shopify', by: 'ref', path: ['/collections/switches-sockets'] },
  wardany: { name: 'الورداني', url: 'https://elwardany.shop', kind: 'shopify', cdn: '1/0666/0636/6969/', by: 'img' },
  sewedy: { name: 'السويدي شوب', url: 'https://www.elsewedyshop.com', kind: 'shopify', by: 'wire' },
  speed4: { name: 'سبيد فور', url: 'https://speed4tradingstore.com', kind: 'woo', q: 'DS-', n: 10 }, // its robots.txt does not want per_page: ten at a time
  alfath: { name: 'الفتح', url: 'https://alfathtechnology.com', kind: 'woo', q: 'Hikvision' },
  alfath2: { name: 'الفتح', url: 'https://alfathtechnology.com', kind: 'woo', q: 'Dahua' },
  motaheda: { name: 'المتحدة جروب', url: 'https://elmotaheda-group.com', kind: 'woo', q: 'hikvision' },
  motaheda2: { name: 'المتحدة جروب', url: 'https://elmotaheda-group.com', kind: 'woo', q: 'dahua' },
};
// the official El Sewedy shop: their wire codes are our sizes (t = stranded, f = flexible), all rolls of 100 m; 25 mm is sold by the metre here
const WIRE = { 105002: 't-1', 105003: 't-1-5', 105004: 't-2', 105005: 't-2-5', 105006: 't-3', 105007: 't-4', 105008: 't-6', 105009: 't-10', 105010: 't-16', 105011: 't-25', 105040: 'f-1', 105041: 'f-1-5', 105042: 'f-2', 105043: 'f-2-5', 105044: 'f-3', 105045: 'f-4', 105046: 'f-6', 105047: 'f-10', 105048: 'f-16' }, WCOL = { black: 'bk', blue: 'bl', earth: 'e', green: 'g', red: 'r', yellow: 'y' };
const num = v => { const n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return n > 0 && isFinite(n) ? n : 0; };
const col = i => i > 25 ? 'A' + String.fromCharCode(39 + i) : String.fromCharCode(65 + i);
const today = () => new Date(Date.now() + 72e5).toISOString().slice(0, 10);
const pic = u => { const m = /cdn\.shopify\.com\/s\/files\/((?:\d+\/)+)(?:files|products)\/([^?#]+)/.exec(String(u || '')); if (!m) return null; let f = m[2]; try { f = decodeURIComponent(f); } catch (e) {} return { shop: m[1], file: f.toLowerCase().replace(/\.[a-z0-9]+$/, '') }; };
const words = s => new Set(String(s || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').split(/[^\p{L}\p{N}.]+/u).filter(w => w.length > 1 || /\d/.test(w)));
const like = (a, b) => { const x = words(a), y = words(b); let n = 0; x.forEach(w => { if (y.has(w)) n += /\d/.test(w) ? 2 : 1; }); return n; };
// a short number can end two products' ids: at least half the words of the shorter name must be the same
const near = (a, b) => { const x = words(a), y = words(b); let n = 0; x.forEach(w => { if (y.has(w)) n++; }); return n >= Math.min(x.size, y.size) / 2; };
// a photo is often shared by several sizes: at least one number of our name must be in theirs (title, size or address)
const sizes = (nm, x) => { const g = t => new Set((String(t).match(/\d+(?:\.\d+)?/g) || [])), a = g(nm), b = g([x.title, x.handle, ...x.vars.map(v => v.title)].join(' ')); return !a.size || [...a].some(d => b.has(d)); };
// a Hikvision model as letters and digits only: the whole model must be equal, a longer or shorter one is another product
const models = s => (String(s || '').toUpperCase().match(/\b(?:I?DS|DS)-[A-Z0-9]+(?:[-\/][A-Z0-9]+)*(?:\([A-Z0-9]+\))?/g) || []).map(m => m.replace(/[^A-Z0-9]/g, ''));
// Dahua: the same, without the DH- / DHI- in front that shops write or leave out
const dahua = s => (String(s || '').toUpperCase().match(/\b(?:DHI?-)?(?:IPC|HAC|XVR|NVR|SDT?|PFS|S3|PFM)-?[A-Z0-9]*\d[A-Z0-9]*(?:[-\/][A-Z0-9]+)*/g) || []).map(x => 'D' + x.replace(/^DHI?-/, '').replace(/[^A-Z0-9]/g, '')).filter(x => x.length > 7);

async function shop() {
  const r = await fetch('https://sheets.googleapis.com/v4/spreadsheets/' + SHOP + '/values:batchGet?valueRenderOption=UNFORMATTED_VALUE&ranges=products!A1:Q6000&ranges=categories!A1:C200', { headers: { authorization: 'Bearer ' + await o.token() } }), j = await r.json();
  if (!r.ok) throw new Error('shop ' + r.status); const names = {}; (j.valueRanges[1].values || []).slice(1).forEach(x => { if (x[0]) names[String(x[0]).trim()] = String(x[1] || x[0]).trim(); }); const v = j.valueRanges[0].values || [], h = (v[0] || []).map(x => String(x).trim()), at = n => h.indexOf(n), c = { id: at('الكود'), cat: at('القسم'), name: at('الاسم بالعربي'), en: at('الاسم بالإنجليزي'), price: at('السعر'), img: at('الصورة'), show: at('يظهر') };
  if (c.id < 0 || c.price < 0 || c.name < 0) throw new Error('shop columns'); const seen = {}, out = [];
  v.slice(1).forEach((r, i) => { const id = String(r[c.id] || '').trim(); if (!id) return; seen[id] = (seen[id] || 0) + 1; out.push({ id, row: i + 2, cat: names[String(r[c.cat] || '').trim()] || String(r[c.cat] || '').trim(), name: String(r[c.name] || '').trim(), en: String(r[c.en] || ''), price: r[c.price] == null ? '' : r[c.price], img: String(r[c.img] || ''), hide: String(r[c.show] || '').trim() === 'لا' }); });
  out.forEach(p => { p.twice = seen[p.id] > 1; }); out.priceCol = col(c.price); return out;
}
// the shop's products that belong to our product, exact ones only; null when it is not clear
function matcher(S, ours) {
  if (S.kind === 'woo') { const m = {}; ours.forEach(p => { if (/^hik-/.test(p.id)) [...models(p.en), p.id.slice(4).toUpperCase().replace(/[^A-Z0-9]/g, '')].forEach(x => { m[x] = m[x] || p; }); else if (/^dah-/.test(p.id)) dahua(p.en).slice(0, 1).forEach(x => { m[x] = m[x] || p; }); }); return x => { const hit = [...new Set([...models(x.sku), ...models(x.title), ...dahua(x.sku), ...dahua(x.title)].map(k => m[k]).filter(Boolean))]; return hit.length === 1 ? hit.map(p => [p, x.vars[0]]) : []; }; }
  // the maker's own reference (Schneider R9F32163, Hager MY140…): our se-<reference>, or the reference written in our product's name; the whole reference must be equal
  if (S.by === 'ref') { const m = {}, put = (k, p) => { k = String(k).toUpperCase().replace(/[^A-Z0-9]/g, ''); if (k.length < 5 || !/[A-Z]/.test(k) || !/\d{2}/.test(k)) return; m[k] = m[k] && m[k] !== p ? 0 : p; };
    ours.forEach(p => { const ks = new Set((p.name + ' ' + p.en).match(/[A-Za-z0-9][A-Za-z0-9-]{4,}/g) || []); if (/^se-[a-z0-9]+$/.test(p.id)) ks.add(p.id.slice(3)); new Set([...ks].map(k => k.toUpperCase().replace(/[^A-Z0-9]/g, ''))).forEach(k => put(k, p)); });
    return x => x.vars.map(v => { const k = String(v.sku || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), p = m[k]; return p ? [p, v] : null; }).filter(Boolean); }
  if (S.by === 'tws') { const m = {}; ours.forEach(p => { m[p.id] = p; }); return x => x.vars.map(v => { const p = m['tws-' + String(v.sku || '').trim().toLowerCase().replace(/\./g, '-')]; return p ? [p, v] : null; }).filter(Boolean); }
  if (S.by === 'wire') { const m = {}; ours.forEach(p => { m[p.id] = p; }); return x => x.vars.map(v => { const own = m['sws-' + String(v.sku || '').trim()]; if (own) return [own, v]; const w = WIRE[String(v.sku || '').trim()], c = WCOL[String(v.title || '').trim().toLowerCase()], p = w && c && m['ecol-' + w + '-' + c]; return p ? [p, w === 't-25' ? Object.assign({}, v, { price: v.price / 100 }) : v] : null; }).filter(Boolean); }
  const mine = ours.filter(p => { const i = pic(p.img); return i && i.shop === S.cdn; }), id = {}, sku = {}, img = {};
  mine.forEach(p => { const d = /-(\d{6,})$/.exec(p.id); if (S.by === 'id' && d) (id[d[1].slice(-6)] = id[d[1].slice(-6)] || []).push(p); if (S.by === 'sku') sku[p.id.replace(/^kd-/, '').toUpperCase()] = p; const f = pic(p.img).file; (img[f] = img[f] || []).push(p); });
  const one = (p, vars) => { if (vars.length < 2 || new Set(vars.map(v => v.price)).size === 1) return vars[0]; const s = vars.map(v => [like(p.name + ' ' + p.en, v.title), v]).sort((a, b) => b[0] - a[0]); return s[0][0] > s[1][0] ? s[0][1] : null; };
  return x => {
    const out = []; x.vars.forEach(v => { const p = sku[String(v.sku || '').trim().toUpperCase()]; if (p) out.push([p, v]); });
    (id[String(x.id).slice(-6)] || []).filter(p => { const d = /-(\d+)$/.exec(p.id)[1]; return String(x.id).endsWith(d) && (d.length > 9 || near(p.name, x.title)); }).forEach(p => { const v = one(p, x.vars); if (v) out.push([p, v]); });
    if (!out.length && S.by !== 'sku') { const c = new Set(); x.imgs.forEach(f => (img[f] || []).forEach(p => c.add(p))); c.forEach(p => { if (S.by === 'id' && /-\d{6,}$/.test(p.id)) return; const nm = p.name + ' ' + p.en, n = like(nm, x.title + ' ' + (S.by === 'id' ? '' : x.handle)); if (n > 1 && sizes(nm, x)) { const v = one(p, x.vars); if (v) out.push([p, v, n]); } }); }
    return out;
  };
}
async function get(u) { for (let n = 0; ; n++) { const r = await fetch(u, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(20000) }); if (r.ok) return r.json(); if (n > 1 || (r.status !== 429 && r.status < 500)) throw new Error('feed ' + r.status); await new Promise(k => setTimeout(k, 2000 * (n + 1))); } }
function page(S, j, base) {
  if (S.kind === 'woo') return (Array.isArray(j) ? j : []).map(x => ({ id: x.id, sku: x.sku, title: x.name, url: x.permalink, imgs: [], vars: [{ sku: x.sku, title: '', price: num(x.prices && x.prices.price) / 10 ** ((x.prices || {}).currency_minor_unit || 0), cur: (x.prices || {}).currency_code }] }));
  return (j.products || []).map(x => ({ id: x.id, title: x.title, handle: x.handle, url: base + '/products/' + x.handle, imgs: (x.images || []).map(i => (pic(i.src) || {}).file).filter(Boolean), vars: (x.variants || []).map(v => ({ sku: v.sku, title: v.title, price: num(v.price), cur: 'EGP' })) }));
}
async function read(key, from) {
  const S = SRC[key]; if (!S) throw new Error('source'); const ours = await shop(), M = matcher(S, ours.filter(p => !p.twice)), t0 = Date.now(), rows = [], best = {}; let p = Math.max(1, from | 0 || 1), next = 0, seen = 0;
  const size = S.kind === 'woo' ? 100 : S.size || 250, url = n => S.kind === 'woo' ? S.url + '/wp-json/wc/store/v1/products?' + (S.n ? '' : 'per_page=100&') + 'page=' + n + '&search=' + encodeURIComponent(S.q) + '&_fields=id,name,sku,permalink,prices' : S.url + ((S.path || [])[0] || '') + '/products.json?limit=' + size + '&page=' + n;
  for (;;) {
    const list = await Promise.all((S.slow ? [p] : [p, p + 1]).map(n => get(url(n)).then(j => page(S, j, S.url)).catch(e => { if (S.kind === 'woo' && n > 1 && /feed 400/.test(e.message)) return []; throw e; })));
    list.forEach(l => { seen += l.length; l.forEach(x => M(x).forEach(([q, v, n]) => { if (!v || !v.price || v.cur !== 'EGP') return; if (best[q.id] && (best[q.id].n || 99) >= (n || 99)) return; best[q.id] = { n, r: [q.id, key, Math.round(v.price * 100) / 100, x.url, today(), String(x.title || '').replace(/&#?\w+;/g, ' ').slice(0, 90)] }; })); });
    p += S.slow ? 1 : 2; if (S.slow) await new Promise(k => setTimeout(k, 1500)); if (list.some(l => !l.length) || p > 160) break; if (Date.now() - t0 > 32000) { next = p; break; }
  }
  Object.values(best).forEach(b => rows.push(b.r)); if (rows.length) await o.api('/values/' + encodeURIComponent(RAW + '!A1') + ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS', { method: 'POST', body: JSON.stringify({ values: rows }) });
  return { shop: key, seen, matched: rows.length, next };
}
const put = (mode, data) => data.length ? o.api('/values:batchUpdate', { method: 'POST', body: JSON.stringify({ valueInputOption: mode, data }) }) : null;
const vals = async (r, f) => (await o.api('/values/' + encodeURIComponent(r) + '?valueRenderOption=' + (f || 'UNFORMATTED_VALUE'))).values || [];
// row n of the main tab. H = what Ahmed pays; without it the cost comes from the section's supplier discount («خصم المورد») off the market price
const R = "'" + RATES + "'!$A$2:$E$80";
const calc = n => [
  `=IF(N(H${n})>0,H${n},IF(AND(N(F${n})>0,N(IFERROR(VLOOKUP(C${n},${R},3,FALSE),0))>0),ROUND(F${n}*(1-VLOOKUP(C${n},${R},3,FALSE)),2),""))`,
  `=IF(AND(N(I${n})>0,N(D${n})>0),D${n}-I${n},"")`,
  `=IF(N(I${n})>0,IF(N(D${n})>0,D${n}/I${n}-1,""),"")`,
  `=IF(ISTEXT(D${n})*(D${n}<>""),"",LET(m,IFERROR(VLOOKUP(C${n},${R},2,FALSE),""),a,N(IFERROR(VLOOKUP(C${n},${R},4,FALSE),0)),x,IF(AND(N(H${n})>0,ISNUMBER(m)),H${n}*(1+m),IF(N(F${n})>0,F${n}*(1+a),0)),IF(x<=0,"",IF(x<50,ROUND(x*4,0)/4,IF(x<500,ROUND(x,0),MROUND(x,5))))))`,
  `=IF(AND(N(D${n})>0,N(F${n})>0),D${n}/F${n}-1,"")`];
const state = n => `=IF(ISTEXT(D${n})*(D${n}<>""),"بالدولار",IF(AND(N(I${n})>0,N(D${n})>0,N(D${n})<=N(I${n})),"بتخسر",IF(N(F${n})=0,IF(N(D${n})=0,"من غير سعر","مفيش سعر سوق"),IF(N(D${n})=0,"حط له سعر",IF(ABS(M${n})>0.6,"راجع المقاس أو الوحدة",IF(M${n}>0.07,"إنت أغلى",IF(M${n}<-0.07,"إنت أرخص","زي السوق")))))))`;
async function done(bad) {
  const [ours, raw, main] = [await shop(), await vals(RAW + '!A2:F'), await vals(MAIN + '!A3:A')]; const old = new Date(Date.now() - 21 * 864e5).toISOString().slice(0, 10), last = {};
  raw.forEach(r => { const k = r[0] + '|' + r[1]; if (SRC[r[1]] && r[4] >= old && num(r[2]) && (!last[k] || last[k][4] <= r[4])) last[k] = r; }); const L = Object.values(last), by = {}; L.forEach(r => { (by[r[0]] = by[r[0]] || []).push(r); });
  const live = ours.filter(p => !p.hide && !p.twice), at = {}; main.forEach((r, i) => { if (r[0]) at[r[0]] = i; }); const N = main.length, L0 = main.map(() => Array(7).fill(null)), T0 = main.map(() => [null, null, null]), F1 = [], F2 = [], has = new Set(live.map(p => p.id));
  live.forEach(p => {
    const m = (by[p.id] || []).slice().sort((a, b) => a[2] - b[2]), avg = m.length ? Math.round(m.reduce((s, r) => s + r[2], 0) / m.length * 100) / 100 : ''; let i = at[p.id];
    if (i == null) { i = L0.length; F1.push(calc(i + 3)); F2.push([state(i + 3)]); }
    L0[i] = [p.id, p.name, p.cat, /\$/.test(p.price) ? String(p.price) : num(p.price) || '', m.length ? m[0][2] : '', avg, m.length || ''];
    T0[i] = [m.map(r => SRC[r[1]].name + ' ' + r[2] + (r[5] ? ' (' + r[5] + ')' : '')).join(' | '), m.length ? m[0][3] : '', m.length ? m.map(r => r[4]).sort().pop() : ''];
  });
  Object.keys(at).forEach(id => { if (!has.has(id)) { L0[at[id]] = [null, null, null, '', '', '', '']; T0[at[id]] = ['مش ظاهر على الموقع', '', '']; } });
  await put('RAW', [{ range: MAIN + '!A3', values: L0 }, { range: MAIN + '!P3', values: T0 }]);
  if (F1.length) await put('USER_ENTERED', [{ range: MAIN + '!I' + (N + 3), values: F1 }, { range: MAIN + '!O' + (N + 3), values: F2 }]);
  const rate = new Set((await vals(RATES + '!A2:A80')).map(r => r[0])), add = [...new Set(live.map(p => p.cat))].filter(c => c && !rate.has(c)); if (add.length) await put('RAW', [{ range: RATES + '!A' + (rate.size + 2), values: add.map(c => [c]) }]);
  if (L.length) { await put('RAW', [{ range: RAW + '!A2', values: L }]); await o.api('/values/' + encodeURIComponent(RAW + '!A' + (L.length + 2) + ':F') + ':clear', { method: 'POST', body: '{}' }); }
  await put('RAW', [{ range: MAIN + '!A1', values: [['آخر تحديث لأسعار السوق: ' + new Date(Date.now() + 72e5).toISOString().slice(0, 16).replace('T', ' ') + (bad.length ? '  (ما ردّش النهارده: ' + bad.map(k => SRC[k].name).join('، ') + ')' : '')]] }]);
  return { products: live.length, priced: Object.keys(by).filter(k => has.has(k)).length, applied: await apply(true) };
}
// «اعتمد» ticked by Ahmed (or his section switched to automatic, then only changes up to 25%): the suggested price goes to the shop sheet and the tick goes off
async function apply(auto) {
  const main = await vals(MAIN + '!A3:N'), on = {}; if (auto) (await vals(RATES + '!A2:E80')).forEach(r => { if (r[4] === true) on[r[0]] = 1; });
  const want = main.map((r, i) => ({ n: i + 3, id: r[0], now: num(r[3]), to: num(r[11]), cost: num(r[8]), mk: num(r[5]), tick: r[13] === true, auto: !!on[r[2]] })).filter(x => x.id && (x.tick || (x.auto && x.to && x.now && x.mk && x.to !== x.now && Math.abs(x.to / x.now - 1) <= 0.25 && x.to > x.cost))); if (!want.length) return 0;
  const ours = await shop(), m = {}; ours.forEach(p => { m[p.id] = p; }); const S = [], B = []; let n = 0;
  want.forEach(x => { const p = m[x.id], ok = p && !p.twice && x.to && x.to < 5e6 && !/\$/.test(p.price); if (ok) { n++; S.push({ range: 'products!' + ours.priceCol + p.row, values: [[x.to]] }); B.push({ range: MAIN + '!D' + x.n, values: [[x.to]] }); } if (x.tick) B.push({ range: MAIN + '!N' + x.n, values: [[false]] }); });
  if (S.length) { const r = await fetch('https://sheets.googleapis.com/v4/spreadsheets/' + SHOP + '/values:batchUpdate', { method: 'POST', headers: { authorization: 'Bearer ' + await o.token(), 'content-type': 'application/json' }, body: JSON.stringify({ valueInputOption: 'RAW', data: S }) }); if (!r.ok) throw new Error('shop write ' + r.status); }
  await put('RAW', B); return n;
}
// one step of today's round; when it is over only the ticks are looked at
async function step() {
  const keys = Object.keys(SRC), day = today(); let s = {}; try { s = JSON.parse(((await vals(RAW + '!G1'))[0] || [])[0] || '{}'); } catch (e) {} const now = Date.now();
  if (s.d !== day) s = { d: day, k: 0, p: 1, bad: [], seen: {} }; if (s.busy && now - s.busy < 90000) return { wait: 1 };
  if (s.k > keys.length) return { done: 1, applied: await apply() };
  const save = () => put('RAW', [{ range: RAW + '!G1', values: [[JSON.stringify(s)]] }]); s.busy = now; await save(); let out;
  if (s.k < keys.length) {
    const k = keys[s.k]; try { out = await read(k, s.p); s.seen[k] = [(s.seen[k] || [0, 0])[0] + out.seen, (s.seen[k] || [0, 0])[1] + out.matched]; if (out.next) s.p = out.next; else { s.k++; s.p = 1; } } catch (e) { console.error('market', k, e.message); out = { shop: k, error: 1 }; s.bad.push(k); s.why = e.message.slice(0, 80); s.k++; s.p = 1; }
  } else try { out = await done(s.bad); s.k++; } catch (e) { s.busy = 0; await save(); throw e; }
  s.busy = 0; await save(); return out;
}
module.exports = { step, read, done, apply, SRC, matcher, page, models, calc, state };
