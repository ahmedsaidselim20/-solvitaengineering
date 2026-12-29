// Cuts a product photo out of its background, so every product sits on the same white studio plate.
// Model: u2netp (the small model from the open-source rembg project), run with onnxruntime-web (WebAssembly).
// Input: ?u=<https image link>. Output: an 800x800 transparent PNG with the product centred at a fixed size. JPEG and PNG photos only;
// anything else answers 415 and the shop falls back to the photo as it is. Each result is cached at the edge.
const path = require('path'), fs = require('fs');
const { jpeg, UPNG } = require('./_cut/pix.js');
const MAX = 8 * 1024 * 1024, WORK = 900, OUT = 800, FILL = 0.8, S = 320, MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];
let sessP = null, ORT = null;
function session() {
  if (!sessP) sessP = (async () => {
    ORT = require('./_cut/ort/ort.bundle.js');
    ORT.env.wasm.numThreads = 1;
    ORT.env.wasm.wasmPaths = path.join(__dirname, '_cut', 'ort') + path.sep;
    return ORT.InferenceSession.create(fs.readFileSync(path.join(__dirname, '_cut', 'u2netp.onnx')));
  })().catch(e => { sessP = null; throw e; });
  return sessP;
}
function decode(buf) {
  if (buf[0] === 0xFF && buf[1] === 0xD8) { const j = jpeg.decode(buf, { useTArray: true, maxMemoryUsageInMB: 600, formatAsRGBA: true }); return { w: j.width, h: j.height, d: j.data }; }
  if (buf[0] === 0x89 && buf[1] === 0x50) { const p = UPNG.decode(buf); return { w: p.width, h: p.height, d: new Uint8Array(UPNG.toRGBA8(p)[0]) }; }
  return null;
}
function half(im) { // 2x2 average, RGBA
  const w = im.w >> 1, h = im.h >> 1, s = im.d, o = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) {
    const a = ((2 * y) * im.w + 2 * x) * 4 + c, b = a + im.w * 4;
    o[(y * w + x) * 4 + c] = (s[a] + s[a + 4] + s[b] + s[b + 4] + 2) >> 2;
  }
  return { w, h, d: o };
}
function bilinear(im, W, H, ch) {
  const o = new Uint8Array(W * H * ch), sx = im.w / W, sy = im.h / H;
  for (let y = 0; y < H; y++) {
    const fy = Math.min(im.h - 1, Math.max(0, (y + 0.5) * sy - 0.5)), y0 = Math.floor(fy), y1 = Math.min(im.h - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < W; x++) {
      const fx = Math.min(im.w - 1, Math.max(0, (x + 0.5) * sx - 0.5)), x0 = Math.floor(fx), x1 = Math.min(im.w - 1, x0 + 1), tx = fx - x0;
      for (let c = 0; c < ch; c++) {
        const p = (i, j) => im.d[(i * im.w + j) * ch + c];
        o[(y * W + x) * ch + c] = Math.round((p(y0, x0) * (1 - tx) + p(y0, x1) * tx) * (1 - ty) + (p(y1, x0) * (1 - tx) + p(y1, x1) * tx) * ty);
      }
    }
  }
  return { w: W, h: H, d: o };
}
function shrink(im, W, H) { while (im.w >= W * 2 && im.h >= H * 2) im = half(im); return bilinear(im, W, H, 4); }
async function cutout(buf) {
  let im = decode(buf); if (!im) return null;
  const k = Math.min(1, WORK / Math.max(im.w, im.h));
  if (k < 1) im = shrink(im, Math.max(1, Math.round(im.w * k)), Math.max(1, Math.round(im.h * k)));
  // flatten any existing transparency onto white before the model looks at it
  const W = im.w, H = im.h, rgb = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) { const a = im.d[i * 4 + 3] / 255; for (let c = 0; c < 3; c++) rgb[i * 4 + c] = Math.round(im.d[i * 4 + c] * a + 255 * (1 - a)); rgb[i * 4 + 3] = 255; }
  const base = { w: W, h: H, d: rgb }, small = shrink(base, S, S);
  let mx = 1; for (let i = 0; i < S * S; i++) for (let c = 0; c < 3; c++) if (small.d[i * 4 + c] > mx) mx = small.d[i * 4 + c];
  const inp = new Float32Array(3 * S * S);
  for (let i = 0; i < S * S; i++) for (let c = 0; c < 3; c++) inp[c * S * S + i] = (small.d[i * 4 + c] / mx - MEAN[c]) / STD[c];
  const sess = await session(), feeds = {}; feeds[sess.inputNames[0]] = new ORT.Tensor('float32', inp, [1, 3, S, S]);
  const pred = (await sess.run(feeds))[sess.outputNames[0]].data;
  let mi = Infinity, ma = -Infinity; for (let i = 0; i < S * S; i++) { if (pred[i] < mi) mi = pred[i]; if (pred[i] > ma) ma = pred[i]; }
  const m = new Uint8Array(S * S); for (let i = 0; i < S * S; i++) m[i] = Math.round((pred[i] - mi) / ((ma - mi) || 1) * 255);
  const mask = bilinear({ w: S, h: S, d: m }, W, H, 1).d;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (mask[y * W + x] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  // every product ends up the same size: centred on a square canvas, filling 80% of it
  const ow = x1 - x0 + 1, oh = y1 - y0 + 1, obj = new Uint8Array(ow * oh * 4);
  for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
    const si = (y0 + y) * W + (x0 + x), di = (y * ow + x) * 4;
    obj[di] = rgb[si * 4]; obj[di + 1] = rgb[si * 4 + 1]; obj[di + 2] = rgb[si * 4 + 2]; obj[di + 3] = mask[si];
  }
  const k2 = Math.min(OUT * FILL / ow, OUT * FILL / oh, 6), tw = Math.max(1, Math.round(ow * k2)), th = Math.max(1, Math.round(oh * k2));
  let fit = { w: ow, h: oh, d: obj }; while (fit.w >= tw * 2 && fit.h >= th * 2) fit = half(fit); fit = bilinear(fit, tw, th, 4);
  const out = new Uint8Array(OUT * OUT * 4), ox = (OUT - tw) >> 1, oy = (OUT - th) >> 1;
  for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) { const si = (y * tw + x) * 4, di = ((oy + y) * OUT + ox + x) * 4; out[di] = fit.d[si]; out[di + 1] = fit.d[si + 1]; out[di + 2] = fit.d[si + 2]; out[di + 3] = fit.d[si + 3]; }
  return Buffer.from(UPNG.encode([out.buffer], OUT, OUT, 0));
}
module.exports = async (req, res) => {
  if (req.method === 'POST') return require('./_prods.js').photoCall(req, res, cutout); // the owner's own product photo (#products)
  let url;
  try { url = new URL(String((req.query && req.query.u) || '')); } catch (e) { url = null; }
  const net = require('./_net.js'); if (!url || url.protocol !== 'https:') { res.statusCode = 400; return res.end('bad url'); } if (net.many('cut' + net.ipOf(req), 120)) { res.statusCode = 429; return res.end('busy'); }
  // Google image links (Drive photos) come back as WebP unless asked for JPEG with -rj
  if (/(^|\.)googleusercontent\.com$/i.test(url.hostname)) {
    let s2 = url.toString();
    if (/=w\d+/.test(s2)) { if (!/-r[jpw]\b/.test(s2)) s2 = s2.replace(/(=w\d+(?:-h\d+)?)/, '$1-rj'); } else s2 += '=w1600-rj';
    url = new URL(s2);
  }
  try {
    const r = await net.photo(url.toString(), { 'user-agent': 'Mozilla/5.0 (Solvita shop images)', accept: 'image/jpeg,image/png;q=0.9,*/*;q=0.5' }, MAX), buf = r.buf;
    if (r.status === 400 || r.status === 413) { res.statusCode = r.status; return res.end(r.status === 400 ? 'bad url' : 'too large'); }
    if (r.status !== 200 || !/^image\//i.test(r.type)) { res.statusCode = 502; return res.end('not an image'); }
    const png = await cutout(buf);
    if (!png) { res.statusCode = 415; return res.end('cannot cut this image'); }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=31536000, stale-while-revalidate=604800');
    res.end(png);
  } catch (e) {
    res.statusCode = 500; res.end('cut failed');
  }
};
module.exports.cutout = cutout;
