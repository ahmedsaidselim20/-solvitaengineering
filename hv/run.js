// Product photos for the camera section: Dahua's own product pages and the shops' photo files, fetched once, one at a time, honest name
const fs = require('fs'), sharp = require('sharp'); const UA = 'Mozilla/5.0 (compatible; SolvitaShopPhotos/1.0; +https://www.solvitaengineering.com)';
const nap = ms => new Promise(r => setTimeout(r, ms)); const W = JSON.parse(fs.readFileSync('hv/want.json'));
const get = async u => { const r = await fetch(u, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(40000) }); if (!r.ok) throw new Error(r.status); return r; };
(async () => {
  fs.mkdirSync('hv/im', { recursive: true }); const pg = {}, seen = {};
  for (const [k, us] of Object.entries(W.pages)) { for (const u of us) { try { const r = await get(u), h = await r.text(); if (/captcha/i.test(h.slice(0, 600))) { console.log('check page', k); break; }
      const l = {}; for (const m of h.matchAll(/https?:\/\/material(?:file)?\.dahuasecurity\.com\/[^"'\\\s)>]+?\.(?:png|jpg|jpeg|webp)/gi)) l[m[0]] = (l[m[0]] || 0) + 1; const t = (/<title>([^<]*)/.exec(h) || [])[1]; if (Object.keys(l).length) { pg[k] = { u: r.url, t, l }; Object.keys(l).forEach(x => { seen[x] = (seen[x] || 0) + 1; }); break; } } catch (e) { console.log(k, u, e.message); } await nap(900); } await nap(900); }
  const np = Object.keys(pg).length; const pick = {};
  for (const k in pg) { const c = Object.entries(pg[k].l).filter(([u]) => seen[u] < Math.max(6, np * .15)).map(([u, n]) => [u, n, /ProductImage/i.test(u) ? 5 : 0]).sort((a, b) => (b[1] + b[2]) - (a[1] + a[2])); pick[k] = { page: pg[k].u, title: pg[k].t, imgs: c.slice(0, 6).map(x => x[0]) }; }
  const all = {}; for (const k in pick) all[k] = pick[k].imgs.slice(0, 3); for (const k in W.img) all[k] = (all[k] || []).concat(W.img[k]);
  const out = {}, done = {}; let n = 0;
  for (const k in all) for (const u of all[k]) { try { if (!done[u]) { const b = Buffer.from(await (await get(u)).arrayBuffer()), md = await sharp(b).metadata(), f = 'hv/im/' + (++n) + '.webp'; await sharp(b).flatten({ background: '#fff' }).resize(900, 900, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 90 }).toFile(f); done[u] = [f, md.width, md.height, !!md.hasAlpha]; await nap(250); } (out[k] = out[k] || []).push([u, ...done[u]]); } catch (e) { console.log('img', k, u, e.message); } }
  fs.writeFileSync('hv/photos.json', JSON.stringify({ pick, out })); console.log('pages', np, 'photos', n, 'models', Object.keys(out).length);
})();
