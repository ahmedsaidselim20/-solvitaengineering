// Temporary: lists products and services with no price (?list=1), then fills guide prices from api/_prices.json (?apply=1),
// only where the price cell is still empty. Removed after use.
const crypto = require('crypto');
const SHEET = '1X4tybgTtOdA-kGg8yx6ZNBifGWAkURikYz5AVCo8aAk';
async function token(sa) {
  const now = Math.floor(Date.now() / 1000), b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = b64({ alg: 'RS256', typ: 'JWT' }), body = b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/spreadsheets', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3000 });
  const sig = crypto.createSign('RSA-SHA256').update(head + '.' + body).sign(sa.private_key).toString('base64url');
  const j = await (await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + head + '.' + body + '.' + sig })).json();
  if (!j.access_token) throw new Error('auth'); return j.access_token;
}
const col = n => { let s = ''; n++; while (n) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
  try {
    const tok = await token(JSON.parse(process.env.GOOGLE_SA_JSON));
    const api = (p, o) => fetch('https://sheets.googleapis.com/v4/spreadsheets/' + SHEET + p, Object.assign({ headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' } }, o)).then(async r => { const j = await r.json(); if (!r.ok) throw new Error(JSON.stringify(j).slice(0, 300)); return j; });
    const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
    const out = [], data = [];
    let P = {}; try { P = require('./_prices.json'); } catch (e) {}
    for (const tab of ['products', 'services']) {
      const v = (await api('/values/' + encodeURIComponent(tab + '!A1:Z2000'))).values || [];
      const h = (v[0] || []).map(norm), ci = h.indexOf('الكود'), pi = h.indexOf('السعر'), ni = h.indexOf('الاسم بالعربي'), si = h.indexOf('القسم'), ui = h.indexOf('الوحدة'), bi = h.indexOf('الماركة');
      if (ci < 0 || pi < 0) { out.push(tab + ': no code/price column ' + h.join(',')); continue; }
      v.slice(1).forEach((r, i) => {
        const code = norm(r[ci]); if (!code || norm(r[pi])) return;
        if (req.query.apply && P[code] != null) data.push({ range: tab + '!' + col(pi) + (i + 2), values: [[String(P[code])]] });
        else out.push([tab, code, norm(r[si]), norm(r[ni]), norm(r[ui]), bi >= 0 ? norm(r[bi]) : ''].join(' | '));
      });
    }
    if (data.length) await api('/values:batchUpdate', { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data }) });
    res.end((req.query.apply ? 'written ' + data.length + '\n' : '') + out.length + '\n' + out.join('\n'));
  } catch (e) { res.statusCode = 502; res.end('error ' + String(e.message || e).slice(0, 300)); }
};
