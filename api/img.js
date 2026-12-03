// Passes a product photo through so the shop page can read its pixels and even out its background.
// Photos from Google Drive and other sites do not allow that directly. Only images are passed,
// at most 8 MB, and each one is cached at the edge for a month.
const MAX = 8 * 1024 * 1024;

module.exports = async (req, res) => {
  let url;
  try { url = new URL(String((req.query && req.query.u) || '')); } catch (e) { url = null; }
  if (!url || url.protocol !== 'https:' || /^(localhost|\d+\.\d+\.\d+\.\d+|\[.*\])$/i.test(url.hostname)) {
    res.statusCode = 400; return res.end('bad url');
  }
  try {
    const r = await fetch(url, { redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (Solvita shop images)' } });
    const type = (r.headers.get('content-type') || '').split(';')[0].trim();
    if (!r.ok || !/^image\/(jpeg|png|webp|gif|avif)$/i.test(type)) { res.statusCode = 502; return res.end('not an image'); }
    if (+r.headers.get('content-length') > MAX) { res.statusCode = 413; return res.end('too large'); }
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > MAX) { res.statusCode = 413; return res.end('too large'); }
    res.setHeader('Content-Type', type);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=2592000, stale-while-revalidate=86400');
    res.end(buf);
  } catch (e) {
    res.statusCode = 502; res.end('fetch failed');
  }
};
