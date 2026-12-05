// Product photos from the owner's shared Google Drive folder "صور منتجات سولفيتا الهندسية".
//  - a photo named after a product code (pvc-20.jpg), anywhere in the tree, is that product's photo
//  - a folder named after a product code (wire-2-5): its first photo (or one named main/1) is that product's photo
//  - any other photo inside a section folder ("06 breakers - قواطع", and its subfolders) is returned in "pending",
//    and the page asks /api/label (Gemini) which product it shows
// The folder must be shared as "Anyone with the link".
// Returns {"photos": {"pvc-20": "<file id>"}, "pending": [{"id", "name", "cat"}]}.
const FOLDER = process.env.PHOTOS_FOLDER || '1c6o6cQ0SnzLcU2Tpvidk4Um_ZNAJoiTd';
const CODE = /^[a-z0-9][a-z0-9-]*$/;
const SECTION = /^\d{1,2}\s+([a-z][a-z0-9-]*)\b/i;   // "06 breakers - قواطع" -> breakers
const isPic = n => /\.(jpe?g|png|webp|avif|gif)$/i.test(n);
const codeOf = n => n.replace(/\.[^.]+$/, '').trim().toLowerCase().replace(/\s+/g, '-');

function unhtml(s) { return String(s).replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)); }

// Drive drops requests when hundreds arrive at once (one per product folder), so at most 8 run together and each is retried
let running = 0; const queue = [];
const slot = () => new Promise(ok => { if (running < 8) { running++; ok(); } else queue.push(ok); });
const free = () => { const next = queue.shift(); if (next) next(); else running--; };
async function list(id) {
  await slot();
  try {
    for (let i = 0; ; i++) {
      try { return await list1(id); }
      catch (e) { if (i >= 3) throw e; await new Promise(ok => setTimeout(ok, 400 * (i + 1))); }
    }
  } finally { free(); }
}
async function list1(id) {
  const r = await fetch('https://drive.google.com/embeddedfolderview?id=' + encodeURIComponent(id), { headers: { 'user-agent': 'Mozilla/5.0', 'accept-language': 'en' } });
  if (!r.ok) throw new Error('drive ' + r.status);
  const html = await r.text(), out = [];
  const re = /<div class="flip-entry" id="entry-([\w-]+)"[\s\S]*?<a href="([^"]+)"[\s\S]*?<div class="flip-entry-title">([\s\S]*?)<\/div>/g;
  let m;
  while ((m = re.exec(html))) out.push({ id: m[1], folder: /\/folders\//.test(m[2]), name: unhtml(m[3]).trim() });
  return out;
}

async function collect() {
    const photos = {}, pending = [], seen = {};
    // walk: root -> (section | code folder | other) -> one more level
    const walk = async (id, depth, cat, codeFolder, hint) => {
      const items = await list(id);
      const pics = items.filter(x => !x.folder && isPic(x.name));
      pics.forEach(x => { const c = codeOf(x.name); if (CODE.test(c) && c.indexOf('-') > 0 && !photos[c]) { photos[c] = x.id; seen[x.id] = 1; } });
      if (codeFolder && !photos[codeFolder] && pics.length) { const main = pics.find(x => /^(main|1|01|cover|رئيسية)\./i.test(x.name)) || pics[0]; photos[codeFolder] = main.id; pics.forEach(x => { seen[x.id] = 1; }); }
      if (cat && !codeFolder) pics.forEach(x => { if (!seen[x.id]) pending.push({ id: x.id, name: (hint ? hint + ' / ' : '') + x.name, cat }); });
      if (depth >= 3) return;
      const subs = items.filter(x => x.folder).slice(0, 60);
      await Promise.all(subs.map(f => {
        const sec = SECTION.exec(f.name), c = codeOf(f.name);
        const nextCat = depth === 0 && sec ? sec[1].toLowerCase() : depth === 0 && /^\s*📥|ارمي هنا|inbox/i.test(f.name) ? 'inbox' : cat;
        // a product folder: "tray-100" or "tray-100 | تريه 10 سم" (code first, then any Arabic name)
        const piped = (/^([a-z0-9][a-z0-9.-]*)\s*\|/i.exec(f.name.trim()) || [])[1];
        const lead = piped || (/^([a-z0-9]+(?:[-.][a-z0-9]+)+)(?=\s|$)/i.exec(f.name.trim()) || [])[1];
        const nextCode = !sec && lead && (piped || lead.indexOf('-') > 0) ? lead.toLowerCase() : (!sec && CODE.test(c) && c.indexOf('-') > 0 ? c : '');
        return walk(f.id, depth + 1, nextCat, nextCode, depth >= 1 ? (hint ? hint + ' / ' : '') + f.name : '').catch(() => {});
      }));
    };
    await walk(FOLDER, 0, '', '');
    return { photos, pending };
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  try {
    const { photos, pending } = await collect();
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=180, stale-while-revalidate=3600');
    res.end(JSON.stringify({ photos, pending: pending.slice(0, 400), n: Object.keys(photos).length }));
  } catch (e) {
    res.statusCode = 502; res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify({ error: 'drive', photos: {}, pending: [] }));
  }
};

module.exports.collect = collect;
module.exports.list = list;
