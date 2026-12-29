// Passes a product photo through so the shop page can read its pixels and even out its background.
// Photos from Google Drive and other sites do not allow that directly. Only images are passed,
// at most 8 MB, and each one is cached at the edge for a month.
const MAX = 8 * 1024 * 1024;

module.exports = async (req, res) => {
  const net = require('./_net.js'); if (net.many('img' + net.ipOf(req), 900)) { res.statusCode = 429; return res.end('busy'); }
  try {
    const r = await net.photo(String((req.query && req.query.u) || ''), { 'user-agent': 'Mozilla/5.0 (Solvita shop images)' }, MAX);
    if (r.status === 400) { res.statusCode = 400; return res.end('bad url'); } if (r.status === 413) { res.statusCode = 413; return res.end('too large'); }
    if (r.status !== 200 || !/^image\/(jpeg|png|webp|gif|avif)$/i.test(r.type)) { res.statusCode = 502; return res.end('not an image'); }
    res.setHeader('Content-Type', r.type);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=2592000, stale-while-revalidate=86400');
    res.end(r.buf);
  } catch (e) {
    res.statusCode = 502; res.end('fetch failed');
  }
};
