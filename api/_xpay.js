// Online payment through XPay (docs.xpay.app), hosted page: the card is typed on XPay's page, never on ours.
// Secret key: Ahmed's private sheet, tab «إعدادات خاصة» B6 (never in chat or repo). sk_test_ = trial: the button shows only on orders whose
// customer name has «تجربة»; sk_live_ = every order. An order is payable at once when every line is available in the shop sheet at today's price (orders.payable);
// anything else (services, dollar prices, not available, changed total) waits until Ahmed confirms it, because prices reach the book from the customer's page.
// A payment is never believed from the browser or from the notice: settle() asks XPay itself about the session, with the secret key.
const crypto = require('crypto');
const API = process.env.XPAY_API || 'https://api.xpay.app', SITE = 'https://www.solvitaengineering.com', HOOK = SITE + '/api/invoice?hook=xpay';
const EVENTS = ['checkout.session.completed', 'checkout.session.async_payment_succeeded'];
const LGID = 80, LTAB = 'مدفوعات أونلاين', SID = /^cs_(test|live)_[\w-]{6,120}$/;
const CLOSED = 'closed', OWNER = ['ahmedsaid2022selimhassouna@gmail.com', 'solvitaengineering@gmail.com', 'future7company@gmail.com']; // who sees the trial: same list as payOn() in index.html (no admin rights come from it)
module.exports = orders => {
  let K = null, K_T = 0;
  let K_P = null; // questions asked together share one read
  function key() { if (K_T && Date.now() - K_T < 60000) return Promise.resolve(K); return K_P || (K_P = readKey().finally(() => { K_P = null; })); }
  async function readKey() {
    const v = String((((await orders.api('/values/' + encodeURIComponent('إعدادات خاصة!B6'))).values || [])[0] || [])[0] || '').trim();
    K = /^[sr]k_(test|live)_[\w-]{8,}$/.test(v) ? { k: v, live: v.slice(3, 7) === 'live' } : null; K_T = Date.now(); return K;
  }
  async function call(k, method, path, body, idem) {
    const h = { authorization: 'Bearer ' + k.k, accept: 'application/json' }; if (body) h['content-type'] = 'application/json'; if (idem) h['idempotency-key'] = idem;
    const r = await fetch(API + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) }), x = await r.text(); let j = {}; try { j = JSON.parse(x); } catch (e) {}
    if (!r.ok) { const e = new Error('xpay ' + r.status + ' ' + String((j.error || {}).message || j.message || '').slice(0, 160)); e.status = r.status; throw e; } return j;
  }
  // what the order page may offer: 'live', 'test' or nothing
  function offer(k, o, now) { return k && o && o.step >= (now ? 0 : 1) && o.step <= 4 && o.total > 0 && o.total - o.paid >= 1 && (k.live || /تجرب|test/i.test(o.name) || OWNER.includes(o.email.toLowerCase())) ? (k.live ? 'live' : 'test') : ''; }
  // payWait: the page says the button comes after Ahmed confirms
  async function can(no, row) { try { const k = await key(), o = k && (row || await orders.row(no)), on = !!o && o.step === 0 && /\/online\//.test(o.link), pay = offer(k, o, on && !!offer(k, o, true) && await orders.payable(o).catch(e => { console.error('payable', e.message); return false; })); return pay ? { pay, left: Math.round((o.total - o.paid) * 100) / 100 } : on && offer(k, o, true) ? { payWait: true } : {}; } catch (e) { console.error('xpay can', e.message); return {}; } }
  async function mode() { try { const k = await key(); return k ? k.live ? 'live' : 'test' : ''; } catch (e) { return ''; } }
  async function start(no) {
    const k = await key(), o = await orders.row(no); if (!offer(k, o, !!o && o.step === 0 && !!k && await orders.payable(o, true))) return { no: CLOSED };
    const left = Math.round((o.total - o.paid) * 100), back = o.url;
    // the same order and amount within ten minutes gives the same XPay page (double taps)
    const idem = crypto.createHash('sha256').update([no, left, o.paid, Math.floor(Date.now() / 6e5)].join('|')).digest('hex');
    const s = await call(k, 'POST', '/checkout/sessions', { mode: 'payment', uiMode: 'hosted', currency: 'EGP', locale: 'ar',
      lineItems: [{ quantity: 1, priceData: { currency: 'EGP', unitAmount: left, productData: { name: 'طلب رقم ' + no + ' - سولفيتا الهندسية' } } }],
      afterCompletion: { type: 'redirect', redirect: { url: back + '?s={CHECKOUT_SESSION_ID}' } }, cancelUrl: back, metadata: { order: no, amount: String(left) } }, idem);
    if (!/^https:\/\/([a-z0-9-]+\.)*xpay\.app\//.test(String(s.url))) throw new Error('xpay url'); return { url: s.url };
  }
  // asks XPay about one session and, if it is paid, adds it once to «المدفوع» and to the log. → {st:'paid'|'pending'|'open'|'none', fresh, no, prev}
  async function settle(id) {
    const m = SID.exec(String(id)), k = m && await key(); if (!k || (m[1] === 'live') !== k.live) return { st: 'none' };
    let s; try { s = await call(k, 'GET', '/checkout/sessions/' + encodeURIComponent(id)); } catch (e) { if (e.status === 404) return { st: 'none' }; throw e; }
    const md = s.metadata || {}, no = String(md.order || ''), amt = Math.round(Number(md.amount)); if (s.id !== id || !orders.NO.test(no) || !(amt > 0)) return { st: 'none' };
    if (s.paymentStatus !== 'paid') return { st: s.status === 'complete' ? 'pending' : 'open', no };
    // the customer may pay XPay's fee on top, never less than what we asked for
    if (s.currency !== 'EGP' || !(Number(s.amountTotal) >= amt)) { console.error('xpay amount', id, s.currency, s.amountTotal, amt); return { st: 'none' }; }
    const seen = async () => ((await orders.api('/values/' + encodeURIComponent(LTAB + '!C2:F5000'))).values || []).find(r => r[2] === id);
    const old = await seen(); // already written; if its mail failed (or was never sent), `fresh` asks for the mail again
    if (old) return /^(بيتبعت|اتبعت)/.test(String(old[3] || '')) ? { st: 'paid', no } : { st: 'paid', no, fresh: true, prev: 0, amt: amt / 100, live: k.live };
    const at = await orders.where(no); if (!at) throw new Error('xpay no order ' + no);
    const S = v => ({ userEnteredValue: { stringValue: String(v) } }), N = v => ({ userEnteredValue: { numberValue: v } }), when = new Date().toLocaleString('en-GB', { timeZone: 'Africa/Cairo', hour12: false }).replace(',', '');
    // one all-or-nothing write. The number made from the session id must be unique in the sheet, so if XPay's notice and the customer's return arrive together, only one is written
    const uid = (crypto.createHash('sha256').update(id).digest().readUInt32BE(0) & 0x7fffffff) || 1;
    try {
      await orders.api(':batchUpdate', { method: 'POST', body: JSON.stringify({ requests: [
        { createDeveloperMetadata: { developerMetadata: { metadataId: uid, metadataKey: 'xpay', metadataValue: id, location: { spreadsheet: true }, visibility: 'DOCUMENT' } } },
        { insertDimension: { range: { sheetId: LGID, dimension: 'ROWS', startIndex: 1, endIndex: 2 }, inheritFromBefore: false } },
        { updateCells: { start: { sheetId: LGID, rowIndex: 1, columnIndex: 0 }, rows: [{ values: [S(when), S(no), N(amt / 100), S(k.live ? 'حقيقي' : 'تجربة'), S(id), S('بيتبعت')] }], fields: 'userEnteredValue' } },
      ].concat(k.live ? [{ updateCells: { start: { sheetId: 0, rowIndex: at.row, columnIndex: 18 }, rows: [{ values: [N(Math.round((at.paid + amt / 100) * 100) / 100)] }], fields: 'userEnteredValue' } }] : []) }) }); // a trial payment is only logged: it is not money, the order stays unpaid
    } catch (e) { if (await seen()) return { st: 'paid', no }; throw e; }
    orders.forget(); return { st: 'paid', fresh: true, no, prev: at.paid, amt: amt / 100, live: k.live };
  }
  // column F of the log: what happened to the mail of this payment
  async function note(id, text) {
    const v = (await orders.api('/values/' + encodeURIComponent(LTAB + '!E1:E5000'))).values || [], i = v.findIndex(r => r[0] === id); if (i < 1) return;
    await orders.api('/values/' + encodeURIComponent(LTAB + '!F' + (i + 1)) + '?valueInputOption=RAW', { method: 'PUT', body: JSON.stringify({ values: [[text]] }) });
  }
  // is the key good, and does XPay know where to send its notices. Adds our address there when it is missing; safe to run again
  async function check() {
    const out = { key: false, mode: '', hook: false }; K_T = 0; const k = await key(); if (!k) return out; out.mode = k.live ? 'live' : 'test';
    try { await call(k, 'GET', '/account'); out.key = true; } catch (e) { out.err = e.message; if (e.status === 401) return out; }
    try {
      const j = await call(k, 'GET', '/webhook-endpoints'), l = Array.isArray(j) ? j : j.data || j.items || [];
      out.hook = l.some(x => x.url === HOOK && x.status !== 'disabled');
      if (!out.hook) { await call(k, 'POST', '/webhook-endpoints', { url: HOOK, enabledEvents: EVENTS, description: 'solvitaengineering.com' }); out.hook = out.added = true; }
      out.key = true;
    } catch (e) { out.hookErr = e.message; }
    return out;
  }
  return { note, mode, can, start, settle, check, SID };
};
