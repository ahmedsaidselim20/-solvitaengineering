// Lists one shared Drive folder for the projects gallery: /api/folder?id=<folder id>
// Returns {"images": [file ids], "videos": [file ids]} (the folder must be shared as "Anyone with the link").
// Photos and videos dropped into a project's folder show on the site without editing the sheet.
const { list } = require('./photos.js');
module.exports = async (req, res) => {
  if ((req.query || {}).data) return require('./_data.js')(req, res); // /data.json
  if ((req.query || {}).ph) return require('./_prods.js').show(req, res); // /ph/<id>.webp: product photos Ahmed sent from #products
  if ((req.query || {}).seo) return require('./_seo.js').handler(req, res); // /product, /category, /catalog and /sitemap.xml live here (the plan allows 12 functions)
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const id = String((req.query || {}).id || '');
  if (!/^[\w-]{20,}$/.test(id)) { res.statusCode = 400; return res.end('{"error":"bad"}'); }
  try {
    const items = await list(id);
    const images = [], videos = [], folders = [], ba = {};
    items.forEach(x => { if (x.folder) return folders.push({ id: x.id, name: x.name }); if (/\.(jpe?g|png|webp|avif|gif|heic)$/i.test(x.name)) { images.push(x.id); if (/قبل|before/i.test(x.name) && !ba.before) ba.before = x.id; else if (/بعد|after/i.test(x.name) && !ba.after) ba.after = x.id; } else if (/\.(mp4|mov|m4v|webm|3gp|avi|mkv)$/i.test(x.name)) videos.push(x.id); });
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=86400');
    res.end(JSON.stringify({ images, videos, folders, ba }));
  } catch (e) { res.statusCode = 502; res.setHeader('Cache-Control', 'no-store'); res.end('{"error":"drive","images":[],"videos":[]}'); }
};
