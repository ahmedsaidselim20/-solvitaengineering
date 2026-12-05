// One-time: adds the new settings rows (weekly offer, experience, clients, areas) to the settings tab if they are missing.
const crypto = require('crypto');
const SHEET = '1X4tybgTtOdA-kGg8yx6ZNBifGWAkURikYz5AVCo8aAk';
async function token(sa) {
  const now = Math.floor(Date.now() / 1000), b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = b64({ alg: 'RS256', typ: 'JWT' }), body = b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/spreadsheets', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3000 });
  const sig = crypto.createSign('RSA-SHA256').update(head + '.' + body).sign(sa.private_key).toString('base64url');
  const j = await (await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + head + '.' + body + '.' + sig })).json();
  if (!j.access_token) throw new Error('auth'); return j.access_token;
}
const ROWS = [
  ['عرض الأسبوع', '', 'نص العرض اللي يظهر في شريط دهبي فوق الموقع، مثال: خصم 10% على كاميرات المراقبة. فاضي = مفيش شريط'],
  ['رابط العرض', '', 'كود منتج (مثال: dvr-8) أو #packages أو لينك. فاضي = صفحة المنتجات'],
  ['ينتهي العرض', '', 'تاريخ نهاية العرض بالشكل 2026-12-31، ويظهر عدّاد تنازلي. بعده الشريط يختفي لوحده'],
  ['سنين الخبرة', '', 'رقم بس، مثال: 10. يظهر في العدّادات في الصفحة الرئيسية. فاضي = مايظهرش'],
  ['عدد العملاء', '', 'رقم بس، مثال: 500. يظهر في العدّادات. فاضي = مايظهرش'],
  ['المناطق', '', 'المناطق اللي بتشتغلوا فيها مفصولة بفاصلة، مثال: الشيخ زايد، أكتوبر، مدينة نصر. فاضي = من أماكن المشروعات']
];
module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
  try {
    const tok = await token(JSON.parse(process.env.GOOGLE_SA_JSON));
    const api = (p, o) => fetch('https://sheets.googleapis.com/v4/spreadsheets/' + SHEET + p, Object.assign({ headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' } }, o)).then(async r => { const j = await r.json(); if (!r.ok) throw new Error(JSON.stringify(j).slice(0, 300)); return j; });
    const cur = await api('/values/' + encodeURIComponent('settings!A1:C60'));
    const have = (cur.values || []).map(r => String(r[0] || '').trim());
    const add = ROWS.filter(r => have.indexOf(r[0]) < 0);
    if (add.length) await api('/values/' + encodeURIComponent('settings!A1') + ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS', { method: 'POST', body: JSON.stringify({ values: add }) });
    res.end(JSON.stringify({ ok: true, added: add.map(r => r[0]) }));
  } catch (e) { res.statusCode = 502; res.end(JSON.stringify({ error: String(e.message || e).slice(0, 300) })); }
};
