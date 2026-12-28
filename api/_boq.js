// Estimates (المقايسات): the owner's costs, settings and saved estimates, all in his PRIVATE sheet. Called only from bossDo() in invoice.js, after his sign-in is checked.
// «بنود المقايسات» = what a line costs him, «إعدادات المقايسات» = wages and percentages, «المقايسات» = one row per estimate (P:V hidden = the program's own data, in pieces)
const orders = require('./_orders.js');
const IT = 'بنود المقايسات', ST = 'إعدادات المقايسات', QT = 'المقايسات', PIECE = 45000, MAXP = 7;
const STATES = ['مسودة', 'اتبعتت', 'كسبناها', 'خسرناها', 'ملغية'], NO = /^MQ-\d{4}-\d{3,5}$/;
const txt = (v, n) => String(v == null ? '' : v).slice(0, n), num = v => { const n = typeof v === 'number' ? v : parseFloat(orders.west(v)); return v === '' || v == null || !isFinite(n) || n < 0 ? null : n; };
const rng = (t, a) => encodeURIComponent("'" + t + "'!" + a);
const put = data => orders.api('/values:batchUpdate', { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data: data.map(d => ({ range: "'" + d[0] + "'!" + d[1], values: [d[2]] })) }) });
const now = () => new Date().toLocaleString('sv-SE', { timeZone: 'Africa/Cairo' }).slice(0, 19).replace(/-/g, '/');
const col = async (t, a) => ((await orders.api('/values/' + rng(t, a) + '?valueRenderOption=UNFORMATTED_VALUE')).values || []);
const list = v => v.map(r => ({ no: txt(r[0], 20), date: txt(r[1], 20), name: txt(r[2], 80), phone: txt(r[3], 30), proj: txt(r[4], 120), place: txt(r[5], 160), kind: txt(r[6], 30), price: num(r[7]) || 0, cost: num(r[8]) || 0, profit: Number(r[9]) || 0, st: STATES.includes(r[11]) ? r[11] : STATES[0], rival: num(r[12]) || 0, at: txt(r[14], 20) })).filter(q => NO.test(q.no)).reverse();
async function load() {
  const r = (await orders.api('/values:batchGet?valueRenderOption=UNFORMATTED_VALUE&' + [rng(IT, 'A2:H1000'), rng(ST, 'A2:C60'), rng(QT, 'A2:O3000'), rng('الأسعار والمكسب', 'A3:H6000')].map(x => 'ranges=' + x).join('&'))).valueRanges.map(x => x.values || []);
  const buy = {}; r[3].forEach(x => { const c = num(x[7]); if (x[0] && c > 0) buy[x[0]] = c; });
  return { items: r[0].filter(x => x[0] && x[2]).map(x => ({ id: txt(x[0], 20), c: txt(x[1], 60), n: txt(x[2], 200), u: txt(x[3], 20), m: num(x[4]), p: num(x[5]), l: num(x[6]) })), set: r[1].filter(x => x[0]).map(x => ({ k: txt(x[0], 60), v: x[1] == null ? '' : x[1], d: txt(x[2], 200) })), list: list(r[2]), buy };
}
async function get(no) {
  const a = await col(QT, 'A2:A3000'), i = a.findIndex(r => r[0] === no); if (i < 0) return { code: 404, err: 'none' };
  const r = (await col(QT, 'A' + (i + 2) + ':V' + (i + 2)))[0] || []; let q; try { q = JSON.parse(r.slice(15, 22).join('')); } catch (e) { return { code: 502, err: 'book' }; }
  return { q, no, st: STATES.includes(r[11]) ? r[11] : STATES[0], rival: num(r[12]) || 0, at: txt(r[14], 20) };
}
async function save(b) {
  const q = b.q || {}, s = b.sum || {}, js = JSON.stringify(q); if (js.length > PIECE * MAXP || !Array.isArray(q.parts)) return { code: 400, err: js.length > PIECE * MAXP ? 'long' : 'bad' };
  const v = await col(QT, 'A2:O3000'); let no = String(b.no || ''), i = -1;
  if (no) { i = v.findIndex(r => r[0] === no); if (i < 0) return { code: 404, err: 'none' }; if (!b.force && txt(v[i][14], 20) !== String(b.at || '')) return { code: 409, err: 'changed' }; }
  else { const y = now().slice(0, 4), last = v.reduce((m, r) => { const k = /^MQ-(\d{4})-(\d+)$/.exec(r[0] || ''); return k && k[1] === y ? Math.max(m, +k[2]) : m; }, 0); no = 'MQ-' + y + '-' + String(last + 1).padStart(3, '0'); i = v.length; }
  const at = now(), old = v[i] || [], st = STATES.includes(b.st) ? b.st : old[11] || STATES[0], row = i + 2, n = x => Math.round((Number(x) || 0) * 100) / 100, pc = [];
  for (let k = 0; k < MAXP; k++) pc.push(js.slice(k * PIECE, (k + 1) * PIECE));
  await put([[QT, 'A' + row + ':M' + row, [no, txt(q.date, 20), txt(q.name, 80), txt(q.phone, 30), txt(q.proj, 120), txt(q.place, 160), txt(s.kind, 30), n(s.price), n(s.cost), n(s.profit), n(s.pct), st, num(b.rival) || old[12] || '']], [QT, 'O' + row + ':V' + row, [at].concat(pc)]]);
  return { no, at, st };
}
async function state(b) {
  const a = await col(QT, 'A2:A3000'), i = a.findIndex(r => r[0] === b.no); if (i < 0) return { code: 404, err: 'none' }; if (!STATES.includes(b.st)) return { code: 400, err: 'bad' };
  await put([[QT, 'L' + (i + 2) + ':M' + (i + 2), [b.st, num(b.rival) || '']]]); return { ok: true };
}
async function item(b) { // a price or an output he corrected for good; a new line gets a code of its own
  const x = b.item || {}, n = txt(x.n, 200).trim(); if (!n) return { code: 400, err: 'bad' }; const v = await col(IT, 'A2:C1000'); let id = txt(x.id, 20), i = id ? v.findIndex(r => r[0] === id) : -1, c = v0 => v0 == null || v0 === '' ? '' : num(v0) == null ? '' : num(v0);
  if (i < 0) { i = v.length; id = 'X' + Date.now().toString(36).slice(-5).toUpperCase(); }
  await put([[IT, 'A' + (i + 2) + ':G' + (i + 2), [id, txt(x.c, 60) || 'أعمال أخرى', n, txt(x.u, 20) || 'عدد', c(x.m), c(x.p), c(x.l)]]]); return { id };
}
async function setting(b) { const v = await col(ST, 'A2:A60'), i = v.findIndex(r => r[0] === b.k); if (i < 0) return { code: 404, err: 'none' }; const n = num(b.v), t = /^شروط/.test(b.k); if (!t && n == null) return { code: 400, err: 'bad' }; await put([[ST, 'B' + (i + 2), [t ? txt(b.v, 2000) : n]]]); return { ok: true }; }
module.exports = { run: b => ({ load, get: () => get(String(b.no || '')), save: () => save(b), state: () => state(b), item: () => item(b), set: () => setting(b) }[['load', 'get', 'save', 'state', 'item', 'set'].includes(b.do) ? b.do : ''] || (() => ({ code: 400, err: 'bad' })))() };
