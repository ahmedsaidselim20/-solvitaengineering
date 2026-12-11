// Puts a maker's studio photo on a pure-white plate, so only the product shows (the white tile hides the rest).
// /api/pcut?u=<photo link from a maker's site or our /img/cat copies>
// The photo logic lives in _pcutcore.js (shared with tools/bake.js, which makes the files once ahead of time).
// A photo that cannot be shown cleanly answers 422 and the shop shows no photo for that product.
const { make, OK } = require('./_pcutcore.js');
module.exports = async (req, res) => {
  const u = String((req.query || {}).u || '');
  const BT = +(req.query || {}).bt || 30, BF = +(req.query || {}).bf || 0.85;
  const fail = (code, why) => { res.statusCode = code; res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=604800'); res.setHeader('Content-Type', 'text/plain'); res.end(why); };
  if (!OK.test(u)) return fail(400, 'source');
  const r = await make(u, BT, BF);
  if (!r.buf) return fail(r.code, r.why);
  res.setHeader('Content-Type', 'image/webp');
  res.setHeader('Cache-Control', 'public, max-age=2592000, s-maxage=31536000, stale-while-revalidate=31536000');
  res.end(r.buf);
};
