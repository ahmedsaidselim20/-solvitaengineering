// fetching a photo that a visitor names: https only, never an address inside a private network, every redirect checked again, size and time limited (2026-12-29)
const dns = require('dns').promises, net = require('net');
const inside = ip => { if (net.isIPv6(ip)) { const x = ip.toLowerCase(), m = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(x); return m ? inside(m[1]) : !/^[23]/.test(x); } const p = ip.split('.').map(Number); return p[0] === 0 || p[0] === 10 || p[0] === 127 || p[0] >= 224 || (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] < 32) || (p[0] === 192 && p[1] === 168) || (p[0] === 100 && p[1] >= 64 && p[1] < 128) || (p[0] === 198 && (p[1] === 18 || p[1] === 19)); };
async function okUrl(u) {
  let x; try { x = new URL(String(u)); } catch (e) { return null; }
  if (x.protocol !== 'https:' || x.username || x.password || (x.port && x.port !== '443') || net.isIP(x.hostname.replace(/[\[\]]/g, '')) || !/\.[a-z]{2,}$/i.test(x.hostname)) return null;
  try { const l = await dns.lookup(x.hostname, { all: true }); return l.length && l.every(a => !inside(a.address)) ? x : null; } catch (e) { return null; }
}
// → { status, type, buf } ; status 400 = address not allowed, 413 = too large
async function photo(u, headers, max) {
  for (let hop = 0; hop < 4; hop++) {
    const x = await okUrl(u); if (!x) return { status: 400 };
    const r = await fetch(x, { redirect: 'manual', headers, signal: AbortSignal.timeout(15000) });
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { u = new URL(r.headers.get('location'), x).toString(); continue; }
    const type = (r.headers.get('content-type') || '').split(';')[0].trim(); if (!r.ok) return { status: r.status, type };
    if (+r.headers.get('content-length') > max) return { status: 413, type };
    const parts = []; let n = 0; for await (const c of r.body) { n += c.length; if (n > max) return { status: 413, type }; parts.push(c); }
    return { status: 200, type, buf: Buffer.concat(parts) };
  } return { status: 400 };
}
// a simple brake per address (each running copy of the server counts for itself)
const H = new Map();
function many(key, max, min) { const now = Date.now(), t = (min || 10) * 60000, h = (H.get(key) || []).filter(x => now - x < t); h.push(now); H.set(key, h); if (H.size > 5000) for (const [k, v] of H) if (now - v[v.length - 1] > t) H.delete(k); return h.length > max; }
const ipOf = req => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
module.exports = { okUrl, photo, many, ipOf, inside };
