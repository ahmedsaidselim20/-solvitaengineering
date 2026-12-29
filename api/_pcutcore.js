// Core of the white-plate photo maker, shared by /api/pcut (live) and tools/bake.js (pre-made files).
// make(u, BT, BF) -> { buf } (webp), or { code, why }. Code 502 = the photo could not be fetched (try again later);
// any other code is a final answer: no clean photo for this link.
const sharp = require('sharp');
const fs = require('fs'), path = require('path');
const OK = /^https:\/\/(www\.theben\.de\/ocsmedia\/|cdn\.webshopapp\.com\/shops\/285094\/files\/|www\.berrybase\.de\/media\/|download\.se\.com\/|img\.zid\.store\/|media\.zid\.store\/|tecled\.com\.au\/|huyuelectric\.com\/|osatim\.com\/|assets\.hikvision\.com\/|lh3\.googleusercontent\.com\/|egytrayelsewedy\.com\/|unitech-ikk\.com\/|image\.made-in-china\.com\/|media\.fischer\.group\/|cdn\.shopify\.com\/s\/files\/1\/0985\/5238\/1716\/|cdn\.shopify\.com\/s\/files\/1\/0095\/4079\/6497\/|cdn\.shopify\.com\/s\/files\/1\/0607\/5970\/3779\/|cdn\.shopify\.com\/s\/files\/1\/0813\/6602\/4410\/|cdn\.shopify\.com\/s\/files\/1\/0704\/4972\/5740\/|cdn\.shopify\.com\/s\/files\/1\/0893\/6960\/8513\/|cdn\.shopify\.com\/s\/files\/1\/0666\/0636\/6969\/|solvitaengineering\.vercel\.app\/)/i;
const MAKER = require('./_osa-photos.json');
const OUT = 800;
async function make(u, BT, BF) {
  BT = BT || 30; BF = BF || 0.85; const own = Buffer.isBuffer(u) ? u : null; if (own) u = 'own:'; // a photo Ahmed sent from his phone (_prods.js)
  // /img/cat files that are not a maker's real photo are crops from a printed catalogue: no photo rather than a poor one
  const cat = /\/img\/cat\/(_crop\/)?([^/?#]+)\.jpg/i.exec(u);
  if (cat && (cat[1] || !MAKER[cat[2].toLowerCase()])) return { code: 422, why: 'catalogue crop' };
  // LUX ONO photos on the maker's site all carry a printed pattern behind the product
  if (cat && /^lux-/i.test(cat[2])) return { code: 422, why: 'patterned background' };
  try {
    let src;
    // our own catalogue copies sit in the repo: read the file when it is there instead of calling our own site
    const lm = /^https:\/\/solvitaengineering\.vercel\.app\/(img\/cat\/[\w.-]+)$/.exec(u), lf = lm && path.join(__dirname, '..', lm[1]);
    if (own) src = own;
    else if (lf && fs.existsSync(lf)) src = fs.readFileSync(lf);
    else if (lm && cat) {
      // a maker photo that /img/cat/<code>.jpg passes through (api/osa.js): ask it directly, no call to our own site
      const got = await new Promise(resolve => {
        const res = { statusCode: 200, setHeader() {}, end(b) { resolve(b && Buffer.isBuffer(b) ? { buf: b } : { status: this.statusCode }); } };
        require('./osa.js')({ query: { img: cat[2] } }, res).catch(() => resolve({ status: 500 }));
      });
      if (!got.buf) return { code: 502, why: 'maker photo not available' };
      src = got.buf;
    } else {
      const r = await fetch(u, { headers: { 'user-agent': /^https:\/\/download\.se\.com\//.test(u) ? 'Mozilla/5.0 (Solvita shop images)' : 'Mozilla/5.0', accept: 'image/webp,image/png,image/jpeg,image/*;q=0.8' }, signal: AbortSignal.timeout(25000) });
      if (!r.ok) return { code: r.status === 404 || r.status === 403 || r.status === 410 ? 404 : 502, why: 'fetch ' + r.status };
      src = Buffer.from(await r.arrayBuffer());
    }
    // These shops' photos (Theben, Avatto) are cut out right to the product's edge (transparent): give them a white margin first
    if (/^https:\/\/(www\.theben\.de|cdn\.webshopapp\.com|www\.berrybase\.de)\//.test(u)) {
      const md = await sharp(src).metadata(), mg = Math.round(Math.max(md.width, md.height) * 0.25);
      src = await sharp(src).flatten({ background: '#ffffff' }).extend({ top: mg, bottom: mg, left: mg, right: mg, background: '#ffffff' }).png().toBuffer();
    }
    // El Sewedy shop and Schneider: many products fill their photo to the edge; with four white corners they get a white margin first (dark photos do not)
    if (own || /^https:\/\/(download\.se\.com\/|cdn\.shopify\.com\/s\/files\/1\/0704\/4972\/5740\/)/.test(u)) {
      const { data: d0, info: i0 } = await sharp(src).rotate().flatten({ background: '#ffffff' }).resize(64, 64, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true }), k = i0.channels;
      const white = [0, 63, 63 * 64, 64 * 64 - 1].every(i => Math.min(d0[i * k], d0[i * k + 1], d0[i * k + 2]) > 238);
      if (white) { const b0 = await sharp(src).rotate().flatten({ background: '#ffffff' }).png().toBuffer(), md = await sharp(b0).metadata(), mg = Math.round(Math.max(md.width, md.height) * 0.2); src = await sharp(b0).extend({ top: mg, bottom: mg, left: mg, right: mg, background: '#ffffff' }).png().toBuffer(); }
    }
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
    if (close < 0.85 || lum < 170) return { code: 422, why: 'background not plain' };
    if (Math.min(bg[0], bg[1], bg[2]) < 205) return { code: 422, why: 'background not white' };
    // the whole outer band (not just the very edge) must be clean: patterns, scenes and shading there mean the photo is dropped
    const bandW = Math.round(W * 0.12), bandH = Math.round(H * 0.12); let bt = 0, bc = 0;
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
      if (x >= bandW && x < W - bandW && y >= bandH && y < H - bandH) continue;
      bt++; if (dist(y * W + x) < BT) bc++;
    }
    if (bc / bt < BF) return { code: 422, why: 'background has a pattern' };
    // even the background out to pure white (so it melts into the white tile), then frame the product
    const out = Buffer.alloc(N * 3); let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let i = 0; i < N; i++) {
      const o = i * C, q = i * 3; let far = 0;
      for (let c = 0; c < 3; c++) { let v = data[o + c] * 255 / Math.max(bg[c], 1); if (v > 249) v = 255; out[q + c] = Math.min(255, Math.round(v)); }
      if (dist(i) > 22) { const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    // the product must be one clear shape, not scattered pattern left-overs
    if (x1 < 0 || (x1 - x0) * (y1 - y0) > N * 0.97) return { code: 422, why: 'no product edge' };
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, side = Math.round(Math.max(bw, bh) / 0.86);
    // sharp runs resize before extend inside one pipeline, so frame first, then resize the framed square on its own
    const framed = await sharp(out, { raw: { width: W, height: H, channels: 3 } }).extract({ left: x0, top: y0, width: bw, height: bh })
      .extend({ top: Math.floor((side - bh) / 2), bottom: Math.ceil((side - bh) / 2), left: Math.floor((side - bw) / 2), right: Math.ceil((side - bw) / 2), background: '#ffffff' })
      .png().toBuffer();
    const img = await sharp(framed).resize(OUT, OUT, { fit: 'contain', background: '#ffffff' }).webp({ quality: 88 }).toBuffer();
    // self-check before anything reaches a customer: an exact square, and the product clear of every edge
    // (a cropped or squashed photo is never served — the shop then hides that product instead)
    const chk = await sharp(img).flatten({ background: '#ffffff' }).raw().toBuffer({ resolveWithObject: true });
    if (chk.info.width !== OUT || chk.info.height !== OUT) return { code: 422, why: 'self-check: not square' };
    const cw = chk.info.width, cc = chk.info.channels, edge = Math.round(OUT * 0.02);
    let touch = 0, tot = 0;
    for (let k = 0; k < OUT; k += 2) for (const [x, y] of [[k, edge], [k, OUT - 1 - edge], [edge, k], [OUT - 1 - edge, k]]) {
      const o = (y * cw + x) * cc; tot++; if (Math.min(chk.data[o], chk.data[o + 1], chk.data[o + 2]) < 236) touch++;
    }
    if (touch / tot > 0.01) return { code: 422, why: 'self-check: product touches the edge' };
    return { buf: img };
  } catch (e) { return { code: 422, why: 'error' }; }
}
module.exports = { make, OK };
