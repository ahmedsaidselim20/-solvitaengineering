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
        res.setHeader('Content-Type', type);
        res.setHeader('Cache-Control', 'public, max-age=604800, s-maxage=2592000, stale-while-revalidate=31536000');
        return res.end(Buffer.from(await r.arrayBuffer()));
      }
    } catch (e) {}
  }
  res.statusCode = 302; res.setHeader('Cache-Control', 'public, max-age=600');
  res.setHeader('Location', '/img/cat/_crop/' + encodeURIComponent(code) + '.jpg'); res.end();
};
