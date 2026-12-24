// Orders book: every shop order becomes a row in Ahmed's PRIVATE sheet «طلبات سولفيتا (خاص)» (never the shop sheet, which anyone
// with the link can read). He changes «الحالة» there; the customer's order page shows that status and nothing else.
const crypto = require('crypto');
const BOOK = process.env.ORDERS_SHEET || '1NYqJ6bPDof_Fdfd0GU8FCJMIFMEEoHCvOBYs_pCKOpM', TAB = 'الطلبات', GID = 0;
const STATES = ['جديد', 'اتأكد', 'بيتجهز', 'خرج للتوصيل', 'اتسلّم', 'اتلغى'];
const NO = /^SOL-\d{6}-\d{6}$/;
let TOK = null, TOK_T = 0, ROWS = null, ROWS_T = 0;

async function token() {
  if (TOK && Date.now() - TOK_T < 2400000) return TOK;
  const sa = JSON.parse(process.env.GOOGLE_SA_JSON), now = Math.floor(Date.now() / 1000), b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const h = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/spreadsheets', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3000 });
  const sig = crypto.createSign('RSA-SHA256').update(h).sign(sa.private_key).toString('base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + h + '.' + sig });
  const j = await r.json(); if (!j.access_token) throw new Error('auth'); TOK = j.access_token; TOK_T = Date.now(); return TOK;
}
async function api(path, opt) {
  const r = await fetch('https://sheets.googleapis.com/v4/spreadsheets/' + BOOK + path, Object.assign({ headers: { authorization: 'Bearer ' + await token(), 'content-type': 'application/json' } }, opt));
  const j = await r.json(); if (!r.ok) throw new Error('sheets ' + r.status + ' ' + ((j.error || {}).status || '')); return j;
}
async function rows(fresh) {
  if (!fresh && ROWS && Date.now() - ROWS_T < 15000) return ROWS;
  const v = (await api('/values/' + encodeURIComponent(TAB + '!A2:C5000'))).values || []; ROWS = {}; ROWS_T = Date.now();
  v.forEach(r => { if (NO.test(r[0] || '')) ROWS[r[0]] = String(r[2] || '').trim(); }); return ROWS;
}
// newest order on top; plain strings only, so nothing a customer types can run as a formula
async function add(o) {
  if (!NO.test(o.no)) throw new Error('bad_no');
  if ((await rows(true))[o.no] != null) return 'exists';
  const s = v => ({ userEnteredValue: { stringValue: String(v == null ? '' : v) } });
  const when = new Date().toLocaleString('en-GB', { timeZone: 'Africa/Cairo', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '');
  const cells = [s(o.no), s(when), s(STATES[0]), s(o.name), s(o.phone), s(o.addr), { userEnteredValue: { numberValue: Number(o.total) || 0 } }, s(o.items.map(i => i.qty + ' × ' + i.name).join('\n')), s(o.pay), s(o.note), s(o.wa), s(o.link), s(''), s(o.email)];
  await api(':batchUpdate', { method: 'POST', body: JSON.stringify({ requests: [
    { insertDimension: { range: { sheetId: GID, dimension: 'ROWS', startIndex: 1, endIndex: 2 }, inheritFromBefore: false } },
    { updateCells: { start: { sheetId: GID, rowIndex: 1, columnIndex: 0 }, rows: [{ values: cells }], fields: 'userEnteredValue' } },
    { setDataValidation: { range: { sheetId: GID, startRowIndex: 1, endRowIndex: 2, startColumnIndex: 2, endColumnIndex: 3 }, rule: { condition: { type: 'ONE_OF_LIST', values: STATES.map(x => ({ userEnteredValue: x })) }, strict: true, showCustomUi: true } } }
  ] }) });
  ROWS = null; return 'added';
}
// 0..4 = step, -1 = cancelled, null = not in the book
async function track(no) { if (!NO.test(no)) return null; const v = (await rows())[no]; if (v == null) return null; const i = STATES.indexOf(v); return i === 5 ? -1 : Math.max(0, i); }
// the short link /o/<date>-<time>-<key>: total and invoice link of one order, only when the key matches (no name, phone or address leaves the sheet)
async function open(id) {
  const m = /^(\d{6}-\d{6})-([a-z0-9]{6})$/.exec(id); if (!m) return null;
  const q = ['A2:A5000', 'G2:G5000', 'L2:L5000'].map(x => 'ranges=' + encodeURIComponent(TAB + '!' + x)).join('&');
  const v = (await api('/values:batchGet?valueRenderOption=UNFORMATTED_VALUE&' + q)).valueRanges.map(x => x.values || []);
  const i = v[0].findIndex(r => r[0] === 'SOL-' + m[1]); if (i < 0) return null;
  const link = String((v[2][i] || [])[0] || ''); if (!/^https:\/\/www\.solvitaengineering\.com\/#order\/[^\s"<>]+$/.test(link) || !link.endsWith('/' + m[2])) return null;
  return { no: 'SOL-' + m[1], total: Number((v[1][i] || [])[0]) || 0, n: (link.split('/')[7] || '').split(',').length, hash: link.slice(link.indexOf('#')) };
}
module.exports = { add, track, open, NO };
