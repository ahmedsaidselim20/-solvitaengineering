// Puts a maker's studio photo on a pure-white plate, so only the product shows (the white tile hides the rest).
// /api/pcut?u=<photo link from a maker's site or our /img/cat copies>
// The background (the plain light colour the edges share) is evened out to exactly white and the product is centred.
// A photo whose background is not plain and light (a room, a scene, a dark backdrop) answers 422 and the shop shows no photo.
const sharp = require('sharp');
const OK = /^https:\/\/(download\.se\.com|img\.zid\.store|media\.zid\.store|tecled\.com\.au|huyuelectric\.com|osatim\.com|assets\.hikvision\.com|lh3\.googleusercontent\.com|egytrayelsewedy\.com\/|unitech-ikk\.com\/|image\.made-in-china\.com\/|media\.fischer\.group\/|cdn\.shopify\.com\/s\/files\/1\/0985\/5238\/1716\/|cdn\.shopify\.com\/s\/files\/1\/0095\/4079\/6497\/|cdn\.shopify\.com\/s\/files\/1\/0607\/5970\/3779\/|cdn\.shopify\.com\/s\/files\/1\/0893\/6960\/8513\/|solvitaengineering\.vercel\.app\/)/i;
const MAKER = require('./_osa-photos.json');
const OUT = 800;
module.exports = async (req, res) => {
  const u = String((req.query || {}).u || '');
  const BT = +(req.query || {}).bt || 30, BF = +(req.query || {}).bf || 0.85;
  const fail = (code, why) => { res.statusCode = code; res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=604800'); res.setHeader('Content-Type', 'text/plain'); res.end(why); };
  if (!OK.test(u)) return fail(400, 'source');
  // /img/cat files that are not a maker's real photo are crops from a printed catalogue: no photo rather than a poor one
  const cat = /\/img\/cat\/(_crop\/)?([^/?#]+)\.jpg/i.exec(u);
  if (cat && (cat[1] || !MAKER[cat[2].toLowerCase()])) return fail(422, 'catalogue crop');
  // LUX ONO photos on the maker's site all carry a printed pattern behind the product
  if (cat && /^lux-/i.test(cat[2])) return fail(422, 'patterned background');
  try {
    const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0' } });
    if (!r.ok) return fail(502, 'fetch');
    const src = Buffer.from(await r.arrayBuffer());
    const { data, info } = await sharp(src).rotate().flatten({ background: '#ffffff' }).resize(900, 900, { fit: 'inside', withoutEnlargement: true }).raw().toBuffer({ resolveWithObject: true });
    const W = info.width, H = info.height, C = info.channels, N = W * H;
    // background colour: median of the border pixels
    const border = []; for (let x = 0; x < W; x++) { border.push(x, (H - 1) * W + x); } for (let y = 0; y < H; y++) { border.push(y * W, y * W + W - 1); }
    const med = c => { const a = border.map(i => data[i * C + c]).sort((p, q) => p - q); return a[a.length >> 1]; };
    const bg = [med(0), med(1), med(2)];
    const dist = i => { const o = i * C; const a = data[o] - bg[0], b = data[o + 1] - bg[1], c = data[o + 2] - bg[2]; return Math.sqrt(a * a + b * b + c * c); };
    // plain background? most border pixels must be close to its colour, and it must be light
    const close = border.filter(i => dist(i) < 30).length / border.length;
    const lum = 0.299 * bg[0] + 0.587 * bg[1] + 0.114 * bg[2];
    if (close < 0.85 || lum < 170) return fail(422, 'background not plain');
    if (Math.min(bg[0], bg[1], bg[2]) < 205) return fail(422, 'background not white');
    // the whole outer band (not just the very edge) must be clean: patterns, scenes and shading there mean the photo is dropped
    const bandW = Math.round(W * 0.12), bandH = Math.round(H * 0.12); let bt = 0, bc = 0;
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
      if (x >= bandW && x < W - bandW && y >= bandH && y < H - bandH) continue;
      bt++; if (dist(y * W + x) < BT) bc++;
    }
    if (bc / bt < BF) return fail(422, 'background has a pattern');
    // even the background out to pure white (so it melts into the white tile), then frame the product
    const out = Buffer.alloc(N * 3); let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let i = 0; i < N; i++) {
      const o = i * C, q = i * 3; let far = 0;
      for (let c = 0; c < 3; c++) { let v = data[o + c] * 255 / Math.max(bg[c], 1); if (v > 249) v = 255; out[q + c] = Math.min(255, Math.round(v)); }
      if (dist(i) > 22) { const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    // the product must be one clear shape, not scattered pattern left-overs
    if (x1 < 0 || (x1 - x0) * (y1 - y0) > N * 0.97) return fail(422, 'no product edge');
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, side = Math.round(Math.max(bw, bh) / 0.86);
    // sharp runs resize before extend inside one pipeline, so frame first, then resize the framed square on its own
    const framed = await sharp(out, { raw: { width: W, height: H, channels: 3 } }).extract({ left: x0, top: y0, width: bw, height: bh })
      .extend({ top: Math.floor((side - bh) / 2), bottom: Math.ceil((side - bh) / 2), left: Math.floor((side - bw) / 2), right: Math.ceil((side - bw) / 2), background: '#ffffff' })
      .png().toBuffer();
    const img = await sharp(framed).resize(OUT, OUT, { fit: 'contain', background: '#ffffff' }).webp({ quality: 88 }).toBuffer();
    // self-check before anything reaches a customer: an exact square, and the product clear of every edge
    // (a cropped or squashed photo is never served — the shop then hides that product instead)
    const chk = await sharp(img).flatten({ background: '#ffffff' }).raw().toBuffer({ resolveWithObject: true });
    if (chk.info.width !== OUT || chk.info.height !== OUT) return fail(422, 'self-check: not square');
    const cw = chk.info.width, cc = chk.info.channels, edge = Math.round(OUT * 0.02);
    let touch = 0, tot = 0;
    for (let k = 0; k < OUT; k += 2) for (const [x, y] of [[k, edge], [k, OUT - 1 - edge], [edge, k], [OUT - 1 - edge, k]]) {
      const o = (y * cw + x) * cc; tot++; if (Math.min(chk.data[o], chk.data[o + 1], chk.data[o + 2]) < 236) touch++;
    }
    if (touch / tot > 0.01) return fail(422, 'self-check: product touches the edge');
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Cache-Control', 'public, max-age=2592000, s-maxage=31536000, stale-while-revalidate=31536000');
    res.end(img);
  } catch (e) { fail(422, 'error'); }
};
