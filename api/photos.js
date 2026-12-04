// Product photos from a shared Google Drive folder: a photo named after a product code (for example pvc-20.jpg)
// becomes that product's photo. Subfolders one level down are read too, so photos can be sorted by section.
// The folder must be shared as "Anyone with the link". Returns {"photos": {"pvc-20": "<drive file id>", ...}}.
const FOLDER = process.env.PHOTOS_FOLDER || '1gDI2lOu_09UO7_QSJdepzZHnn4wOEiby';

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
    const subs = top.filter(x => x.folder).slice(0, 40);
    const inner = await Promise.all(subs.map(f => list(f.id).catch(() => [])));
    top.concat(...inner).forEach(x => {
      if (x.folder || !/\.(jpe?g|png|webp|heic)$/i.test(x.name)) return;
      const code = x.name.replace(/\.[^.]+$/, '').trim().toLowerCase().replace(/\s+/g, '-');
      if (code && !photos[code]) photos[code] = x.id;
    });
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600');
    res.end(JSON.stringify({ photos, n: Object.keys(photos).length }));
  } catch (e) {
    res.statusCode = 502; res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify({ error: 'drive', photos: {} }));
  }
};
