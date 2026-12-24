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
// «الطلبات» = one thin line per order; «الأصناف» (DET) = one block per order, its products grouped by shop section. Newest first in both.
// Everything a customer types goes in as plain text, so nothing can run as a formula; the only formula is the jump link, built from the checked order number.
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
  const lk = (label, uri) => uri ? { userEnteredValue: { stringValue: label }, userEnteredFormat: { textFormat: { link: { uri }, bold: true, fontSize: 10, foregroundColorStyle: { rgbColor: rgb('1155cc') } }, horizontalAlignment: 'CENTER' } } : S('');
  const short = /\/([a-z0-9]{6})$/.exec(o.link || ''), url = short ? 'https://www.solvitaengineering.com/o/' + o.no.slice(4) + '-' + short[1] : o.link;
  return [at(7, [last ? jump(DET, DTAB, 'E', o.no, nItems(o.items.length), last) : S(o.items.map(i => i.qty + ' × ' + i.name).join('\n'))], 'userEnteredValue'),
    at(10, [lk('كلّم العميل', o.wa), lk('افتح الفاتورة', url)], 'userEnteredValue,userEnteredFormat.textFormat,userEnteredFormat.horizontalAlignment'), at(14, [S(o.link)], 'userEnteredValue')];
}
async function add(o) {
  if (!NO.test(o.no)) throw new Error('bad_no');
  if ((await rows(true))[o.no] != null) return 'exists';
  const when = new Date().toLocaleString('en-GB', { timeZone: 'Africa/Cairo', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '');
  const cells = [S(o.no), S(when), S(STATES[0]), S(o.name), S(phone(o.phone)), S(o.addr), N(o.total), S(''), S(o.pay), S(o.note), S(''), S(''), S(''), S(o.email)];
  const line = last => [
    { insertDimension: { range: { sheetId: GID, dimension: 'ROWS', startIndex: 1, endIndex: 2 }, inheritFromBefore: false } },
    { updateCells: { start: { sheetId: GID, rowIndex: 1, columnIndex: 0 }, rows: [{ values: cells }], fields: 'userEnteredValue' } },
    { updateDimensionProperties: { range: { sheetId: GID, dimension: 'ROWS', startIndex: 1, endIndex: 2 }, properties: { pixelSize: 44 }, fields: 'pixelSize' } },
    { setDataValidation: { range: { sheetId: GID, startRowIndex: 1, endRowIndex: 2, startColumnIndex: 2, endColumnIndex: 3 }, rule: { condition: { type: 'ONE_OF_LIST', values: STATES.map(x => ({ userEnteredValue: x })) }, strict: true, showCustomUi: true } } }
  ].concat(place(1, o, last));
  const send = requests => api(':batchUpdate', { method: 'POST', body: JSON.stringify({ requests }) }), d = detail(o);
  // if the products tab was deleted or changed, the order is still saved, with its products written in the cell
  try { await send(d.q.concat(line(d.last))); } catch (e) { console.error('detail', e.message); await send(line(0)); }
  ROWS = null; return 'added';
}
// one-time: move the orders saved before the products tab existed to the new layout (removed after it has run)
async function fix() {
  const F = require('./_fix.json'), v = (await api('/values/' + encodeURIComponent(TAB + '!A1:O200') + '?valueRenderOption=UNFORMATTED_VALUE')).values, out = [];
  for (let r = v.length - 1; r > 0; r--) {
    const x = v[r], no = x[0]; if (!F[no] || x[14]) continue;
    const p = phone(x[4]), o = { no, name: x[3], total: Number(x[6]) || 0, items: F[no], link: x[11], wa: /^01/.test(p) ? 'https://wa.me/2' + p : '' }, d = detail(o);
    await api(':batchUpdate', { method: 'POST', body: JSON.stringify({ requests: d.q.concat(place(r, o, d.last), [{ updateCells: { start: { sheetId: GID, rowIndex: r, columnIndex: 4 }, rows: [{ values: [S(p)] }], fields: 'userEnteredValue' } }]) }) }); out.push(no);
  }
  return out;
}
// 0..4 = step, -1 = cancelled, null = not in the book
async function track(no) { if (!NO.test(no)) return null; const v = (await rows())[no]; if (v == null) return null; const i = STATES.indexOf(v); return i === 5 ? -1 : Math.max(0, i); }
// the short link /o/<date>-<time>-<key>: total and invoice link of one order, only when the key matches (no name, phone or address leaves the sheet)
async function open(id) {
  const m = /^(\d{6}-\d{6})-([a-z0-9]{6})$/.exec(id); if (!m) return null;
  const q = ['A2:A5000', 'G2:G5000', 'O2:O5000'].map(x => 'ranges=' + encodeURIComponent(TAB + '!' + x)).join('&');
  const v = (await api('/values:batchGet?valueRenderOption=UNFORMATTED_VALUE&' + q)).valueRanges.map(x => x.values || []);
  const i = v[0].findIndex(r => r[0] === 'SOL-' + m[1]); if (i < 0) return null;
  const link = String((v[2][i] || [])[0] || ''); if (!/^https:\/\/www\.solvitaengineering\.com\/#order\/[^\s"<>]+$/.test(link) || !link.endsWith('/' + m[2])) return null;
  return { no: 'SOL-' + m[1], total: Number((v[1][i] || [])[0]) || 0, n: (link.split('/')[7] || '').split(',').length, hash: link.slice(link.indexOf('#')) };
}
module.exports = { add, track, open, fix, phone, NO };
