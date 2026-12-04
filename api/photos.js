// Product photos from the owner's shared Google Drive folder "صور منتجات سولفيتا الهندسية". Two ways work:
//  - a subfolder named after a product code (for example wire-2-5): its first photo (or one named main/1) is that product's photo
//  - a photo named after a product code (for example pvc-20.jpg), in the folder or in any subfolder
// The folder must be shared as "Anyone with the link". Returns {"photos": {"pvc-20": "<drive file id>", ...}}.
const FOLDER = process.env.PHOTOS_FOLDER || '1c6o6cQ0SnzLcU2Tpvidk4Um_ZNAJoiTd';
const CODE = /^[a-z0-9][a-z0-9-]*$/;
const isPic = n => /\.(jpe?g|png|webp)$/i.test(n);
const codeOf = n => n.replace(/\.[^.]+$/, '').trim().toLowerCase().replace(/\s+/g, '-');

function unhtml(s) { return String(s).replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)); }

async function list(id) {
  const r = await fetch('https://drive.google.com/embeddedfolderview?id=' + encodeURIComponent(id), { headers: { 'user-agent': 'Mozilla/5.0', 'accept-language': 'en' } });
  if (!r.ok) throw new Error('drive ' + r.status);
  const html = await r.text(), out = [];
  const re = /<div class="flip-entry" id="entry-([\w-]+)"[\s\S]*?<a href="([^"]+)"[\s\S]*?<div class="flip-entry-title">([\s\S]*?)<\/div>/g;
  let m;
  while ((m = re.exec(html))) out.push({ id: m[1], folder: /\/folders\//.test(m[2]), name: unhtml(m[3]).trim() });
  return out;
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  try {
    const top = await list(FOLDER), photos = {};
    const subs = top.filter(x => x.folder).slice(0, 150);
    const inner = await Promise.all(subs.map(f => list(f.id).catch(() => [])));
    // 1) a photo named after a code wins
    top.concat(...inner).forEach(x => { if (!x.folder && isPic(x.name)) { const c = codeOf(x.name); if (CODE.test(c) && !photos[c]) photos[c] = x.id; } });
    // 2) a folder named after a code: its main photo
    subs.forEach((f, i) => {
      const c = codeOf(f.name); if (!CODE.test(c) || photos[c]) return;
      const pics = inner[i].filter(x => !x.folder && isPic(x.name)); if (!pics.length) return;
      const main = pics.find(x => /^(main|1|01|cover|رئيسية)\./i.test(x.name)) || pics[0];
      photos[c] = main.id;
    });
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600');
    res.end(JSON.stringify({ photos, n: Object.keys(photos).length }));
  } catch (e) {
    res.statusCode = 502; res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify({ error: 'drive', photos: {} }));
  }
};
