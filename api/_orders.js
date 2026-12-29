// Orders book: every shop order becomes a row in Ahmed's PRIVATE sheet «طلبات سولفيتا (خاص)» (never the shop sheet, which anyone
// with the link can read). He changes «الحالة» there; the customer's order page shows that status and nothing else.
const crypto = require('crypto');
const BOOK = process.env.ORDERS_SHEET || '1NYqJ6bPDof_Fdfd0GU8FCJMIFMEEoHCvOBYs_pCKOpM', TAB = 'الطلبات', GID = 0;
const STATES = ['جديد', 'اتأكد', 'بيتجهز', 'خرج للتوصيل', 'اتسلّم', 'اتلغى'];
const NO = /^SOL-\d{6}-\d{6}$/;
let TOK = null, TOK_T = 0;

async function token() {
  if (TOK && Date.now() - TOK_T < 2400000) return TOK;
  const sa = JSON.parse(process.env.GOOGLE_SA_JSON), now = Math.floor(Date.now() / 1000), b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const h = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/spreadsheets', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3000 });
  const sig = crypto.createSign('RSA-SHA256').update(h).sign(sa.private_key).toString('base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + h + '.' + sig });
  const j = await r.json(); if (!j.access_token) throw new Error('auth'); TOK = j.access_token; TOK_T = Date.now(); return TOK;
}
// Google allows 60 reads a minute: a refused call (429) or a passing Google error on a read is tried again after a short wait, so an order or a page never fails for it
async function api(path, opt, n = 0) {
  const r = await fetch('https://sheets.googleapis.com/v4/spreadsheets/' + BOOK + path, Object.assign({ headers: { authorization: 'Bearer ' + await token(), 'content-type': 'application/json' } }, opt));
  const j = await r.json(); if (n < 4 && (r.status === 429 || (r.status >= 500 && !opt))) { await new Promise(ok => setTimeout(ok, module.exports.WAIT * 2 ** n + Math.random() * 400)); return api(path, opt, n + 1); }
  if (!r.ok) throw new Error('sheets ' + r.status + ' ' + ((j.error || {}).status || '')); return j;
}
// a money cell as Ahmed may type it: 5000, «5,000», «٥٠٠٠ ج.م». Anything unreadable = 0, so the site never shows a payment that is not there
const money = v => { const n = typeof v === 'number' ? v : parseFloat(west(v)); return n > 0 && isFinite(n) ? Math.round(n * 100) / 100 : 0; };
// ONE picture of «الطلبات» for every question asked within a few seconds: opening pages must not use up Google's 60 reads a minute.
// If Google refuses a new one, the last picture (up to 15 minutes old) is better than an error page
let SN = null, SN_T = 0, SN_P = null, SN_G = 0;
const drop = () => { SN_T = 0; SN_G++; SN_P = null; };
async function snap(max) {
  if (SN && Date.now() - SN_T < max) return SN; if (max && SN_P) return SN_P;
  const g = SN_G, p = (async () => {
    try {
      const [v, b] = (await api('/values:batchGet?valueRenderOption=UNFORMATTED_VALUE&' + ['A2:S5000', 'X2:AD5000'].map(x => 'ranges=' + encodeURIComponent(TAB + '!' + x)).join('&'), undefined, max && SN ? 4 : 0)).valueRanges.map(x => x.values || []), m = {};
      v.forEach((r, i) => { if (!NO.test(r[0] || '')) return; const k = (b || [])[i] || []; m[r[0]] = { r, st: String(r[2] || '').trim(), disc: Number(r[16]) || 0, mail: /^الفاتورة اتبعتت (للاتنين|للعميل)/.test(String(r[17] || '')), key: (/\/([a-z0-9]{6}|[a-z0-9]{8})$/.exec(String(r[14] || '')) || [])[1] || '', total: money(r[6]), paid: money(r[18]), back: money(k[0]), backAt: String(k[1] || ''), sent: money(k[2]), last: String(k[3] || ''), seen: String(k[4] || ''), said: String(k[5] || ''), tech: String(k[6] || '').trim().slice(0, 40) }; });
      const at = Date.now(); if (g === SN_G) { SN = m; SN_T = at; SN.at = at; } return m;
    } catch (e) { if (max && SN && Date.now() - SN.at < 9e5) { console.error('snap', e.message); return SN; } throw e; } finally { if (SN_P === p) SN_P = null; }
  })(); if (max) SN_P = p; return p;
}
const rows = fresh => snap(fresh ? 0 : 12000);
// «الطلبات» = one thin line per order; «الأصناف» (DET) = one block per order, its products grouped by shop section. Newest first in both.
// Everything a customer types goes in as plain text, so nothing can run as a formula; the only formula is the jump link, built from the checked order number.
// ---- discount codes: Ahmed's private tab «أكواد الخصم». الكود | الخصم (10% or 200) | أقل طلب | أقصى خصم | ينتهي يوم | أقصى عدد مرات | شغال | اتستخدم كام مرة
const CGID = 78, CTAB = 'أكواد الخصم';
let CODES = null, CODES_T = 0;
const west = v => String(v == null ? '' : v).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٪/g, '%').replace(/[٬,]/g, '').replace(/٫/g, '.').trim();
const normCode = c => west(c).replace(/\s+/g, '').toUpperCase().slice(0, 30);
const blank = v => v == null || String(v).trim() === '';
async function codes(fresh) {
  if (!fresh && CODES && Date.now() - CODES_T < 20000) return CODES;
  const v = (await api('/values/' + encodeURIComponent(CTAB + '!A2:H300') + '?valueRenderOption=UNFORMATTED_VALUE')).values || [], today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
  CODES = v.map((r, i) => {
    const raw = west(r[1]), n = parseFloat(raw.replace(/[%\s\u200e\u200f]/g, '')), /* «10%» and «%10» are the same */ pct = /%/.test(raw) || (typeof r[1] === 'number' && r[1] < 1), val = typeof r[1] === 'number' && r[1] < 1 ? r[1] * 100 : n, num = x => blank(x) ? 0 : parseFloat(west(x));
    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(west(r[4])), end = blank(r[4]) ? '' : typeof r[4] === 'number' ? new Date(Date.UTC(1899, 11, 30) + r[4] * 864e5).toISOString().slice(0, 10) : m ? m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0') : '0';
    const c = { row: i + 1, code: normCode(r[0]), pct, val, min: num(r[2]), cap: num(r[3]), max: num(r[5]), used: Number(r[7]) || 0 };
    // anything unreadable in the row switches the code off instead of giving a wrong discount
    c.why = !/^(نعم|yes|true)$/i.test(String(r[6]).trim()) || !(val > 0) || (pct && val > 100) || [c.min, c.cap, c.max].some(isNaN) || end === '0' ? 'off' : end && end < today ? 'end' : !blank(r[5]) && c.used >= c.max ? 'full' : '';
    return c;
  }).filter(c => c.code); CODES_T = Date.now(); return CODES;
}
const discOf = (c, sum) => sum < c.min ? 0 : Math.min(sum, Math.round(c.cap ? Math.min(c.cap, c.pct ? sum * c.val / 100 : c.val) : c.pct ? sum * c.val / 100 : c.val));
// dashes, dots and spaces do not matter: «solvita pro», «SOLVITA–PRO» and «SOLVITA-PRO» are one code
const bareCode = c => normCode(c).replace(/[^\p{L}\p{N}]/gu, '');
async function coupon(code, fresh) { const k = bareCode(code), l = k ? (await codes(fresh)).filter(c => bareCode(c.code) === k) : []; return l.find(c => c.code === normCode(code)) || l[0] || null; }
async function anyCode() { try { return (await codes()).some(c => !c.why); } catch (e) { return false; } }
// ---- mail through Ahmed's own Gmail: a small Apps Script inside this private sheet (tools/mail-script.gs). Its address and password are in the tab «إعدادات خاصة», B2 and B3; B4 = Resend key (sends from the shop's own domain, used first when it is there)
let MB = null, MB_T = 0;
async function mailer() {
  if (MB_T && Date.now() - MB_T < 60000) return MB;
  try { const v = (await api('/values/' + encodeURIComponent('إعدادات خاصة!B2:B4'))).values || [], url = String((v[0] || [])[0] || '').trim(), key = String((v[1] || [])[0] || '').trim(); const rs = String((v[2] || [])[0] || '').trim(); MB = { url: /^https:\/\/script\.google\.com\/macros\/s\/[\w-]{20,}\/exec$/.test(url) && key.length > 20 ? url : '', key, rs: /^re_\w{15,}$/.test(rs) ? rs : '' }; if (!MB.url && !MB.rs) MB = null; } catch (e) { console.error('mailer', e.message); MB = null; }
  MB_T = Date.now(); return MB;
}
// where Ahmed's own copies go: private sheet, «إعدادات خاصة» B8 (one address or more, with commas); empty = the Vercel variable, then the shop's mail
let OW = null, OW_T = 0;
async function owners() {
  if (OW && Date.now() - OW_T < 60000) return OW; let v = '';
  try { v = String((((await api('/values/' + encodeURIComponent('إعدادات خاصة!B8'))).values || [])[0] || [])[0] || ''); } catch (e) { console.error('owners', e.message); }
  const l = v.split(/[,،;\s]+/).filter(x => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(x)).slice(0, 3); OW = l.length ? l : [process.env.OWNER_EMAIL || 'solvitaengineering@gmail.com']; OW_T = Date.now(); return OW;
}
const DET = 77, DTAB = 'الأصناف';
const rgb = h => ({ red: parseInt(h.slice(0, 2), 16) / 255, green: parseInt(h.slice(2, 4), 16) / 255, blue: parseInt(h.slice(4, 6), 16) / 255 });
const S = v => ({ userEnteredValue: { stringValue: String(v == null ? '' : v) } }), N = v => ({ userEnteredValue: { numberValue: Number(v) || 0 } });
const jump = (gid, tab, col, no, label, span) => { const m = 'MATCH("' + no + '",\'' + tab + "'!" + col + ':' + col + ',0)'; return { userEnteredValue: { formulaValue: '=IFERROR(HYPERLINK("#gid=' + gid + '&range=A"&' + m + '&":' + (span ? 'D"&(' + m + '+' + span + ')' : 'N"&' + m) + ',"' + label + '"),"' + label + '")' } }; };
const phone = p => { const d = String(p || '').replace(/\D/g, ''), k = (d.match(/^(?:0020|20|0)?(1\d{9})$/) || [])[1]; return k ? '0' + k : String(p || ''); };
const nItems = n => n === 1 ? 'صنف واحد' : n === 2 ? 'صنفين' : n + (n <= 10 ? ' أصناف' : ' صنف');
function sections(items) { const m = new Map(); items.forEach(i => { const k = i.sec || 'أصناف تانية'; if (!m.has(k)) m.set(k, []); m.get(k).push(i); }); return [...m]; }
function detail(o) {
  const secs = sections(o.items), rows = [], fmt = [], money = { type: 'NUMBER', pattern: '#,##0 "ج.م"' };
  const put = (cells, bg, fg, bold, size, h) => { rows.push({ values: cells.concat(S(''), S(''), S(''), S(''), S('')).slice(0, 5) }); fmt.push([bg, fg, bold, size, h]); };
  put([S('طلب ' + o.no + (o.name ? '  ·  ' + o.name : '')), S(''), S(''), jump(0, TAB, 'A', o.no, 'رجوع للطلبات'), S(o.no)], '0b1b33', 'f5cd5b', true, 12, 38);
  secs.forEach(([k, l]) => {
    put([S(k), S(nItems(l.length)), S(''), N(l.reduce((t, i) => t + i.qty * i.price, 0))], 'f7e7c1', '14213a', true, 11, 30);
    l.forEach(i => put([S(i.name), N(i.qty), N(i.price), N(i.qty * i.price)], 'ffffff', '14213a', false, 10, 28));
  });
  if (o.disc) put([S('خصم' + (o.pct ? ' ' + o.pct + '%' : '') + (o.code ? ' بكود ' + o.code : '')), S(''), S(''), N(-o.disc)], 'e3f3e6', '1b6b3a', true, 11, 30);
  if (o.vat) put([S('ضريبة القيمة المضافة 14%'), S(''), S(''), N(o.vat)], 'eef3fb', '14213a', true, 11, 30);
  put([S('الإجمالي'), S(''), S(''), N(o.total)], 'e8edf5', '0b1b33', true, 12, 34); put([], 'ffffff', '14213a', false, 10, 22);
  const n = rows.length, line = { style: 'SOLID', colorStyle: { rgbColor: rgb('e3e8f0') } }, R = (i, c0, c1) => ({ sheetId: DET, startRowIndex: 1 + i, endRowIndex: 2 + i, startColumnIndex: c0, endColumnIndex: c1 });
  const q = [{ insertDimension: { range: { sheetId: DET, dimension: 'ROWS', startIndex: 1, endIndex: 1 + n }, inheritFromBefore: false } }, { updateCells: { start: { sheetId: DET, rowIndex: 1, columnIndex: 0 }, rows, fields: 'userEnteredValue' } }];
  fmt.forEach(([bg, fg, bold, size, h], i) => {
    q.push({ repeatCell: { range: R(i, 0, 5), cell: { userEnteredFormat: { backgroundColorStyle: { rgbColor: rgb(bg) }, textFormat: { foregroundColorStyle: { rgbColor: rgb(fg) }, bold, fontSize: size }, verticalAlignment: 'MIDDLE', wrapStrategy: 'WRAP', padding: { left: 10, right: 10 } } }, fields: 'userEnteredFormat(backgroundColorStyle,textFormat,verticalAlignment,wrapStrategy,padding)' } },
      { repeatCell: { range: R(i, 1, 4), cell: { userEnteredFormat: { horizontalAlignment: 'CENTER', numberFormat: { type: 'NUMBER', pattern: '#,##0' } } }, fields: 'userEnteredFormat(horizontalAlignment,numberFormat)' } },
      { repeatCell: { range: R(i, 2, 4), cell: { userEnteredFormat: { numberFormat: money } }, fields: 'userEnteredFormat.numberFormat' } },
      { updateDimensionProperties: { range: { sheetId: DET, dimension: 'ROWS', startIndex: 1 + i, endIndex: 2 + i }, properties: { pixelSize: h }, fields: 'pixelSize' } });
  });
  q.push({ updateBorders: { range: { sheetId: DET, startRowIndex: 1, endRowIndex: n, startColumnIndex: 0, endColumnIndex: 4 }, bottom: line, innerHorizontal: line } });
  return { q, last: n - 2 };
}
// the cells of one order line from column `c` on; rowIndex counts from 0
function place(row, o, last) {
  const at = (c, values, fields) => ({ updateCells: { start: { sheetId: GID, rowIndex: row, columnIndex: c }, rows: [{ values }], fields } });
  const lk = (label, uri) => uri ? { userEnteredValue: { stringValue: label }, userEnteredFormat: { textFormat: { link: { uri }, underline: true, foregroundColorStyle: { rgbColor: rgb('1155cc') } } } } : S('');
  const short = /\/([a-z0-9]{6}|[a-z0-9]{8})$/.exec(o.link || ''), url = short ? 'https://www.solvitaengineering.com/o/' + (short[1].length === 6 ? o.no.slice(4) + '-' : '') + short[1] : o.link;
  return [at(7, [last ? jump(DET, DTAB, 'E', o.no, nItems(o.items.length), last) : S(o.items.map(i => i.qty + ' × ' + i.name).join('\n'))], 'userEnteredValue'),
    at(10, [lk('كلّم العميل', o.wa), lk('افتح الفاتورة', url)], 'userEnteredValue,userEnteredFormat.textFormat.link,userEnteredFormat.textFormat.underline,userEnteredFormat.textFormat.foregroundColorStyle'), at(14, [S(o.link)], 'userEnteredValue')];
}
// Ahmed formats «الطلبات» himself (font, size, borders): a new line takes the look of the line under it, so set no sizes or heights here
async function add(o) {
  if (!NO.test(o.no)) throw new Error('bad_no');
  if ((await rows(true))[o.no] != null) return 'exists';
  // the discount is worked out here from the private tab, never taken from the page
  let cp = null, note = ''; o.disc = 0;
  const ship = o.items.filter(i => i.ship).reduce((t, i) => t + i.qty * i.price, 0); // a discount code never cuts the delivery
  if (o.code) {
    try { cp = await coupon(o.code, true); } catch (e) { console.error('code', e.message); }
    if (cp && !cp.why) { o.code = cp.code; o.disc = discOf(cp, o.total - ship); o.pct = cp.pct ? +cp.val.toFixed(2) : 0; }
    if (!o.disc) { note = 'العميل كتب كود «' + normCode(o.code) + '» وماتطبقش وقت تسجيل الطلب'; o.code = ''; cp = null; }
    o.total -= o.disc;
  }
  const when = new Date().toLocaleString('en-GB', { timeZone: 'Africa/Cairo', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '');
  const cells = [S(o.no), S(when), S(STATES[0]), S(o.name), S(phone(o.phone)), S(o.addr), N(o.total), S(''), S(o.pay), S(o.note), S(''), S(''), S(note), S(o.email)];
  const line = last => [
    { insertDimension: { range: { sheetId: GID, dimension: 'ROWS', startIndex: 1, endIndex: 2 }, inheritFromBefore: false } },
    { updateCells: { start: { sheetId: GID, rowIndex: 1, columnIndex: 0 }, rows: [{ values: cells }], fields: 'userEnteredValue' } },
    { setDataValidation: { range: { sheetId: GID, startRowIndex: 1, endRowIndex: 2, startColumnIndex: 2, endColumnIndex: 3 }, rule: { condition: { type: 'ONE_OF_LIST', values: STATES.map(x => ({ userEnteredValue: x })) }, strict: true, showCustomUi: true } } }
  ].concat(place(1, o, last), [{ updateCells: { start: { sheetId: GID, rowIndex: 1, columnIndex: 15 }, rows: [{ values: [S(o.disc ? o.code : ''), o.disc ? N(o.disc) : S('')] }], fields: 'userEnteredValue' } }],
    cp ? [{ updateCells: { start: { sheetId: CGID, rowIndex: cp.row, columnIndex: 7 }, rows: [{ values: [N(cp.used + 1)] }], fields: 'userEnteredValue' } }] : []);
  const send = requests => api(':batchUpdate', { method: 'POST', body: JSON.stringify({ requests }) }), d = detail(o);
  // if the products tab was deleted or changed, the order is still saved, with its products written in the cell
  try { await send(d.q.concat(line(d.last))); } catch (e) { console.error('detail', e.message); await send(line(0)); }
  drop(); CODES = null; return 'added';
}
// 0..4 = step, -1 = cancelled, null = not in the book
async function track(no) { if (!NO.test(no)) return null; const v = ((await rows())[no] || {}).st; if (v == null) return null; const i = STATES.indexOf(v); return i === 5 ? -1 : Math.max(0, i); }
// the short link /o/<key> (older orders: /o/<date>-<time>-<key>): total and invoice link of one order, only when the key matches (no name, phone or address leaves the sheet)
let MISS = 0;
async function open(id) {
  const old = /^(\d{6}-\d{6})-([a-z0-9]{6})$/.exec(id); if (!old && !/^[a-z0-9]{8}$/.test(id)) return null; const key = old ? old[2] : id;
  const look = m => old ? (m['SOL-' + old[1]] || {}).key === key ? 'SOL-' + old[1] : '' : Object.keys(m).find(n => m[n].key === key) || '';
  let m = await snap(12000), no = look(m); if (!no && Date.now() - MISS > 8000) { MISS = Date.now(); m = await snap(0); no = look(m); } if (!no) return null; // a new order may be a second old; made-up links share one fresh read in 8 seconds
  const link = String(m[no].r[14] || ''); if (!/^https:\/\/www\.solvitaengineering\.com\/#order\/[^\s"<>]+$/.test(link)) return null;
  return { no, key, paid: m[no].paid + m[no].back, total: m[no].total, inv: link.split('/')[5] === 'inv', n: (link.split('/')[7] || '').split(',').length, hash: link.slice(link.indexOf('#')) };
}
// the tracking page: order number + the phone in the order. Both must match, and only the order's page address comes back (no name, phone or address)
async function find(no, ph) {
  const d = west(no).replace(/\D/g, ''), n = d.length === 12 ? 'SOL-' + d.slice(0, 6) + '-' + d.slice(6) : '', tail = p => phone(west(p)).replace(/\D/g, '').slice(-10), p = tail(ph); if (!n || p.length < 7) return null;
  const v = (await api('/values:batchGet?valueRenderOption=UNFORMATTED_VALUE&' + ['A2:A5000', 'E2:E5000', 'O2:O5000'].map(x => 'ranges=' + encodeURIComponent(TAB + '!' + x)).join('&'))).valueRanges.map(x => x.values || []);
  const i = v[0].findIndex(r => r[0] === n); if (i < 0 || tail((v[1][i] || [])[0]) !== p) return null;
  const link = String((v[2][i] || [])[0] || ''); return /^https:\/\/www\.solvitaengineering\.com\/#order\/[^\s"<>]+$/.test(link) ? link.slice(link.indexOf('#')) : null;
}
// signed-in customers: the page sends its Firebase sign-in token; Google's signature, the project, the expiry and a VERIFIED email are checked here
let CERT = null, CERT_T = 0;
async function whoIs(tok) {
  const p = String(tok || '').split('.'); if (p.length !== 3 || tok.length > 4000) return null; const J = x => JSON.parse(Buffer.from(x, 'base64url').toString('utf8'));
  let h, c; try { h = J(p[0]); c = J(p[1]); } catch (e) { return null; } if (h.alg !== 'RS256') return null;
  if (!CERT || Date.now() - CERT_T > 36e5) { CERT = await (await fetch('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com')).json(); CERT_T = Date.now(); }
  const crt = Object.prototype.hasOwnProperty.call(CERT, h.kid) ? CERT[h.kid] : null, now = Date.now() / 1000, P = 'solvita-277ec';
  if (!crt || !crypto.createVerify('RSA-SHA256').update(p[0] + '.' + p[1]).verify(crt, p[2], 'base64url')) return null;
  return c.aud === P && c.iss === 'https://securetoken.google.com/' + P && c.sub && c.exp > now && c.iat < now + 300 && c.email_verified === true && c.email ? String(c.email).toLowerCase() : null;
}
async function mine(tok) {
  const em = await whoIs(tok); if (!em) return [];
  const v = (await api('/values:batchGet?valueRenderOption=UNFORMATTED_VALUE&' + ['N2:N5000', 'O2:O5000'].map(x => 'ranges=' + encodeURIComponent(TAB + '!' + x)).join('&'))).valueRanges.map(x => x.values || []), out = [];
  v[0].forEach((r, i) => { const l = String((v[1][i] || [])[0] || ''); if (out.length < 20 && String(r[0] || '').trim().toLowerCase() === em && /^https:\/\/www\.solvitaengineering\.com\/#order\/[^\s"<>]+$/.test(l)) out.push(l.slice(l.indexOf('#'))); });
  return out;
}
// column R «آخر إيميل»: what happened to the invoice mail of this order
async function mark(no, text) {
  if (!NO.test(no)) return; const v = (await api('/values/' + encodeURIComponent(TAB + '!A1:A5000'))).values || [], i = v.findIndex(r => r[0] === no); if (i < 1) return;
  await api('/values/' + encodeURIComponent(TAB + '!R' + (i + 1)) + '?valueInputOption=RAW', { method: 'PUT', body: JSON.stringify({ values: [[text]] }) });
}
// what the customer himself says, on his page (Ahmed, 2026-12-28): AB = he checked the invoice, AC = he says he paid. Only words for Ahmed: they never touch «الحالة» or «المدفوع».
// Written once; an invoice changed afterwards clears them (saveInv), so he checks the new one
async function say(no, what, by) {
  if (!NO.test(no)) return false; const c = what === 'paid' ? 'AC' : 'AB', v = (await api('/values:batchGet?valueRenderOption=UNFORMATTED_VALUE&' + ['A1:A5000', c + '1:' + c + '5000'].map(x => 'ranges=' + encodeURIComponent(TAB + '!' + x)).join('&'))).valueRanges.map(x => x.values || []), i = v[0].findIndex(r => r[0] === no); if (i < 1) return false;
  if (String((v[1][i] || [])[0] || '')) return true;
  const t = new Date().toLocaleString('en-GB', { timeZone: 'Africa/Cairo', hour12: false, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '');
  await api('/values/' + encodeURIComponent(TAB + '!' + c + (i + 1)) + '?valueInputOption=RAW', { method: 'PUT', body: JSON.stringify({ values: [[(what === 'paid' ? 'بيقول إنه دفع' + ({ instapay: ' بإنستاباي', wallet: ' بفودافون كاش' }[by] || '') : 'اتحقق من الفاتورة') + ' ' + t]] }) }); drop(); return true;
}
// column AD: the technician who goes to a quick repair (#fix). The customer sees the name on his page, the invoice and the messages
async function setTech(no, name) {
  if (!NO.test(no)) return false; const v = (await api('/values/' + encodeURIComponent(TAB + '!A1:A5000'))).values || [], i = v.findIndex(r => r[0] === no); if (i < 1) return false;
  await api('/values/' + encodeURIComponent(TAB + '!AD' + (i + 1)) + '?valueInputOption=RAW', { method: 'PUT', body: JSON.stringify({ values: [[name]] }) }); drop(); return true;
}
async function seen(no) { return !!((await rows())[no] || {}).seen; }
async function disc(no) { return ((await rows())[no] || {}).disc || 0; }
// column S «المدفوع»: what Ahmed received. Only for a page that knows the order's secret key, an order number alone shows nothing about money
const lastOf = v => { const m = /^(\d{4}\/\d\d\/\d\d \d\d:\d\d)\|(\d+(?:\.\d+)?)$/.exec(v || ''); return m ? { payAt: m[1], payAmt: +m[2] } : {}; };
async function paid(no, key) { const r = (await rows())[no]; return r && (r.paid || r.back) && r.key && r.key === key ? Object.assign({ paid: r.paid, total: r.total }, lastOf(r.last), r.back ? { back: r.back, backAt: r.backAt } : {}) : {}; }
// one order line for the status and payment mails, read fresh (Ahmed changed it a moment ago)
async function row(no, max) { // max = how old it may be; without it, read now
  if (!NO.test(no)) return null;
  const q = (await snap(max || 0))[no]; if (!q) return null; const r = q.r;
  const k = /\/([a-z0-9]{6}|[a-z0-9]{8})$/.exec(String(r[14] || ''));
  return { no, st: String(r[2] || '').trim(), step: STATES.indexOf(String(r[2] || '').trim()), name: String(r[3] || ''), link: String(r[14] || ''), disc: money(r[16]), by: String(r[8] || ''), memo: String(r[12] || ''), total: money(r[6]), email: String(r[13] || '').trim(), paid: money(r[18]), back: q.back, backAt: q.backAt, tech: q.tech, url: k ? 'https://www.solvitaengineering.com/o/' + (k[1].length === 6 ? no.slice(4) + '-' : '') + k[1] : 'https://www.solvitaengineering.com/#track' };
}
// the owner's screen «طلبات العملاء»: every order, newest first. Only ever sent after his sign-in was checked (bossDo)
async function all() {
  const q = await snap(5000), out = [];
  for (const no in q) {
    if (!NO.test(no)) continue; const o = shown(await row(no, 6e5)), r = q[no].r, l = o.link, k = /^SOL-(\d\d)(\d\d)(\d\d)-/.exec(no), tm = /\b(\d{1,2}:\d{2})\b/.exec(String(r[1] || '')), t = typeof r[1] === 'number' ? new Date(Math.round((r[1] % 1) * 864e5)).toISOString().slice(11, 16) : tm ? tm[1] : '';
    out.push({ no, day: '20' + k[1] + '-' + k[2] + '-' + k[3], t, st: o.st, step: o.step, name: o.name, phone: phone(r[4]), addr: String(r[5] || ''), total: o.total, paid: o.paid, back: o.back || 0, by: o.by, n: String(r[7] || '').split('\n').length > 1 ? '' : String(r[7] || '').slice(0, 40), note: String(r[9] || '').slice(0, 500), memo: o.memo.slice(0, 500), mail: !!o.email, email: o.email, seen: q[no].seen, said: q[no].said, tech: q[no].tech, need: needPay(o), hash: /^https:\/\/www\.solvitaengineering\.com\/#order\/[^\s"<>]+$/.test(l) ? l.slice(l.indexOf('#')) : '' });
  }
  return out.sort((a, b) => a.no < b.no ? 1 : -1);
}
// everything about an order needs its secret key (the end of its link): order numbers can be guessed. Only the few first orders, saved before links had keys, answer without one
// the row of an order in the sheet (counting from 0) and what is written as paid, read fresh: used when an online payment arrives
async function where(no) {
  const v = (await api('/values:batchGet?valueRenderOption=UNFORMATTED_VALUE&' + ['A1:A5000', 'S1:S5000', 'X1:X5000'].map(x => 'ranges=' + encodeURIComponent(TAB + '!' + x)).join('&'))).valueRanges.map(x => x.values || []), i = v[0].findIndex(r => r[0] === no);
  return i < 1 ? null : { row: i, paid: money((v[1][i] || [])[0]), back: money(((v[2] || [])[i] || [])[0]) };
}
// Ahmed's rule (2026-12-25): nothing is prepared before it is paid. Free from it: cash on delivery, and a customer he lets pay later (the word «آجل» in «ملاحظاتك»)
const needPay = o => !!o && o.total > 0 && !(o.paid > 0) && !/استلام|بعد الشغل/.test(o.by || '') && !/(^|[\s،,.])[آأا]جل($|[\s،,.])/.test((o.memo || '') + ' ، ' + (o.by || ''));
// changes «الحالة» only if it is still what we think it is
async function setState(no, from, to) {
  if (!NO.test(no) || !STATES.includes(to)) return false; const v = (await api('/values/' + encodeURIComponent(TAB + '!A1:C5000'))).values || [], i = v.findIndex(r => r[0] === no);
  if (i < 1 || String(v[i][2] || '').trim() !== from) return false;
  await api('/values/' + encodeURIComponent(TAB + '!C' + (i + 1)) + '?valueInputOption=RAW', { method: 'PUT', body: JSON.stringify({ values: [[to]] }) }); drop(); return true;
}
// paid in full: a new order becomes «اتأكد», a confirmed one «بيتجهز». → the order as it stands now
// an unpaid order never SHOWS as being prepared or on its way, whatever the sheet says at this second: the sheet's script needs a few seconds to put it back (Ahmed, 2026-12-28)
const held = o => !!o && (o.step === 2 || o.step === 3) && !(o.back > 0) && needPay(o);
const shown = o => held(o) ? Object.assign({}, o, { st: 'اتأكد', step: 1 }) : o;
async function advance(o) { const to = { 'جديد': 'اتأكد', 'اتأكد': 'بيتجهز' }[o.st]; if (!to || (o.st === 'اتأكد' && /[\/,]fix-[a-z]/.test(o.link || '')) || !(o.total > 0) || o.paid < o.total) return o; try { if (await module.exports.setState(o.no, o.st, to)) return Object.assign({}, o, { st: to, step: STATES.indexOf(to), moved: true }); } catch (e) { console.error('advance', e.message); } return o; }
// the transfer numbers Ahmed keeps in the shop sheet, settings tab
let PT = null, PT_T = 0, COD = false;
async function payTo() {
  if (PT && Date.now() - PT_T < 300000) return PT;
  try { const r = await fetch('https://sheets.googleapis.com/v4/spreadsheets/' + SHOP + '/values/' + encodeURIComponent('settings!A1:B60'), { headers: { authorization: 'Bearer ' + await token() } }), j = await r.json(), l = [];
    if (!r.ok) throw new Error('settings ' + r.status); (j.values || []).forEach(x => { const k = String(x[0] || '').trim(), v = String(x[1] || '').trim(); if ((k === 'إنستاباي' || k === 'فودافون كاش') && v) l.push([k, v]); if (k === 'الدفع عند الاستلام') COD = /^(نعم|اه|أه|yes)$/i.test(v); }); PT = l; PT_T = Date.now(); return l;
  } catch (e) { console.error('payTo', e.message); return PT || []; }
}
// ---- the owner's own invoices (#invoice): each one is an order too, so the customer can follow it. Hidden column V keeps the invoice itself (lines, discount, tax, notes)
const r2 = n => Math.round(n * 100) / 100, KEY = /\/([a-z0-9]{6}|[a-z0-9]{8})$/;
function invSum(d) { const s = r2(d.items.reduce((t, i) => t + i.q * i.p, 0)), x = Math.max(0, Number(d.disc) || 0), disc = r2(d.dp ? s * Math.min(x, 100) / 100 : Math.min(x, s)), vat = d.vat ? r2((s - disc) * .14) : 0; return { s, disc, vat, total: r2(s - disc + vat) }; }
// → {clash} when the number belongs to another order; otherwise the state, the key and what is really written as paid
async function saveInv(o) {
  if (!NO.test(o.no) || !/^[a-z0-9]{6,8}$/.test(o.key)) throw new Error('bad_no');
  const v = (await api('/values:batchGet?valueRenderOption=UNFORMATTED_VALUE&' + ['A1:A5000', 'C1:C5000', 'O1:O5000', 'S1:S5000', 'G1:G5000'].map(x => 'ranges=' + encodeURIComponent(TAB + '!' + x)).join('&'))).valueRanges.map(x => x.values || []), i = v[0].findIndex(r => r[0] === o.no), at = c => String((v[c][i] || [])[0] == null ? '' : v[c][i][0]).trim();
  if (i > 0 && (KEY.exec(at(2)) || [])[1] !== o.key) return { clash: true };
  const m = invSum(o.data), was = i > 0 ? money((v[3][i] || [])[0]) : 0; let paid = r2(Math.max(0, o.paid || 0)), moved = false;
  // a payment that arrived while the invoice was open is never overwritten
  if (i > 0 && was !== r2(o.paid0 || 0)) { moved = paid !== was; paid = was; }
  const st0 = i > 0 ? at(1) : STATES[0], st = st0 === STATES[0] || !st0 ? (paid > 0 && paid >= m.total ? STATES[2] : STATES[1]) : st0;
  const ids = o.data.items.filter(x => x.id && x.q >= 1).map(x => encodeURIComponent(x.id) + ':' + Math.round(x.q)).join(',') || '-', json = JSON.stringify(o.data); if (json.length > 49000) throw new Error('long');
  Object.assign(o, { total: m.total, disc: m.disc, vat: m.vat, pct: o.data.dp ? Math.min(100, Number(o.data.disc) || 0) : 0, code: '', link: 'https://www.solvitaengineering.com/#order/' + o.no + '/inv/' + Math.round(m.total) + '/' + ids + '/' + o.key, items: o.data.items.map(x => ({ name: x.b, sec: x.sec, qty: x.q, price: x.p })) });
  const row = i > 0 ? i : 1, one = (c, values) => ({ updateCells: { start: { sheetId: GID, rowIndex: row, columnIndex: c }, rows: [{ values }], fields: 'userEnteredValue' } });
  const when = new Date().toLocaleString('en-GB', { timeZone: 'Africa/Cairo', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '');
  const line = last => (i > 0 ? [] : [{ insertDimension: { range: { sheetId: GID, dimension: 'ROWS', startIndex: 1, endIndex: 2 }, inheritFromBefore: false } }, one(0, [S(o.no), S(when)]), one(12, [S('فاتورة منك')]),
    { setDataValidation: { range: { sheetId: GID, startRowIndex: 1, endRowIndex: 2, startColumnIndex: 2, endColumnIndex: 3 }, rule: { condition: { type: 'ONE_OF_LIST', values: STATES.map(x => ({ userEnteredValue: x })) }, strict: true, showCustomUi: true } } }])
    .concat([one(2, [S(st), S(o.name), S(phone(o.phone)), S(o.addr), N(o.total)]), one(8, [S(o.pay)]), one(13, [S(o.email)]), one(15, [S(''), o.disc ? N(o.disc) : S('')]), one(18, [paid ? N(paid) : S('')]), one(21, [S(json), N(paid)])], i > 0 && money((v[4][i] || [])[0]) === m.total ? [] : [one(27, [S(''), S('')])], place(row, o, last));
  const send = requests => api(':batchUpdate', { method: 'POST', body: JSON.stringify({ requests }) }), d = detail(o); let old = [];
  if (i > 0) { const t = (await api('/values/' + encodeURIComponent(DTAB + '!E1:E9000'))).values || [], a = t.findIndex(r => r[0] === o.no); if (a > 0) { let b = a + 1; while (b < t.length && !(t[b] && t[b][0])) b++; if (b >= t.length) { const u = (await api('/values/' + encodeURIComponent(DTAB + '!A1:A9000'))).values || []; b = Math.max(a + 1, u.length); } old = [{ deleteDimension: { range: { sheetId: DET, dimension: 'ROWS', startIndex: a, endIndex: b } } }]; } }
  try { await send(old.concat(d.q, line(d.last))); } catch (e) { console.error('inv detail', e.message); await send(line(0)); }
  drop(); return { st, paid, moved, isNew: i < 1, before: i > 0 ? money((v[4][i] || [])[0]) : 0, total: m.total };
}
// the invoice behind an order, for a page that knows its key: lines, discount, tax and notes. No name, phone or address
async function invoiceOf(no) {
  const v = (await api('/values/' + encodeURIComponent(TAB + '!A1:A5000'))).values || [], i = v.findIndex(r => r[0] === no); if (i < 1) return null;
  try { const d = JSON.parse(String((((await api('/values/' + encodeURIComponent(TAB + '!V' + (i + 1)))).values || [])[0] || [])[0] || '')); return Array.isArray(d.items) ? d : null; } catch (e) { return null; }
}
// the owner opens an order again in the invoice editor: everything he needs, customer's data too (the caller checks who asks)
async function full(no) {
  const o = await row(no); if (!o) return null; const r = ((await api('/values:batchGet?valueRenderOption=UNFORMATTED_VALUE&' + ['A1:A5000', 'E1:F5000'].map(x => 'ranges=' + encodeURIComponent(TAB + '!' + x)).join('&'))).valueRanges.map(x => x.values || [])), i = r[0].findIndex(x => x[0] === no), c = r[1][i] || [];
  return Object.assign(o, { phone: String(c[0] || ''), addr: String(c[1] || ''), key: (KEY.exec(o.link) || [])[1] || '', data: await invoiceOf(no) });
}
// hidden column W: the amount the customer was last told we received. A balance that arrives, or money given back, is the difference from it
async function told(no, amt) {
  const v = (await api('/values:batchGet?valueRenderOption=UNFORMATTED_VALUE&' + ['A1:A5000', 'W1:W5000'].map(x => 'ranges=' + encodeURIComponent(TAB + '!' + x)).join('&'))).valueRanges.map(x => x.values || []), i = v[0].findIndex(r => r[0] === no); if (i < 1) return null;
  const was = (v[1][i] || [])[0];
  // hidden column AA = the last money that came in, for the receipt: «2026/12/28 03:10|5000»
  if (amt != null) { const more = r2(amt - (typeof was === 'number' ? was : 0)), data = [{ range: TAB + '!W' + (i + 1), values: [[r2(amt)]] }]; if (more > 0) data.push({ range: TAB + '!AA' + (i + 1), values: [[day() + ' ' + new Date().toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' }) + '|' + more]] }); await api('/values:batchUpdate', { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data }) }); drop(); } return typeof was === 'number' ? was : null;
}
// money given back is kept beside «المدفوع» (which is what we hold now): hidden column X = the sum of what went back, Y = the day; Z «استرداد للعميل» = the cell Ahmed types in
const day = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }).replace(/-/g, '/');
async function gave(no, amt) {
  const at = await where(no); if (!at) return null; const back = r2(at.back + amt), backAt = day();
  await api(':batchUpdate', { method: 'POST', body: JSON.stringify({ requests: [{ updateCells: { start: { sheetId: GID, rowIndex: at.row, columnIndex: 23 }, rows: [{ values: [N(back), S(backAt), N(back)] }], fields: 'userEnteredValue' } }] }) }); drop(); return { back, backAt };
}
// Ahmed types in Z how much he sent back in all. Nobody is asked to press anything: a formula in Y1 calls the site when Z changes, and the site reads the sheet itself (the call carries nothing to trust).
// → the refunds that are new, each written once: the number made from the row's state must be unique in the sheet, so two calls at once count one
async function refunds(only) {
  const read = async () => { const v = (await api('/values:batchGet?valueRenderOption=UNFORMATTED_VALUE&' + ['A1:A5000', 'C1:C5000', 'G1:G5000', 'R1:S5000', 'X1:Z5000'].map(x => 'ranges=' + encodeURIComponent(TAB + '!' + x)).join('&'))).valueRanges.map(x => x.values || []), at = (c, i, k) => { const x = (v[c][i] || [])[k]; return x == null ? '' : x; };
    return v[0].map((r, i) => ({ no: String(r[0] || ''), row: i, off: String(at(1, i, 0)).trim() === 'اتلغى', total: money(at(2, i, 0)), log: String(at(3, i, 0)), paid: money(at(3, i, 1)), back: money(at(4, i, 0)), raw: String(at(4, i, 2)).trim(), typed: money(at(4, i, 2)) })).filter(x => NO.test(x.no) && x.raw && Math.abs(x.typed - x.back) >= 1); };
  // on a page visit nothing new = nothing more to do; the sheet's own call looks again, his edit may be a second old
  let l = await read(); if (only && !l.length) return []; await new Promise(ok => setTimeout(ok, module.exports.PAUSE)); l = await read(); const done = []; // a few seconds to fix a wrong digit
  for (const x of l) {
    const owed = r2(x.back + (x.off ? x.paid : Math.max(0, x.paid - x.total)));
    if (!x.typed || x.typed > owed + 1) { const say = !x.typed ? 'استرداد: اكتب المبلغ أرقام بس' : owed >= 1 ? 'استرداد: المبلغ أكبر من اللي ليه عندك (' + owed.toLocaleString('en-US') + ')، مااتبعتش' : 'استرداد: مالوش مبلغ زيادة عندك. عدّل الفاتورة أو الغي الطلب الأول'; if (x.log !== say) await mark(x.no, say); continue; }
    const back = Math.abs(x.typed - owed) < 1 ? owed : x.typed, now = r2(x.paid - (back - x.back)), backAt = day(), uid = (require('crypto').createHash('sha256').update([x.no, x.back, back, x.paid, Math.floor(Date.now() / 12e4)].join('|')).digest().readUInt32BE(0) & 0x7fffffff) || 1;
    const one = (c, values) => ({ updateCells: { start: { sheetId: GID, rowIndex: x.row, columnIndex: c }, rows: [{ values }], fields: 'userEnteredValue' } });
    try { await api(':batchUpdate', { method: 'POST', body: JSON.stringify({ requests: [{ createDeveloperMetadata: { developerMetadata: { metadataId: uid, metadataKey: 'refund', metadataValue: x.no, location: { spreadsheet: true }, visibility: 'DOCUMENT' } } }, one(18, [now ? N(now) : {}]), one(22, [N(now), N(back), S(backAt), N(back)])] }) }); } catch (e) { console.error('refund', e.message); continue; }
    drop(); if (back > x.back) done.push({ no: x.no, prev: x.paid }); else await mark(x.no, 'اتعدل الاسترداد لـ ' + back.toLocaleString('en-US') + '، مااتبعتش رسالة');
  }
  return done;
}
async function setPaid(no, amt) {
  const at = await where(no); if (!at) return null; await api('/values/' + encodeURIComponent(TAB + '!S' + (at.row + 1)) + '?valueInputOption=RAW', { method: 'PUT', body: JSON.stringify({ values: [[amt > 0 ? r2(amt) : '']] }) }); drop(); return at.paid;
}
const forget = () => { drop(); };
async function knows(no, key) { if (!NO.test(no)) return false; let r = (await rows())[no]; if (!r && Date.now() - SN_T > 2000) r = (await rows(true))[no]; return !!r && r.key === key; }
// ---- paying before Ahmed confirms: is every line of the order in the shop sheet, available, and at today's price
const SHOP = '1X4tybgTtOdA-kGg8yx6ZNBifGWAkURikYz5AVCo8aAk'; let GOODS = null, GOODS_T = 0;
function parseShop(v) {
  const at = n => (v[0] || []).findIndex(x => String(x).trim() === n), c = ['الكود', 'الاسم بالعربي', 'السعر', 'متوفر', 'يظهر'].map(at), m = new Map(); if (c.some(i => i < 0)) return m;
  v.slice(1).forEach(r => {
    const id = String(r[c[0]] || '').trim(), t = String(r[c[2]] == null ? '' : r[c[2]]).replace(/,/g, '').trim(); if (!id) return;
    // the same code twice, a dollar price, no price, hidden or «متوفر» other than نعم: not payable before confirmation
    m.set(id, { name: String(r[c[1]] || '').trim(), price: /^\d+(\.\d+)?$/.test(t) ? Math.round(Number(t)) : 0, ok: !m.has(id) && String(r[c[3]] || '').trim() === 'نعم' && String(r[c[4]] || '').trim() !== 'لا' });
  }); return m;
}
async function goods(fresh) {
  if (!fresh && GOODS && Date.now() - GOODS_T < 60000) return GOODS;
  const r = await fetch('https://sheets.googleapis.com/v4/spreadsheets/' + SHOP + '/values/' + encodeURIComponent('products!A1:P6000') + '?valueRenderOption=UNFORMATTED_VALUE', { headers: { authorization: 'Bearer ' + await token() } }), j = await r.json();
  if (!r.ok) throw new Error('shop ' + r.status); GOODS = parseShop(j.values || []); GOODS_T = Date.now(); return GOODS;
}
// the product lines Ahmed sees for this order in «الأصناف»: name, quantity, price
function parseLines(v, no) { const i = v.findIndex(r => r[4] === no), out = []; if (i < 0) return out; for (let k = i + 1; k < v.length && !(v[k] && v[k][4]); k++) { const r = v[k] || []; if (typeof r[1] === 'number' && typeof r[2] === 'number') out.push({ name: String(r[0] || ''), qty: r[1], price: r[2] }); } return out; }
async function lines(no) { return parseLines((await api('/values/' + encodeURIComponent(DTAB + '!A1:E9000') + '?valueRenderOption=UNFORMATTED_VALUE')).values || [], no); }
// delivery: the shop sheet's tab «الشحن», the price of each governorate. SGOV keeps the same order as in index.html
const SGOV = ["القاهرة", "الجيزة", "الإسكندرية", "البحيرة", "القليوبية", "الشرقية", "الدقهلية", "الغربية", "المنوفية", "كفر الشيخ", "دمياط", "الإسماعيلية", "السويس", "بورسعيد", "الفيوم", "بني سويف", "المنيا", "أسيوط", "سوهاج", "قنا", "الأقصر", "أسوان", "البحر الأحمر", "مطروح", "الوادي الجديد", "شمال سيناء", "جنوب سيناء"], SHIPID = /^ship-(\d{1,2})-(\d{1,5}|x)$/; let SP = null, SP_T = 0;
async function ships(fresh) {
  if (!fresh && SP && Date.now() - SP_T < 60000) return SP;
  const r = await fetch('https://sheets.googleapis.com/v4/spreadsheets/' + SHOP + '/values/' + encodeURIComponent('الشحن!A1:B60') + '?valueRenderOption=UNFORMATTED_VALUE', { headers: { authorization: 'Bearer ' + await token() } }), j = await r.json();
  if (!r.ok) throw new Error('ship ' + r.status); const m = {}; (j.values || []).slice(1).forEach(x => { const v = west(x[1]); if (x[0] && v !== '' && isFinite(+v) && +v >= 0) m[String(x[0]).trim()] = Math.round(+v); }); SP = m; SP_T = Date.now(); return m;
}
async function payable(o, fresh) {
  const p = String(o.link || '').split('#order/')[1], a = p ? p.split('/') : []; if (a.length !== 5 || a[0] !== o.no || a[1] !== 'online') return false;
  const want = []; for (const x of a[3].split(',')) { const m = /^(.+):(\d{1,4})$/.exec(x); if (!m || !+m[2]) return false; want.push({ id: decodeURIComponent(m[1]), q: +m[2] }); }
  if (!want.length || new Set(want.map(x => x.id)).size !== want.length) return false;
  // the delivery must be on the order at the sheet's price; «بالاتفاق» waits for Ahmed
  const si = want.findIndex(x => SHIPID.test(x.id)); if (si < 0) return false; const sh = want.splice(si, 1)[0], sm = SHIPID.exec(sh.id), gv = SGOV[+sm[1]]; if (sm[2] === 'x' || sh.q !== 1 || !gv || !want.length) return false;
  const [g, l, sp] = await Promise.all([module.exports.goods(fresh), module.exports.lines(o.no), module.exports.ships(fresh)]); if (l.length !== want.length + 1 || sp[gv] !== +sm[2]) return false;
  const li = l.findIndex(y => y.name === 'الشحن - ' + gv && y.qty === 1 && y.price === sp[gv]); if (li < 0) return false; l.splice(li, 1);
  let sum = sp[gv]; for (const x of want) { const s = g.get(x.id); if (!s || !s.ok || !(s.price > 0)) return false; const i = l.findIndex(y => y.name.slice(0, 160) === s.name.slice(0, 160) && y.qty === x.q && Math.abs(y.price - s.price) <= 1); if (i < 0) return false; l.splice(i, 1); sum += s.price * x.q; }
  return Math.abs(sum - (o.disc || 0) - o.total) <= 1;
}
async function mailed(no) { return !!((await rows())[no] || {}).mail; }
// the customer went back and changed an order he had not sent yet: the earlier row is closed. Its secret key must match, and only a row still «جديد» is touched
async function replace(prev, no) {
  if (!prev || !NO.test(prev.no) || !/^[a-z0-9]{6,8}$/.test(prev.key) || prev.no === no) return;
  const v = (await api('/values:batchGet?valueRenderOption=UNFORMATTED_VALUE&' + ['A1:C5000', 'O1:O5000'].map(x => 'ranges=' + encodeURIComponent(TAB + '!' + x)).join('&'))).valueRanges.map(x => x.values || []), i = v[0].findIndex(r => r[0] === prev.no);
  if (i < 1 || String(v[0][i][2] || '').trim() !== STATES[0] || !String((v[1][i] || [])[0] || '').endsWith('/' + prev.key)) return;
  await api('/values:batchUpdate', { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data: [{ range: TAB + '!C' + (i + 1), values: [[STATES[5]]] }, { range: TAB + '!M' + (i + 1), values: [['العميل عدّل الطلب، البديل ' + no]] }] }) }); drop();
}
// did Ahmed type a refund that nobody has announced yet: costs no read of its own
async function fresh() { return Object.values(await rows()).some(r => r && r.sent && Math.abs(r.sent - r.back) >= 1); }
const codOn = async () => { await payTo(); return COD; };
module.exports = { codOn, west, say, seen, setTech, WAIT: 1500, PAUSE: 4000, fresh, refunds, gave, told, whoIs, saveInv, invoiceOf, invSum, full, setPaid, needPay, held, shown, setState, advance, payTo, owners, parseShop, parseLines, goods, lines, ships, SGOV, payable, api, token, all, where, forget, row, STATES, knows, paid, mailed, replace, find, mine, mark, mailer, add, disc, coupon, anyCode, track, open, phone, NO };
