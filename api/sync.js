// Writes what the Drive photo folders tell us into the shop sheet, so the sheet stays the single record:
//  - a photo matched to a product (by its code name, its code folder, or Gemini via /api/label) fills that product's
//    photo cell when the cell has no photo link yet
//  - a photo of something the shop does not list yet becomes a new row (name, section, description, specs; no price)
// Uses the Google service account in the Vercel environment variable GOOGLE_SA_JSON (shared on the sheet as Editor).
// Called by the shop page after it labels new photos, and once a day by Vercel Cron. Safe to call again: it only
// fills empty photo cells and adds rows that are not there yet.
const crypto = require('crypto');
const { collect } = require('./photos.js');
const { labelPhoto, sectionProducts } = require('./label.js');
const LOG = 'photos-log';
const SHEET = '1X4tybgTtOdA-kGg8yx6ZNBifGWAkURikYz5AVCo8aAk';
const TAB = 'products';
let LAST = 0;

async function token(sa) {
  const now = Math.floor(Date.now() / 1000);
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = b64({ alg: 'RS256', typ: 'JWT' }), body = b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/spreadsheets', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3000 });
  const sig = crypto.createSign('RSA-SHA256').update(head + '.' + body).sign(sa.private_key).toString('base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + head + '.' + body + '.' + sig });
  const j = await r.json(); if (!j.access_token) throw new Error('auth ' + (j.error || r.status));
  return j.access_token;
}
const api = (tok, path, opt) => fetch('https://sheets.googleapis.com/v4/spreadsheets/' + SHEET + path, Object.assign({ headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' } }, opt)).then(async r => { const j = await r.json(); if (!r.ok) throw new Error('sheets ' + r.status + ' ' + JSON.stringify(j).slice(0, 200)); return j; });
const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
function prodKey(t) {
  t = String(t || '').toLowerCase().replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const nums = [...new Set((t.match(/\d+(?:[.,]\d+)?/g) || []).map(n => n.replace(',', '.')))].sort().join(',');
  const kind = ((t.match(/[؀-ۿ]{3,}/) || [''])[0]).replace(/^ال/, '');
  const poles = /ثنائي|2p|double/.test(t) ? '2p' : /ثلاثي|3p|three/.test(t) ? '3p' : /رباعي|4p/.test(t) ? '4p' : '';
  return kind + '|' + nums + '|' + poles;
}
const slug = (s, id) => (String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28) || 'item') + '-' + id.slice(0, 4).toLowerCase().replace(/[^a-z0-9]/g, 'x');
const link = id => 'https://drive.google.com/file/d/' + id + '/view';

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
  const raw = process.env.GOOGLE_SA_JSON;
  if (!raw) { res.statusCode = 503; return res.end('{"error":"not_configured"}'); }
  // TEMPORARY (2026-12-28): adds the rows of _new-rows.json that are not in the products tab yet; remove after the import
  if (/[?&]rows=1/.test(req.url || '')) { try {
    const tok = await token(JSON.parse(raw)), want = require('./_new-rows.json'), got = await api(tok, '/values/' + encodeURIComponent(TAB + '!A1:Q6000')), all = got.values || [], has = new Set(all.map(r => norm(r[0]))), h = (all[0] || []).map(norm);
    if (h[0] !== 'الكود' || h[4] !== 'السعر' || h[16] !== 'النوع') throw new Error('headers'); const add = want.filter(r => r.length === 17 && !has.has(r[0]));
    if (add.length) await api(tok, '/values/' + encodeURIComponent(TAB + '!A' + (all.length + 1)) + '?valueInputOption=RAW', { method: 'PUT', body: JSON.stringify({ values: add }) });
    return res.end(JSON.stringify({ added: add.length, had: want.length - add.length, from: all.length + 1 }));
  } catch (e) { res.statusCode = 500; return res.end(JSON.stringify({ error: String(e.message).slice(0, 120) })); } }
  if (Date.now() - LAST < 60000) return res.end('{"skipped":"recent"}');
  LAST = Date.now();
  try {
    const sa = JSON.parse(raw), tok = await token(sa);
    const host = 'https://' + (req.headers['x-forwarded-host'] || req.headers.host || 'solvitaengineering.vercel.app');
    // the sheet keeps a log tab of every photo and what it shows, so each photo is looked at by Gemini only once
    const meta = await api(tok, '?fields=sheets.properties.title');
    if (!(meta.sheets || []).some(x => x.properties.title === LOG)) {
      await api(tok, ':batchUpdate', { method: 'POST', body: JSON.stringify({ requests: [{ addSheet: { properties: { title: LOG } } }] }) });
      await api(tok, '/values/' + encodeURIComponent(LOG + '!A1:I1') + '?valueInputOption=RAW', { method: 'PUT', body: JSON.stringify({ values: [['ملف الصورة', 'القسم', 'اسم الملف', 'كود المنتج', 'الثقة', 'الاسم المقترح', 'الإنجليزي', 'المواصفات', 'الوصف']] }) });
    }
    const [{ photos, pending }, vals, cats, logv] = await Promise.all([
      collect(),
      api(tok, '/values/' + encodeURIComponent(TAB + '!A1:N6000')),
      api(tok, '/values/' + encodeURIComponent('categories!A1:D100')),
      api(tok, '/values/' + encodeURIComponent(LOG + '!A1:I2000'))
    ]);
    const rows = vals.values || [], h = (rows[0] || []).map(norm), C = k => h.indexOf(k);
    const cCode = C('الكود'), cCat = C('القسم'), cAr = C('الاسم بالعربي'), cEn = C('الاسم بالإنجليزي'), cImg = C('الصورة');
    if (cCode < 0 || cImg < 0 || cAr < 0) throw new Error('headers');
    const catName = {}; (cats.values || []).slice(1).forEach(r => { if (r[0] && r[2]) catName[norm(r[0]).toLowerCase()] = norm(r[2]); });
    const byCode = {}, keys = {};
    rows.slice(1).forEach((r, i) => { const code = norm(r[cCode]).toLowerCase(); if (code) byCode[code] = { row: i + 2, img: norm(r[cImg]) }; keys[norm(r[cCat]) + '|' + prodKey(norm(r[cAr]) + ' ' + norm(r[cEn]))] = code; });
    const col = String.fromCharCode(65 + cImg), updates = [], appended = [], taken = {}, logNew = [];
    // a photo the owner dropped in the inbox («ارمي هنا») replaces a maker link; anything else only fills an empty photo
    const fill = (code, fileId, owner) => { code = String(code || "").toLowerCase(); const p = byCode[code]; if (!p || taken[code]) return; if (/^https?:/.test(p.img) && !(owner && !/drive\.google|googleusercontent/.test(p.img))) return; taken[code] = 1; updates.push({ range: TAB + '!' + col + p.row, values: [[link(fileId)]] }); };
    Object.keys(photos).forEach(c => fill(c, photos[c]));
    const logged = {}; (logv.values || []).slice(1).forEach(r => { if (r[0]) logged[r[0]] = { cat: r[1], code: norm(r[3]).toLowerCase(), confidence: +r[4] || 0, name_ar: r[5] || '', name_en: r[6] || '', specs: r[7] || '', desc_ar: r[8] || '' }; });
    // new photos: ask Gemini (one at a time, a few per run, within the time limit)
    const T0 = Date.now(), secs = {}, errs = []; let asked = 0;
    for (const x of pending.slice(0, 400)) {
      if (logged[x.id]) continue;
      if (Date.now() - T0 > 30000 || asked >= 6) break;
      try {
        secs[x.cat] = secs[x.cat] || await sectionProducts(x.cat);
        const l = await labelPhoto(x.id, x.cat, x.name, secs[x.cat]); asked++;
        logged[x.id] = Object.assign({ cat: x.cat, fresh: true, fname: x.name }, l);
      } catch (e) { errs.push(String(e.message || e).slice(0, 120)); if (/429|busy/.test(String(e.message))) break; }
    }
    pending.forEach(x => {
      const l = logged[x.id]; if (!l) return;
      if (l.code && l.confidence >= 0.5) fill(l.code, x.id, x.cat === 'inbox' && l.confidence >= 0.8);
      const ck = x.cat === 'inbox' ? (l.section || l.cat || '') : x.cat;
      if (l.code && l.confidence >= 0.5) {} else if (!l.code && l.confidence >= 0.5 && l.name_ar && catName[ck]) {
        const sec = catName[ck], k = sec + '|' + prodKey(l.name_ar + ' ' + (l.name_en || ''));
        if (keys[k] !== undefined) { if (keys[k]) { fill(keys[k], x.id); if (l.fresh) l.code = keys[k]; } }
        else { const code = slug(l.name_en, x.id); keys[k] = code; if (l.fresh) l.code = code; appended.push([code, sec, l.name_ar, l.name_en || l.name_ar, '', '', 'قطعة', 'piece', 'نعم', 'لا', link(x.id), l.desc_ar || '', '', l.specs || '']); }
      }
      if (l.fresh) logNew.push([x.id, x.cat === 'inbox' ? (l.section || 'inbox') : x.cat, x.name, l.code || '', +l.confidence || 0, l.name_ar || '', l.name_en || '', l.specs || '', l.desc_ar || '']);
    });
    if (logNew.length) await api(tok, '/values/' + encodeURIComponent(LOG + '!A1') + ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS', { method: 'POST', body: JSON.stringify({ values: logNew }) });
    if (updates.length) await api(tok, '/values:batchUpdate', { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data: updates }) });
    if (appended.length) await api(tok, '/values/' + encodeURIComponent(TAB + '!A1') + ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS', { method: 'POST', body: JSON.stringify({ values: appended }) });
    res.end(JSON.stringify({ ok: true, photosFilled: updates.length, newProducts: appended.map(r => r[2]), labelled: asked, errors: errs, left: pending.filter(x => !logged[x.id]).length }));
  } catch (e) {
    let who = ''; try { who = JSON.parse(raw).client_email || ''; } catch (x) {}
    LAST = 0; res.statusCode = 502; res.end(JSON.stringify({ error: 'sync', as: who, detail: String(e.message || e).slice(0, 200) }));
  }
};
