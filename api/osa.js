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
        try {
          const sharp = require('sharp');
          let im = sharp(buf).rotate();
          const meta = await im.metadata();
          // wide banner-style photos (white padding around the product): trim the white and centre it on a square
          if (meta.width && meta.height && meta.width / meta.height > 1.4) {
            const t = await sharp(buf).flatten({ background: '#ffffff' }).trim({ threshold: 12 }).toBuffer({ resolveWithObject: true });
            const side = Math.round(Math.max(t.info.width, t.info.height) * 1.12);
            im = sharp(t.data).extend({ top: Math.floor((side - t.info.height) / 2), bottom: Math.ceil((side - t.info.height) / 2), left: Math.floor((side - t.info.width) / 2), right: Math.ceil((side - t.info.width) / 2), background: '#ffffff' });
            im = sharp(await im.toBuffer());
          }
          buf = await im.resize(900, 900, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 86 }).toBuffer(); out = 'image/webp';
        } catch (e) {}
        res.setHeader('Content-Type', out);
        res.setHeader('Cache-Control', 'public, max-age=2592000, s-maxage=31536000, stale-while-revalidate=31536000');
        return res.end(buf);
      }
    } catch (e) {}
  }
  res.statusCode = 302; res.setHeader('Cache-Control', 'public, max-age=600');
  res.setHeader('Location', '/img/cat/_crop/' + encodeURIComponent(code) + '.jpg'); res.end();
};
