// One-time import of the Lighting Address catalogue (rows posted as JSON, codes la-*), plus two sections. Removed after use.
const crypto = require('crypto');

const SHEET = '1X4tybgTtOdA-kGg8yx6ZNBifGWAkURikYz5AVCo8aAk';
const COLS = ['الكود', 'القسم', 'الاسم بالعربي', 'الاسم بالإنجليزي', 'السعر', 'السعر قبل الخصم', 'الوحدة', 'الوحدة بالإنجليزي', 'متوفر', 'مميز', 'الصورة', 'الوصف بالعربي', 'الوصف بالإنجليزي', 'المواصفات', 'الماركة'];
const IMG = 'https://solvitaengineering.vercel.app/img/cat/';
const CATS = [['frames', 'الإضاءة', 'فريمات سبوت ولمبات', 'Spot Frames & Lamps', 'https://img.zid.store/img/fit=scale-down,width=560,height=560/https://media.zid.store/79eeee92-f59f-45c1-9231-45b4e9c4b923/ff5637e7-1ef9-44d5-9e64-42d3287ff545.webp', '5', 'نعم'], ['strips', 'الإضاءة', 'شرايط LED ومحولات', 'LED Strips & Drivers', 'https://img.zid.store/img/fit=scale-down,width=560,height=560/https://media.zid.store/79eeee92-f59f-45c1-9231-45b4e9c4b923/36e342bb-61f8-4808-8080-d83d7da9cff5.webp', '6', 'نعم']];
async function token(sa) {
  const now = Math.floor(Date.now() / 1000), b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = b64({ alg: 'RS256', typ: 'JWT' }), body = b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/spreadsheets', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3000 });
  const sig = crypto.createSign('RSA-SHA256').update(head + '.' + body).sign(sa.private_key).toString('base64url');
  const j = await (await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + head + '.' + body + '.' + sig })).json();
  if (!j.access_token) throw new Error('auth'); return j.access_token;
}
module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method !== 'POST') throw new Error('post');
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const ROWS = (body.rows || []).filter(r => /^la-/.test(r[0]) && r.length === 15);
    const tok = await token(JSON.parse(process.env.GOOGLE_SA_JSON));
    const api = (p, o) => fetch('https://sheets.googleapis.com/v4/spreadsheets/' + SHEET + p, Object.assign({ headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' } }, o)).then(async r => { const j = await r.json(); if (!r.ok) throw new Error(JSON.stringify(j).slice(0, 300)); return j; });
    const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
    const [pv, cv] = await Promise.all([api('/values/' + encodeURIComponent('products!A1:Z2000')), api('/values/' + encodeURIComponent('categories!A1:H100'))]);
    const ph = (pv.values[0] || []).map(norm), have = new Set((pv.values || []).slice(1).map(r => norm(r[ph.indexOf('الكود')]).toLowerCase()));
    const add = ROWS.filter(r => !have.has(r[0])).map(r => { const out = new Array(ph.length).fill(''); COLS.forEach((k, i) => { const j = ph.indexOf(k); if (j >= 0) out[j] = r[i]; }); return out; });
    const haveC = new Set((cv.values || []).slice(1).map(r => norm(r[0]).toLowerCase()));
    const addC = CATS.filter(c => !haveC.has(c[0]));
    if (addC.length) await api('/values/' + encodeURIComponent('categories!A1') + ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS', { method: 'POST', body: JSON.stringify({ values: addC }) });
    if (add.length) await api('/values/' + encodeURIComponent('products!A1') + ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS', { method: 'POST', body: JSON.stringify({ values: add }) });
    res.end(JSON.stringify({ ok: true, products: add.length, sections: addC.map(c => c[0]), skipped: ROWS.length - add.length }));
  } catch (e) { res.statusCode = 502; res.end(JSON.stringify({ error: String(e.message || e).slice(0, 300) })); }
};
