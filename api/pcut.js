// Puts a maker's studio photo on a pure-white plate, so only the product shows (the white tile hides the rest).
// /api/pcut?u=<photo link from a maker's site or our /img/cat copies>
// The background (the plain light colour the edges share) is evened out to exactly white and the product is centred.
// A photo whose background is not plain and light (a room, a scene, a dark backdrop) answers 422 and the shop shows no photo.
const sharp = require('sharp');
const OK = /^https:\/\/(img\.zid\.store|media\.zid\.store|tecled\.com\.au|huyuelectric\.com|osatim\.com|lh3\.googleusercontent\.com|solvitaengineering\.vercel\.app\/)/i;
const MAKER = require('./_osa-photos.json');
const OUT = 800;
module.exports = async (req, res) => {
  const u = String((req.query || {}).u || '');
  const fail = (code, why) => { res.statusCode = code; res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=604800'); res.setHeader('Content-Type', 'text/plain'); res.end(why); };
  if (!OK.test(u)) return fail(400, 'source');
  // /img/cat files that are not a maker's real photo are crops from a printed catalogue: no photo rather than a poor one
  const cat = /\/img\/cat\/(_crop\/)?([^/?#]+)\.jpg/i.exec(u);
  if (cat && (cat[1] || !MAKER[cat[2].toLowerCase()])) return fail(422, 'catalogue crop');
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
      bt++; if (dist(y * W + x) < 14) bc++;
    }
    if (bc / bt < 0.93) return fail(422, 'background has a pattern');
    // even the background out to pure white (so it melts into the white tile), then frame the product
    const out = Buffer.alloc(N * 3); let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let i = 0; i < N; i++) {
      const o = i * C, q = i * 3; let far = 0;
      for (let c = 0; c < 3; c++) { let v = data[o + c] * 255 / Math.max(bg[c], 1); if (v > 249) v = 255; out[q + c] = Math.min(255, Math.round(v)); }
      if (dist(i) > 22) { const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    // wipe light background patterns and soft shading: every light, colourless pixel connected to the edge turns pure white
    // (white parts of the product inside that region turn white too, which on the white plate looks the same)
    const light = i => { const q = i * 3, r = out[q], g = out[q + 1], b = out[q + 2]; return Math.min(r, g, b) >= 198 && Math.max(r, g, b) - Math.min(r, g, b) < 22; };
    const wipe = new Uint8Array(N), stk = new Int32Array(N); let sp = 0;
    for (const i of border) if (!wipe[i] && light(i)) { wipe[i] = 1; stk[sp++] = i; }
    while (sp) { const i = stk[--sp], x = i % W, y = (i / W) | 0;
      if (x > 0 && !wipe[i - 1] && light(i - 1)) { wipe[i - 1] = 1; stk[sp++] = i - 1; }
      if (x < W - 1 && !wipe[i + 1] && light(i + 1)) { wipe[i + 1] = 1; stk[sp++] = i + 1; }
      if (y > 0 && !wipe[i - W] && light(i - W)) { wipe[i - W] = 1; stk[sp++] = i - W; }
      if (y < H - 1 && !wipe[i + W] && light(i + W)) { wipe[i + W] = 1; stk[sp++] = i + W; } }
    x0 = W; y0 = H; x1 = -1; y1 = -1;
    for (let i = 0; i < N; i++) {
      if (wipe[i]) { out[i * 3] = out[i * 3 + 1] = out[i * 3 + 2] = 255; continue; }
      const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    // the product must be one clear shape, not scattered pattern left-overs
    if (x1 < 0 || (x1 - x0) * (y1 - y0) > N * 0.97) return fail(422, 'no product edge');
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, side = Math.round(Math.max(bw, bh) / 0.86);
    const img = await sharp(out, { raw: { width: W, height: H, channels: 3 } }).extract({ left: x0, top: y0, width: bw, height: bh })
      .extend({ top: Math.floor((side - bh) / 2), bottom: Math.ceil((side - bh) / 2), left: Math.floor((side - bw) / 2), right: Math.ceil((side - bw) / 2), background: '#ffffff' })
      .resize(OUT, OUT).webp({ quality: 88 }).toBuffer();
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Cache-Control', 'public, max-age=2592000, s-maxage=31536000, stale-while-revalidate=31536000');
    res.end(img);
  } catch (e) { fail(422, 'error'); }
};
