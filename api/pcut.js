// Cuts a maker's studio photo out of its plain background, pixel-exact, so only the product shows.
// /api/pcut?u=<photo link from a maker's site or our /img/cat copies>
// The background is the plain colour the photo's edges share; it is removed only where it touches the edge
// (so white parts inside the product stay), with a soft anti-aliased rim. A photo whose background is not
// plain (a room, a scene, a gradient) cannot be cut cleanly: it answers 422 and the shop shows no photo.
const sharp = require('sharp');
const OK = /^https:\/\/(img\.zid\.store|media\.zid\.store|tecled\.com\.au|huyuelectric\.com|osatim\.com|solvitaengineering\.vercel\.app\/img\/cat\/)/i;
const OUT = 800;
module.exports = async (req, res) => {
  const u = String((req.query || {}).u || '');
  const fail = (code, why) => { res.statusCode = code; res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=604800'); res.setHeader('Content-Type', 'text/plain'); res.end(why); };
  if (!OK.test(u)) return fail(400, 'source');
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
    // flood-fill the background from the edges
    const T1 = 26, T2 = 70, mask = new Uint8Array(N), st = new Int32Array(N); let sp = 0;
    for (const i of border) if (!mask[i] && dist(i) < T1) { mask[i] = 1; st[sp++] = i; }
    while (sp) { const i = st[--sp], x = i % W, y = (i / W) | 0;
      if (x > 0 && !mask[i - 1] && dist(i - 1) < T1) { mask[i - 1] = 1; st[sp++] = i - 1; }
      if (x < W - 1 && !mask[i + 1] && dist(i + 1) < T1) { mask[i + 1] = 1; st[sp++] = i + 1; }
      if (y > 0 && !mask[i - W] && dist(i - W) < T1) { mask[i - W] = 1; st[sp++] = i - W; }
      if (y < H - 1 && !mask[i + W] && dist(i + W) < T1) { mask[i + W] = 1; st[sp++] = i + W; } }
    let gone = 0; for (let i = 0; i < N; i++) gone += mask[i];
    if (gone < N * 0.12 || gone > N * 0.985) return fail(422, 'no clean edge');
    // alpha: background 0; a soft rim on product pixels that touch the background; the rest solid
    const out = Buffer.alloc(N * 4); let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let i = 0; i < N; i++) {
      const o = i * C, q = i * 4; out[q] = data[o]; out[q + 1] = data[o + 1]; out[q + 2] = data[o + 2];
      let a = 255;
      if (mask[i]) a = 0;
      else { const x = i % W, y = (i / W) | 0;
        const near = (x > 0 && mask[i - 1]) || (x < W - 1 && mask[i + 1]) || (y > 0 && mask[i - W]) || (y < H - 1 && mask[i + W]);
        if (near) { const d = dist(i); a = Math.max(0, Math.min(255, Math.round((d - T1) / (T2 - T1) * 255))); if (a < 255) { // un-mix the background from the rim colour
            const f = a / 255 || 1; for (let c = 0; c < 3; c++) out[q + c] = Math.max(0, Math.min(255, Math.round((data[o + c] - bg[c] * (1 - f)) / f))); } } }
      out[q + 3] = a;
      if (a > 24) { const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < 0) return fail(422, 'empty');
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, side = Math.round(Math.max(bw, bh) / 0.84);
    const img = await sharp(out, { raw: { width: W, height: H, channels: 4 } }).extract({ left: x0, top: y0, width: bw, height: bh })
      .extend({ top: Math.floor((side - bh) / 2), bottom: Math.ceil((side - bh) / 2), left: Math.floor((side - bw) / 2), right: Math.ceil((side - bw) / 2), background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .resize(OUT, OUT).webp({ quality: 88, alphaQuality: 95 }).toBuffer();
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Cache-Control', 'public, max-age=2592000, s-maxage=31536000, stale-while-revalidate=31536000');
    res.end(img);
  } catch (e) { fail(422, 'error'); }
};
