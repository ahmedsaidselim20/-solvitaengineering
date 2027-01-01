// The site's own check (.github/workflows/guard.yml) mails the owner through here. No secret is stored anywhere: GitHub signs a short-lived token for the job
// and this file checks that signature, that it comes from this very repository's main branch, and that it is meant for this shop.
const crypto = require('crypto');
const REPO = 'ahmedsaidselim20/-solvitaengineering', ISS = 'https://token.actions.githubusercontent.com';
let KEYS = null, KEYS_T = 0;
async function keys() { if (KEYS && Date.now() - KEYS_T < 36e5) return KEYS; const r = await fetch(ISS + '/.well-known/jwks'); if (!r.ok) throw new Error('jwks ' + r.status); KEYS = (await r.json()).keys || []; KEYS_T = Date.now(); return KEYS; }
async function ok(tok, job = 'guard') {
  const p = String(tok || '').split('.'); if (p.length !== 3 || tok.length > 6000) return false;
  let h, c; try { h = JSON.parse(Buffer.from(p[0], 'base64url')); c = JSON.parse(Buffer.from(p[1], 'base64url')); } catch (e) { return false; }
  const now = Date.now() / 1000; if (h.alg !== 'RS256' || c.iss !== ISS || c.aud !== 'solvita-' + job || c.repository !== REPO || c.ref !== 'refs/heads/main' || !(c.exp > now - 30) || !(c.nbf < now + 60)) return false;
  if (!String(c.job_workflow_ref || '').startsWith(REPO + '/.github/workflows/' + job + '.yml@')) return false;
  const k = (await module.exports.keys()).find(x => x.kid === h.kid); if (!k) return false;
  return crypto.verify('RSA-SHA256', Buffer.from(p[0] + '.' + p[1]), crypto.createPublicKey({ key: k, format: 'jwk' }), Buffer.from(p[2], 'base64url'));
}
module.exports = { ok, keys, REPO, ISS };
