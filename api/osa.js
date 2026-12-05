// OSA / LUX ONO product photos from the maker's own shop (osatim.com).
// /img/cat/<code>.jpg is rewritten here (vercel.json) when the file is not in the repo:
// the maker's photo is passed through and cached at the edge; if their site is down, our catalogue crop is served instead.
const MAP = require('./_osa-photos.json');
module.exports = async (req, res) => {
  const code = String((req.query || {}).img || '').replace(/\.jpg$/i, '').toLowerCase();
  const src = MAP[code];
  if (src) {
    try {
      const r = await fetch(src, { headers: { 'user-agent': 'Mozilla/5.0' } });
      const type = r.headers.get('content-type') || '';
      if (r.ok && /^image\//.test(type)) {
        let buf = Buffer.from(await r.arrayBuffer()), out = type;
        // their photos are up to 2500px; shrink to a light 560px WebP so section pages open fast
        try { buf = await require('sharp')(buf).rotate().resize(560, 560, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 78 }).toBuffer(); out = 'image/webp'; } catch (e) {}
        res.setHeader('Content-Type', out);
        res.setHeader('Cache-Control', 'public, max-age=2592000, s-maxage=31536000, stale-while-revalidate=31536000');
        return res.end(buf);
      }
    } catch (e) {}
  }
  res.statusCode = 302; res.setHeader('Cache-Control', 'public, max-age=600');
  res.setHeader('Location', '/img/cat/_crop/' + encodeURIComponent(code) + '.jpg'); res.end();
};
