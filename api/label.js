// Which product does a photo show? /api/label?f=<drive file id>&c=<section id, e.g. breakers>&n=<file name>
// Reads the section's products from the shop sheet, shows the photo to Gemini (GEMINI_API_KEY) and returns
// {"code": "<product code or empty>", "confidence": 0..1, "name_ar", "name_en", "specs", "desc_ar"}.
// The answer for a photo does not change, so it is cached on Vercel's CDN for a long time (one Gemini call per photo).
const SHEET = '1X4tybgTtOdA-kGg8yx6ZNBifGWAkURikYz5AVCo8aAk';
const PRODUCTS_GID = '717566397';
const MODELS = [['gemini-3.5-flash-lite', 'minimal'], ['gemini-3.6-flash', 'minimal'], ['gemini-3.8-flash', 'low']];

function csv(s) { const R = []; let r = [], f = '', q = false; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"') q = true; else if (c === ',') { r.push(f); f = ''; } else if (c === '\n') { r.push(f); R.push(r); r = []; f = ''; } else if (c !== '\r') f += c; } r.push(f); R.push(r); return R; }
const norm = s => String(s || '').replace(/\s+/g, ' ').trim();

async function sectionProducts(cat) {
  const [cr, pr] = await Promise.all([
    fetch('https://docs.google.com/spreadsheets/d/' + SHEET + '/gviz/tq?tqx=out:csv&headers=1&sheet=categories').then(r => r.text()),
    fetch('https://docs.google.com/spreadsheets/d/' + SHEET + '/export?format=csv&gid=' + PRODUCTS_GID).then(r => r.text())
  ]);
  const cats = csv(cr), crow = cats.slice(1).find(r => norm(r[0]).toLowerCase() === cat);
  const catName = crow ? norm(crow[2]) : '';
  const rows = csv(pr), h = rows[0].map(norm), I = k => h.indexOf(k);
  const all = rows.slice(1).filter(r => norm(r[I('الاسم بالعربي')]));
  const mine = all.filter(r => !catName || norm(r[I('القسم')]) === catName), rest = all.filter(r => catName && norm(r[I('القسم')]) !== catName);
  const line = r => [norm(r[I('الكود')]), norm(r[I('الاسم بالعربي')]), norm(r[I('الاسم بالإنجليزي')]), norm(r[I('المواصفات')]).replace(/\n/g, ' | ')];
  const sections = cats.slice(1).filter(r => norm(r[0]) && norm(r[2])).map(r => [norm(r[0]).toLowerCase(), norm(r[2])]);
  return { catName, sections, items: mine.map(line), others: rest.map(r => [norm(r[I('الكود')]), norm(r[I('القسم')]), norm(r[I('الاسم بالعربي')])]) };
}

let busy = false;
async function ask(key, parts) {
  let last = ''; busy = false;
  for (const [m, think] of MODELS) {
    for (const t of [think, null]) {
      const gen = { temperature: 0.1, maxOutputTokens: 500, responseMimeType: 'application/json' };
      if (t) gen.thinkingConfig = { thinkingLevel: t };
      const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 15000);
      try {
        const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + m + ':generateContent', { method: 'POST', signal: ac.signal, headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: gen }) });
        clearTimeout(timer);
        if (!r.ok) { const b = await r.text(); last = r.status + ' ' + b.slice(0, 200); if (r.status === 429) { busy = true; continue; } if (r.status === 400 && t && /thinking/i.test(b)) continue; break; }
        const j = await r.json(), s = ((((j.candidates || [])[0] || {}).content || {}).parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
        if (s) return s;
      } catch (e) { clearTimeout(timer); last = String(e.name || e); break; }
    }
  }
  throw new Error(last || 'no model');
}

// shared with api/sync.js: label one photo; sec (the section's products) can be passed in to save sheet reads
async function labelPhoto(f, cat, name, secIn) {
  const key = process.env.GEMINI_API_KEY; if (!key) throw new Error('not_configured');
    const [sec, im] = await Promise.all([
      secIn || sectionProducts(cat),
      fetch('https://lh3.googleusercontent.com/d/' + f + '=w768-rj').then(async r => { if (!r.ok) throw new Error('img ' + r.status); return { type: (r.headers.get('content-type') || 'image/jpeg').split(';')[0], b64: Buffer.from(await r.arrayBuffer()).toString('base64') }; })
    ]);
    const prompt = [
      'You help an Egyptian electrical and low-current shop (Solvita Engineering) put product photos on its website.',
      'The photo below was dropped into the shop folder for the section "' + (sec.catName || cat) + '". Its file name is "' + name + '" (the owner\'s note, often Arabic; it may hint at size, rating or brand).',
      'These are the products of that section (code | Arabic name | English name | specs):',
      sec.items.map(x => x.join(' | ')).join('\n') || '(none)',
      'Products of the other sections, in case the photo was put in the wrong folder (code | section | Arabic name):',
      (sec.others || []).map(x => x.join(' | ')).join('\n'),
      'Decide which ONE product the photo shows. Read any text on the product (ratings like 16A, sizes like 2.5 mm, number of ways/lines/channels, wattage, brand) and use the file name. Pick a code only if it really is that product type and size; if several products share the type, choose the matching size or rating; prefer an existing code whenever the photo is the same product even if colour, brand or packaging differ; leave code empty only when the product type or size is really not in the list.',
      (cat === 'inbox' ? 'This photo was dropped in a general inbox, so also choose the shop section it belongs to from (id | name): ' + (sec.sections || []).map(x => x.join(' | ')).join('; ') + '. Add "section": the id.' : ''),
      'Reply as JSON: {"code": string (a code from the list, or ""), "confidence": number 0..1, "name_ar": string (short Egyptian Arabic product name as a shop would list it, with size/rating/brand if visible), "name_en": string, "specs": string (key specs separated by " | ", only what you can see or the file name says), "desc_ar": string (one honest sentence on what it is and where it is used)}.'
    ].join('\n');
    const out = JSON.parse((await ask(key, [{ text: prompt }, { inlineData: { mimeType: /^image\/(jpeg|png|webp)$/.test(im.type) ? im.type : 'image/jpeg', data: im.b64 } }])).replace(/^```json|```$/g, ''));
    const codes = sec.items.map(x => x[0]).concat((sec.others || []).map(x => x[0]));
    const secIds = (sec.sections || []).map(x => x[0]);
    return { section: secIds.indexOf(String(out.section || '').toLowerCase()) >= 0 ? String(out.section).toLowerCase() : '', code: codes.indexOf(out.code) >= 0 ? out.code : '', confidence: Math.max(0, Math.min(1, +out.confidence || 0)), name_ar: String(out.name_ar || '').slice(0, 90), name_en: String(out.name_en || '').slice(0, 90), specs: String(out.specs || '').slice(0, 200), desc_ar: String(out.desc_ar || '').slice(0, 300) };
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const q = req.query || {}, f = String(q.f || ''), cat = String(q.c || '').toLowerCase(), name = String(q.n || '').slice(0, 120);
  const fail = (code, err) => { res.statusCode = code; res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify({ error: err })); };
  if (!req.internal) return fail(404, 'gone'); // only api/sync.js uses labelPhoto(), directly; the open address could spend his Gemini quota
  if (!process.env.GEMINI_API_KEY) return fail(503, 'not_configured');
  if (!/^[\w-]{20,}$/.test(f) || !/^[a-z][a-z0-9-]{1,30}$/.test(cat)) return fail(400, 'bad');
  try {
    const ans = await labelPhoto(f, cat, name);
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=31536000, stale-while-revalidate=31536000');
    res.end(JSON.stringify(ans));
  } catch (e) {
    fail(busy ? 429 : 502, busy ? 'busy' : 'label');
  }
};

module.exports.labelPhoto = labelPhoto;
module.exports.sectionProducts = sectionProducts;
