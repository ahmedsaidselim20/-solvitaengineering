// What the owner's screen #visitors shows, worked out from the rows of the private tab «زوار» (Ahmed, 2026-12-28). Pure functions, no network: tools/visits-test.js
// Row: time, visitor, new?, city, country, device, came from, page, event, details, seconds, opened in, touched
const NO = /^SOL-\d{6}-\d{6}$/;
// cities of the big server farms: a "visitor" there who never touches the page is a program, not a person
const FARM = /^(Ashburn|Boardman|Council Bluffs|Altoona|Prineville|Forest City|The Dalles|Santa Clara|San Jose|Elk Grove Village|Des Moines|Columbus|Clonee|Luleå|Quincy|Moses Lake|North Charleston|Papillion|Springfield|Newark|Falkenstein|Nuremberg|Roubaix|Gravelines)$/;
function when(t) { const m = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2}):(\d{2})/.exec(t || ''); return m ? { day: m[3] + '-' + m[2] + '-' + m[1], hour: +m[4] % 24, sec: Date.UTC(+m[3], m[2] - 1, +m[1], +m[4] % 24, +m[5], +m[6]) / 1000 } : null; }
const dec = s => { try { return decodeURIComponent(s); } catch (e) { return s; } };
// details of a browsing row: "#cat-led:35 #p-kd-1:80 +kd-1" = page:seconds, + = put in the cart
// ?word_word:n = searched for, n products came up
function trail(d) { const pages = [], cart = [], asks = []; String(d || '').split(' ').forEach(x => { if (x[0] === '?') { const m = /^\?(.+):(\d+)$/.exec(x); if (m) asks.push([m[1].replace(/_/g, ' ').trim(), +m[2]]); } else if (x[0] === '+') cart.push(dec(x.slice(1))); else { const m = /^(#.+):(\d+)$/.exec(x); if (m) pages.push([dec(m[1]), +m[2]]); } }); return { pages, cart, asks }; }
const add = (o, k, n) => { if (k) o[k] = (o[k] || 0) + (n || 1); };
const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n);

function people(rows) {
  const V = {}, burst = {};
  rows.forEach(r => {
    const w = when(r[0]), id = String(r[1] || ''); if (!w || !id || id === '?' || id === 'anon') return;
    const v = V[id] || (V[id] = { id, first: w.sec, last: w.sec, days: {}, hours: {}, visits: 0, wa: 0, secs: 0, src: '', city: '', country: '', dev: '', pages: {}, cart: {}, asks: {}, inst: [], app: false, touch: false, own: false, email: '', orders: [], log: [] }), ev = r[8];
    v.first = Math.min(v.first, w.sec); if (w.sec >= v.last) { v.last = w.sec; if (r[3]) { v.city = String(r[3]); v.country = String(r[4] || ''); } if (r[5]) v.dev = String(r[5]); }
    if (r[12] === 'نعم') v.touch = true; if (r[11] === 'التطبيق') v.app = true;
    if (r[6] && r[6] !== 'مباشر' && !v.src) v.src = String(r[6]);
    const line = { t: w.sec, ev: '', x: '' };
    if (ev === 'زيارة') { v.visits++; add(v.days, w.day); add(v.hours, w.hour); line.ev = 'in'; line.x = String(r[7] || ''); line.src = String(r[6] || ''); line.app = r[11] === 'التطبيق'; const k = r[3] + '|' + r[5] + '|' + Math.floor(w.sec / 20); (burst[k] = burst[k] || new Set()).add(id); }
    else if (ev === 'تصفّح') { const q = trail(r[9]); v.secs += +r[10] || 0; q.pages.forEach(p => add(v.pages, p[0], p[1] || 1)); q.cart.forEach(c => add(v.cart, c)); q.asks.forEach(a => { delete v.asks[a[0]]; v.asks[a[0]] = a[1]; }); line.asks = q.asks; line.ev = 'see'; line.pages = q.pages.slice(0, 12); line.cart = q.cart.slice(0, 8); line.s = +r[10] || 0; }
    else if (ev === 'ضغط واتساب') { v.wa++; line.ev = 'wa'; line.x = String(r[7] || ''); }
    else if (ev === 'تنزيل التطبيق') { v.inst.push({ t: w.sec, day: w.day, on: String(r[5] || ''), via: String(r[9] || '') }); line.ev = 'inst'; }
    else if (ev === 'طلب') { const no = String(r[9] || ''); if (NO.test(no) && !v.orders.includes(no)) v.orders.push(no); line.ev = 'ord'; line.x = no; }
    else if (ev === 'حساب') { v.email = String(r[9] || '') || v.email; line.ev = 'acc'; }
    else if (ev === 'المالك') v.own = true;
    if (line.ev) v.log.push(line);
  });
  Object.keys(burst).forEach(k => { if (burst[k].size > 2) burst[k].forEach(id => { V[id].burst = true; }); });
  return Object.values(V).map(v => {
    const days = Object.keys(v.days).length, did = v.touch || v.wa || v.orders.length || v.inst.length || v.email;
    // real = did something only a person does, or came back on another day from Egypt. likely = Egypt. program = server farm, Linux abroad, or many "new" ones in the same seconds
    v.kind = did && !(v.burst && !v.touch) ? 'real' : FARM.test(v.city) || v.burst || /غير معروف/.test(v.dev) || (/لينكس/.test(v.dev) && v.country !== 'EG') ? 'bot' : v.country === 'EG' ? (days > 1 ? 'real' : 'likely') : 'maybe';
    v.back = v.visits > 1; v.dayN = days; const prods = Object.keys(v.pages).filter(p => /^#p-/.test(p)).length;
    v.score = Math.round(Math.min(v.visits, 15) * 2 + days * 3 + Math.min(v.secs / 30, 20) + prods * 2 + Object.keys(v.cart).length * 8 + Math.min(Object.keys(v.asks).length, 5) * 3 + Math.min(v.wa, 4) * 10 + v.orders.length * 25 + (v.inst.length ? 8 : 0));
    return v;
  });
}
// orders: the owner's list (all() of _orders.js), to put a name and phone on visitors who ordered. days: 1, 7, 30 or 0 = all
function stats(rows, orders, days, now) {
  const P = people(rows).filter(v => !v.own), T = now ? new Date(now * 1000) : new Date(), cai = when(T.toLocaleString('en-GB', { timeZone: 'Africa/Cairo', hour12: false }).replace(',', '')), dayStart = Math.floor(cai.sec / 86400) * 86400, from = days ? dayStart - (days - 1) * 86400 : 0;
  const by = {}; (orders || []).forEach(o => { by[o.no] = o; });
  const S = { real: 0, likely: 0, maybe: 0, bot: 0, visits: 0, back: 0, fresh: 0, app: 0, wa: 0, secs: 0, hours: Array(24).fill(0), src: {}, city: {}, pages: {}, asks: {}, none: {}, dev: {}, inst: { all: 0, and: 0, ios: 0, pc: 0, play: 0 }, instR: 0 }, out = [];
  P.forEach(v => {
    v.inst.forEach(i => { S.inst.all++; S.inst[/آيفون|آيباد/.test(i.on) ? 'ios' : /أندرويد/.test(i.on) ? 'and' : 'pc']++; if (/Play/.test(i.via)) S.inst.play++; if (i.t >= from) S.instR++; });
    if (v.last < from) return; const L = v.log.filter(l => l.t >= from), n = L.filter(l => l.ev === 'in').length; S[v.kind]++;
    if (v.kind !== 'bot') {
      S.visits += n; if (v.first < from || v.back) S.back++; if (v.first >= from) S.fresh++; if (v.app) S.app++;
      L.forEach(l => { if (l.ev === 'in') { S.hours[new Date(l.t * 1000).getUTCHours()]++; } else if (l.ev === 'wa') S.wa++; else if (l.ev === 'see') { S.secs += l.s; l.pages.forEach(p => add(S.pages, p[0], p[1] || 1)); l.asks.forEach(a => add(a[1] ? S.asks : S.none, a[0])); } });
      add(S.src, v.src || 'مباشر'); add(S.city, v.city || 'غير معروف'); add(S.dev, v.dev.split(' · ')[0]);
    }
    const o = v.orders.map(no => by[no]).filter(Boolean)[0] || (v.email && (orders || []).find(x => x.email && x.email.toLowerCase() === v.email)) || null;
    out.push({ id: v.id, kind: v.kind, back: v.back, first: v.first, last: v.last, visits: v.visits, n, dayN: v.dayN, city: v.city, country: v.country, dev: v.dev, src: v.src, app: v.app, inst: v.inst.length > 0, wa: v.wa, secs: v.secs, score: v.score, hour: +(top(v.hours, 1)[0] || [0])[0], pages: top(v.pages, 6), cart: Object.keys(v.cart).slice(0, 8), asks: Object.entries(v.asks).slice(-6).reverse(), email: v.email, name: o ? o.name : '', phone: o ? o.phone : '', orders: v.orders.slice(-5), log: v.log.slice(-30).reverse() });
  });
  out.sort((a, b) => (a.kind === 'bot') - (b.kind === 'bot') || b.last - a.last);
  return { now: cai.sec, from, sum: Object.assign(S, { src: top(S.src, 8), city: top(S.city, 8), pages: top(S.pages, 10), asks: top(S.asks, 12), none: top(S.none, 12), dev: top(S.dev, 6) }), list: out.filter(v => v.kind !== 'bot').slice(0, 300).concat(out.filter(v => v.kind === 'bot').slice(0, 40)) };
}
module.exports = { stats, people, trail, when };
