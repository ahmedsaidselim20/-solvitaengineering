// Writes what the Drive photo folders tell us into the shop sheet, so the sheet stays the single record:
//  - a photo matched to a product (by its code name, its code folder, or Gemini via /api/label) fills that product's
//    photo cell when the cell has no photo link yet
//  - a photo of something the shop does not list yet becomes a new row (name, section, description, specs; no price)
// Uses the Google service account in the Vercel environment variable GOOGLE_SA_JSON (shared on the sheet as Editor).
// Called by the shop page after it labels new photos, and once a day by Vercel Cron. Safe to call again: it only
// fills empty photo cells and adds rows that are not there yet.
const crypto = require('crypto');
const { collect } = require('./photos.js');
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
  if (Date.now() - LAST < 60000) return res.end('{"skipped":"recent"}');
  LAST = Date.now();
  try {
    const sa = JSON.parse(raw), tok = await token(sa);
    const host = 'https://' + (req.headers['x-forwarded-host'] || req.headers.host || 'solvitaengineering.vercel.app');
    const [{ photos, pending }, vals, cats] = await Promise.all([
      collect(),
      api(tok, '/values/' + encodeURIComponent(TAB + '!A1:N1000')),
      api(tok, '/values/' + encodeURIComponent('categories!A1:D100'))
    ]);
    const rows = vals.values || [], h = (rows[0] || []).map(norm), C = k => h.indexOf(k);
    const cCode = C('الكود'), cCat = C('القسم'), cAr = C('الاسم بالعربي'), cEn = C('الاسم بالإنجليزي'), cImg = C('الصورة');
    if (cCode < 0 || cImg < 0 || cAr < 0) throw new Error('headers');
    const catName = {}; (cats.values || []).slice(1).forEach(r => { if (r[0] && r[2]) catName[norm(r[0]).toLowerCase()] = norm(r[2]); });
    const byCode = {}, keys = {};
    rows.slice(1).forEach((r, i) => { const code = norm(r[cCode]).toLowerCase(); if (code) byCode[code] = { row: i + 2, img: norm(r[cImg]) }; keys[norm(r[cCat]) + '|' + prodKey(norm(r[cAr]) + ' ' + norm(r[cEn]))] = code; });
    const col = String.fromCharCode(65 + cImg), updates = [], appended = [], taken = {};
    const fill = (code, fileId) => { const p = byCode[code]; if (!p || taken[code] || /^https?:/.test(p.img)) return; taken[code] = 1; updates.push({ range: TAB + '!' + col + p.row, values: [[link(fileId)]] }); };
    Object.keys(photos).forEach(c => fill(c, photos[c]));
    // labels for the loose photos (cached answers from /api/label), fetched 8 at a time, stopping in time to write
    const T0 = Date.now(), list = pending.slice(0, 200), labels = new Array(list.length);
    let next = 0, asked = 0;
    const worker = async () => {
      while (next < list.length && Date.now() - T0 < 35000) {
        const i = next++, x = list[i];
        try {
          const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 20000);
          const r = await fetch(host + '/api/label?v=3&f=' + encodeURIComponent(x.id) + '&c=' + encodeURIComponent(x.cat) + '&n=' + encodeURIComponent(x.name), { signal: ac.signal });
          clearTimeout(tm); if (r.headers.get('x-vercel-cache') !== 'HIT') asked++; if (r.ok) labels[i] = await r.json();
        } catch (e) {}
      }
    };
    await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map(worker));
    list.forEach((x, i) => {
      const l = labels[i];
      if (!l || l.error || (l.confidence || 0) < 0.5) return;
      if (l.code) { fill(l.code.toLowerCase(), x.id); return; }
      const sec = catName[x.cat]; if (!sec || !l.name_ar) return;
      const k = sec + '|' + prodKey(l.name_ar + ' ' + (l.name_en || ''));
      if (keys[k] !== undefined) { if (keys[k]) fill(keys[k], x.id); return; }
      const code = slug(l.name_en, x.id); keys[k] = code;
      appended.push([code, sec, l.name_ar, l.name_en || l.name_ar, '', '', 'قطعة', 'piece', 'نعم', 'لا', link(x.id), l.desc_ar || '', '', l.specs || '']);
    });
    if (updates.length) await api(tok, '/values:batchUpdate', { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data: updates }) });
    if (appended.length) await api(tok, '/values/' + encodeURIComponent(TAB + '!A1') + ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS', { method: 'POST', body: JSON.stringify({ values: appended }) });
    res.end(JSON.stringify({ ok: true, photosFilled: updates.length, newProducts: appended.map(r => r[2]), labelled: asked }));
  } catch (e) {
    let who = ''; try { who = JSON.parse(raw).client_email || ''; } catch (x) {}
    LAST = 0; res.statusCode = 502; res.end(JSON.stringify({ error: 'sync', as: who, detail: String(e.message || e).slice(0, 200) }));
  }
};
