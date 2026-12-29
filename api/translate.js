// Translator for the English app (/english): /api/translate?q=<text>[&sl=en|ar&tl=ar|en]
// Uses Google Translate (same engine as translate.google.com); if it fails, MyMemory (translated.net).
// Returns {text, src, tl, alts:[{pos, terms:[...]}], engine}. Runs on this site only: no Claude needed.
const AR = /[؀-ۿ]/;

async function google(q, sl, tl) {
  const u = 'https://translate.googleapis.com/translate_a/single?client=gtx&dj=1&dt=t&dt=bd&sl=' + sl + '&tl=' + tl + '&q=' + encodeURIComponent(q);
  const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!r.ok) throw new Error('google ' + r.status);
  const j = await r.json();
  const text = (j.sentences || []).map(s => s.trans || '').join('').trim();
  if (!text) throw new Error('google empty');
  const alts = (j.dict || []).map(d => ({ pos: d.pos || '', terms: (d.terms || []).slice(0, 8) })).filter(d => d.terms.length);
  return { text, src: j.src || sl, alts, engine: 'Google Translate' };
}

async function mymemory(q, sl, tl) {
  const s = sl === 'auto' ? (AR.test(q) ? 'ar' : 'en') : sl;
  const r = await fetch('https://api.mymemory.translated.net/get?q=' + encodeURIComponent(q) + '&langpair=' + s + '|' + tl);
  if (!r.ok) throw new Error('mymemory ' + r.status);
  const j = await r.json();
  const text = ((j.responseData || {}).translatedText || '').trim();
  if (!text) throw new Error('mymemory empty');
  const seen = {}, terms = [];
  (j.matches || []).forEach(m => { const t = String(m.translation || '').trim(); if (t && !seen[t] && t !== text) { seen[t] = 1; terms.push(t); } });
  return { text, src: s, alts: terms.length ? [{ pos: '', terms: terms.slice(0, 6) }] : [], engine: 'MyMemory' };
}

module.exports = async (req, res) => {
  const net = require('./_net.js'); if (net.many('tr' + net.ipOf(req), 200)) { res.setHeader('Cache-Control', 'no-store'); res.status(429).json({ error: 'busy' }); return; }
  const q = String((req.query && req.query.q) || '').trim().slice(0, 2000);
  if (!q) { res.status(400).json({ error: 'q' }); return; }
  const ar = AR.test(q);
  const sl = /^(en|ar|auto)$/.test(req.query.sl || '') ? req.query.sl : (ar ? 'ar' : 'en');
  const tl = /^(en|ar)$/.test(req.query.tl || '') ? req.query.tl : (ar ? 'en' : 'ar');
  let out = null, err = '';
  try { out = await google(q, sl, tl); } catch (e) { err = String(e.message || e); }
  if (!out) { try { out = await mymemory(q, sl, tl); } catch (e) { err += ' / ' + String(e.message || e); } }
  if (!out) { res.setHeader('Cache-Control', 'no-store'); res.status(502).json({ error: 'unavailable', detail: err }); return; }
  res.setHeader('Cache-Control', 'public, s-maxage=2592000, max-age=86400');
  res.status(200).json(Object.assign({ tl }, out));
};
