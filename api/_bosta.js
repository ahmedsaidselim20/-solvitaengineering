// Shipping with Bosta (docs.bosta.co/api). The owner presses «ابعت لبوسطة» on an order in #desk; nothing is ever sent to Bosta by itself.
// Key (Read/Write, cannot delete): Ahmed's private sheet, «إعدادات خاصة» B9, never in chat or repo. Log: private tab «شحنات بوسطة» (sheetId 85).
// A notice from Bosta is never believed: only the tracking number is read from it, and refresh() asks Bosta itself.
const API = process.env.BOSTA_API || 'https://app.bosta.co/api/v2', HOOK = 'https://www.solvitaengineering.com/api/invoice?hook=bosta', TAB = 'شحنات بوسطة', GID = 85;
// same order as SGOV in _orders.js and index.html: [id, name] at Bosta
const CITY = [['FceDyHXwpSYYF9zGW', 'Cairo'], ['0064Qb0OgcA', 'Giza'], ['Jrb6X6ucjiYgMP4T7', 'Alexandria'], ['g3GchTSmCgR2JynsJ', 'Behira'], ['yp3atroeTwnyiBNKE', 'El Kalioubia'], ['6ExcoGbpYHnggP8JD', 'Sharqia'], ['RrDhS8YYsXAwZ9Zfo', 'Dakahlia'], ['K3RwC677J8kJytdZD', 'Gharbia'], ['ruBSjGBDX9wpRa3cc', 'Monufia'], ['ByP7rFCjL6XzF6j4S', 'Kafr Alsheikh'], ['qoZvYcZ8Cqji4pGp5', 'Damietta'], ['PJqNriLtFtx2cfkKP', 'Ismailia'], ['PickurJ5uJZ9rDTHW', 'Suez'], ['skFtf6ZmKo8kBEBDK', 'Port Said'], ['BW5MiNxEirB7tuz2y', 'Fayoum'], ['LzbbvTzZ7D2CgE2PL', 'Bani Suif'], ['si6eLnKjXqTFTMBj9', 'Menya'], ['7mDPAohM3ArSZmWTm', 'Assuit'], ['n3EENg2adhuR9xBZK', 'Sohag'], ['vfTHTes3uGjAszgtg', 'Qena'], ['wgYEdH2WMzxGE2Ztp', 'Luxor'], ['kLvZ5JY6LJPL5chzN', 'Aswan'], ['r5TscLCNSjR2GimxQ', 'Red Sea'], ['KBpGiRZJMIx', 'Matrouh'], ['w4yDVHVJWqa4HpbzA', 'New Valley'], ['ZuCaDAVQlPT', 'North Sinai'], ['nG_c44vHQht', 'South Sinai'], ['2hGtNLfRgqGrJjnW9', 'North Coast']];
const SIZES = { SMALL: 'صغير', MEDIUM: 'متوسط', LARGE: 'كبير', 'Light Bulky': 'شحنة كبيرة', 'Heavy Bulky': 'شحنة ضخمة' };
const SAY = { 10: 'اتسجلت، مستنية المندوب', 11: 'اتسجلت، مستنية المندوب', 20: 'المندوب جاي يستلمها', 21: 'المندوب استلمها منك', 24: 'في مخزن بوسطة', 25: 'اتجهزت عند بوسطة', 30: 'في الطريق بين المخازن', 41: 'مع المندوب للعميل', 45: 'اتسلّمت للعميل', 46: 'رجعت لك', 47: 'فيها مشكلة، راجعها في لوحة بوسطة', 48: 'اتلغت', 49: 'اتلغت', 60: 'رجعت المخزن', 100: 'ضاعت، كلّم بوسطة', 101: 'اتكسرت، كلّم بوسطة', 102: 'بوسطة بتحقق فيها', 103: 'مستنية رد منك في لوحة بوسطة', 104: 'اتأرشفت', 105: 'متوقفة، راجعها في لوحة بوسطة' };
const END = [45, 46, 48, 49, 60, 100, 101, 104], BAD = [46, 47, 100, 101, 103, 105], TN = /^\d{4,15}$/;
const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n);
module.exports = orders => {
  let K = '', K_T = 0;
  async function key() {
    if (K_T && Date.now() - K_T < 60000) return K;
    const v = String((((await orders.api('/values/' + encodeURIComponent('إعدادات خاصة!B9'))).values || [])[0] || [])[0] || '').trim();
    K = /^[\x21-\x7e]{16,600}$/.test(v) ? v : ''; K_T = Date.now(); return K;
  }
  async function call(method, path, body, open) {
    const h = { accept: 'application/json' }; if (!open) { const k = await key(); if (!k) { const e = new Error('nokey'); throw e; } h.authorization = k; } if (body) h['content-type'] = 'application/json';
    const r = await fetch(API + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) }), x = await r.text(); let j = null; try { j = JSON.parse(x); } catch (e) {}
    if (!r.ok || (j && j.success === false)) { const e = new Error('bosta ' + r.status); e.status = r.status; e.code = j && j.errorCode; e.say = clean(j && (Array.isArray(j.message) ? j.message.join(' ') : j.message), 200); throw e; }
    return j == null ? x : j;
  }
  // the areas of a governorate, kept a day
  const D = {};
  async function districts(i) {
    const c = CITY[i]; if (!c) return []; if (D[i] && Date.now() - D[i].t < 864e5) return D[i].l;
    const j = await call('GET', '/cities/' + encodeURIComponent(c[0]) + '/districts', null, true), a = Array.isArray(j.data) ? j.data : (j.data || {}).list || [];
    const l = a.filter(x => x && x.districtId && x.dropOffAvailability !== false).map(x => ({ id: String(x.districtId), n: clean(x.districtOtherName || x.districtName, 80), z: clean(x.zoneOtherName || x.zoneName, 80) }));
    if (l.length) D[i] = { t: Date.now(), l }; return l;
  }
  // his pickup places (warehouses), as they are written at Bosta: he adds or changes them in Bosta's dashboard
  async function places() {
    const j = await call('GET', '/pickup-locations'), l = Array.isArray(j.data) ? j.data : (j.data || {}).list || [];
    return l.filter(x => x && x._id).map(x => { const a = x.address || {}, c = x.contactPerson || {}; return { id: String(x._id), n: clean(x.locationName, 60) || 'عنوان', a: clean([(a.city || {}).name, (a.district || {}).name || a.district || a.districtName, a.firstLine].filter(v => typeof v === 'string' && v).join('، '), 160), who: clean(c.name, 60), tel: clean(c.phone, 30), def: !!x.isDefault }; });
  }
  // ---- the log, one shared read
  let LG = null, LG_T = 0, LG_P = null;
  function log(max) {
    if (LG && Date.now() - LG_T < max) return Promise.resolve(LG); if (max && LG_P) return LG_P;
    const p = orders.api('/values/' + encodeURIComponent(TAB + '!A2:K3000') + '?valueRenderOption=UNFORMATTED_VALUE').then(j => {
      LG = (j.values || []).map((r, i) => ({ row: i + 2, at: String(r[0] || ''), no: String(r[1] || ''), tn: String(r[2] || ''), st: String(r[3] || ''), cod: Number(r[4]) || 0, size: String(r[5] || ''), code: Number(r[8]) || 0, seen: Number(r[9]) || 0, place: String(r[10] || '') })).filter(x => TN.test(x.tn)); LG_T = Date.now(); return LG;
    }).finally(() => { if (LG_P === p) LG_P = null; }); if (max) LG_P = p; return p;
  }
  const drop = () => { LG_T = 0; LG_P = null; };
  const show = x => ({ tn: x.tn, st: SAY[x.code] || x.st, code: x.code, cod: x.cod, size: x.size, place: x.place, at: x.at, end: END.includes(x.code), bad: BAD.includes(x.code) });
  async function of(no, max) { return (await log(max == null ? 60000 : max)).filter(x => x.no === no).map(show); }
  async function byOrder() { const m = {}; try { (await log(60000)).forEach(x => (m[x.no] = m[x.no] || []).push(show(x))); } catch (e) { console.error('bosta list', e.message); } return m; }
  // what the customer may see: number and stage, never the amount
  async function track(no) { try { return (await of(no)).filter(x => ![48, 49, 104].includes(x.code)).map(x => ({ tn: x.tn, code: x.code })); } catch (e) { console.error('bosta track', e.message); return []; } }
  const now = () => new Date().toLocaleString('en-GB', { timeZone: 'Africa/Cairo', hour12: false }).replace(',', '').slice(0, 16);
  // → {tn} or {err, say}. The same press twice carries the same unique reference, so Bosta itself refuses the second one
  async function send(o, f) {
    const c = CITY[f.gov], dist = c && (await districts(f.gov)).find(x => x.id === f.dist), phone = orders.phone(clean(f.phone, 30)), name = clean(f.name, 80), line = clean(f.addr, 300), cod = Math.round(Number(f.cod)), val = Math.round(Number(f.val)), n = Math.round(Number(f.n));
    if (!c || !dist) return { err: 'area' }; if (!/^01\d{9}$/.test(phone)) return { err: 'phone' }; if (!name) return { err: 'name' }; if (line.length <= 5) return { err: 'addr' };
    if (!Object.prototype.hasOwnProperty.call(SIZES, f.size)) return { err: 'size' }; if (!(cod >= 0) || cod > 30000) return { err: 'cod' }; if (!(val > 0) || val > 1e6) return { err: 'val' }; if (!(n >= 1 && n <= 999)) return { err: 'n' };
    const pl = f.place ? (await places()).find(x => x.id === String(f.place)) : null; if (f.place && !pl) return { err: 'place' };
    const old = (await log(0)).filter(x => x.no === o.no), seq = old.length + 1; if (Number(f.seq) !== seq) return { err: 'again' };
    const bulky = / Bulky$/.test(f.size), ref = o.no + '-' + seq, sp = name.indexOf(' ');
    const body = {
      type: 10, specs: { size: f.size, packageType: bulky ? f.size : 'Parcel', packageDetails: { itemsCount: n, description: clean(f.desc, 200) || 'أدوات كهربائية' } }, goodsInfo: { amount: val }, cod, notes: clean(f.notes, 200),
      dropOffAddress: { city: c[1], cityId: c[0], districtId: dist.id, firstLine: line }, allowToOpenPackage: false, businessReference: o.no, uniqueBusinessReference: ref,
      receiver: { firstName: sp > 0 ? name.slice(0, sp) : name, lastName: sp > 0 ? name.slice(sp + 1) : '-', fullName: name, phone }, webhookUrl: HOOK };
    if (pl) body.businessLocationId = pl.id; const j = await call('POST', '/deliveries?apiVersion=1', body);
    const d = j.data || {}, tn = String(d.trackingNumber || ''); if (!TN.test(tn)) { console.error('bosta no number', ref); return { err: 'nonumber' }; }
    const code = Number((d.state || {}).code) || 10; let saved = true;
    const V = v => ({ userEnteredValue: typeof v === 'number' ? { numberValue: v } : { stringValue: String(v) } });
    // the tracking number and the order number go in as text
    try { await orders.api(':batchUpdate', { method: 'POST', body: JSON.stringify({ requests: [{ appendCells: { sheetId: GID, rows: [{ values: [V(now()), V(o.no), V(tn), V(SAY[code] || ''), V(cod), V(SIZES[f.size]), V(dist.n), V(now()), V(code), V(Date.now()), V(pl ? pl.n : '')] }], fields: 'userEnteredValue' } }] }) }); } catch (e) { saved = false; console.error('bosta log', tn, e.message); }
    drop(); return { tn, saved };
  }
  // the waybill as a PDF in base64
  async function awb(tn, a6) {
    const j = await call('POST', '/deliveries/mass-awb', { trackingNumbers: tn, requestedAwbType: a6 ? 'A6' : 'A4', lang: 'ar' });
    let x = typeof j === 'string' ? j : typeof j.data === 'string' ? j.data : (j.data || {}).data || (j.data || {}).pdf || ''; x = String(x).replace(/^"|"$/g, '').replace(/^data:[^,]*,/, '').replace(/\s+/g, '');
    if (x.slice(0, 4) === '%PDF') x = Buffer.from(x, 'latin1').toString('base64'); if (x.slice(0, 5) !== 'JVBER') throw new Error('bosta awb'); return x;
  }
  // asks Bosta where a shipment of ours is and writes it. → null when it is not ours, else {no, tn, code, was, cod, back}
  async function refresh(tn) {
    if (!TN.test(tn)) return null; const x = (await log(5000)).find(y => y.tn === tn) || (await log(0)).find(y => y.tn === tn); if (!x) return null;
    const d = (await call('GET', '/deliveries/business/' + tn)).data || {}, code = Number((d.state || {}).code) || 0; if (!code || String(d.trackingNumber || tn) !== tn) return null;
    const st = SAY[code] || clean((d.state || {}).value, 60);
    await orders.api('/values:batchUpdate', { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data: [{ range: TAB + '!D' + x.row, values: [[st]] }, { range: TAB + '!H' + x.row + ':J' + x.row, values: [[now(), code, Date.now()]] }] }) });
    drop(); const t = Number((d.type || {}).code || d.type) || 10; return { no: x.no, tn, code, was: x.code, st, cod: x.cod, back: t !== 10 };
  }
  // shipments still on the way that nobody asked about for two hours, oldest look first
  async function stale() { return (await log(5000)).filter(x => !END.includes(x.code) && Date.now() - x.seen > 72e5).sort((a, b) => a.seen - b.seen).slice(0, 4).map(x => x.tn); }
  async function check() {
    K_T = 0; const out = { key: false, place: false }; if (!await key()) return out;
    try { const j = await call('GET', '/pickup-locations'), l = (j.data || {}).list || j.data || []; out.key = true; out.place = Array.isArray(l) && l.some(x => x && x.isDefault) || (Array.isArray(l) && l.length > 0); } catch (e) { out.err = e.message; }
    return out;
  }
  return { CITY, SIZES, END, BAD, key, districts, places, of, byOrder, track, send, awb, refresh, stale, check, TN };
};
