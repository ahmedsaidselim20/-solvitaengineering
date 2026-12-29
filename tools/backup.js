// Daily copy of the PUBLIC shop sheet (products, prices, sections, texts, shipping…) and of the photos Ahmed sent from #products, into the branch «backup» (.github/workflows/backup.yml).
// Never the orders book, never costs or customers: this repository is public. usage: node tools/backup.js <folder of the backup branch>
const fs = require('fs'), path = require('path'), OUT = path.resolve(process.argv[2]), SITE = 'https://www.solvitaengineering.com', UA = { 'user-agent': 'SolvitaBackup/1.0' };
const NAME = { products: 'products', settings: 'settings', categories: 'categories', services: 'services', projects: 'projects', texts: 'texts', images: 'images', 'الشحن': 'shipping' };
const lines = t => (t.match(/\n/g) || []).length;
(async () => {
  const r = await fetch(SITE + '/data.json', { headers: UA, signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error('data ' + r.status); const d = await r.json(), dir = path.join(OUT, 'sheet'), ph = path.join(OUT, 'photos'); fs.mkdirSync(dir, { recursive: true }); fs.mkdirSync(ph, { recursive: true });
  for (const k in NAME) { const t = d[k], f = path.join(dir, NAME[k] + '.csv'); if (!t) { if (/^(products|settings|categories)$/.test(k)) throw new Error('empty ' + k); continue; }
    if (fs.existsSync(f) && lines(t) < lines(fs.readFileSync(f, 'utf8')) * 0.6 && !process.env.FORCE) throw new Error(k + ' lost more than a third of its lines: the older copy is kept. If this is right, run the workflow with force.'); }
  for (const k in NAME) if (d[k]) fs.writeFileSync(path.join(dir, NAME[k] + '.csv'), d[k]);
  let n = 0; for (const id of new Set([...d.products.matchAll(/\/ph\/([a-z0-9]{12})\.webp/g)].map(m => m[1]))) { const f = path.join(ph, id + '.webp'); if (fs.existsSync(f)) continue; const q = await fetch(SITE + '/ph/' + id + '.webp', { headers: UA }).catch(() => null); if (q && q.ok) { fs.writeFileSync(f, Buffer.from(await q.arrayBuffer())); n++; } }
  fs.writeFileSync(path.join(OUT, 'vercel.json'), '{"git":{"deploymentEnabled":false}}\n');
  fs.writeFileSync(path.join(OUT, 'README.md'), '# نسخة احتياطية يومية من شيت الموقع\n\nكل ملف في `sheet` صفحة من شيت المنتجات. لو حاجة اتمسحت أو اتبهدلت: افتح الملف، دوس History واختار اليوم اللي قبلها، ونزّله. بعدها في الشيت: File ثم Import ثم Upload، واختار «Insert new sheet(s)» وانقل منه اللي ناقص.\n\n`photos` صور المنتجات اللي اتضافت من شاشة المنتجات.\n\nالطلبات وبيانات العملاء مش هنا: دي في الشيت الخاص على درايف، ونسخها القديمة من File ثم Version history.\n');
  // the copy the page itself falls back to when Google and our server both fail
  if (process.env.SITE_COPY) { const o = {}; for (const k of Object.keys(NAME)) if (d[k]) o[k] = d[k]; o._saved = new Date().toISOString().slice(0, 10); fs.writeFileSync(process.env.SITE_COPY, JSON.stringify(o)); }
  console.log('products', lines(d.products), 'new photos', n);
})().catch(e => { console.error(e.message); process.exit(1); });
