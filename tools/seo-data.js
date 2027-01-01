// node tools/seo-data.js <out.json> : works out the products for the search pages (api/_seo.js) ONCE, on GitHub's machine.
// Before 2027-01-01 every cold start on Vercel did this sum again (about a second of computing each time, 4,900 products),
// and the free plan's computing time nearly ran out. The workflow `seo` keeps the result in the branch «seo-data», which Vercel does not deploy.
const fs = require('fs'), path = require('path'); process.chdir(path.join(__dirname, '..'));
const s = require('../api/_seo.js');
(async () => {
  const d = await s.fresh(); if (d.products.length < 1000 || d.cats.length < 15) throw new Error('few products: ' + d.products.length);
  const t = s.pack(d), out = process.argv[2]; let old = ''; try { old = fs.readFileSync(out, 'utf8'); } catch (e) {}
  const n = old ? (JSON.parse(old).products || []).length : 0; if (n && d.products.length < n * 0.7) throw new Error('many products are gone: ' + n + ' -> ' + d.products.length);
  fs.writeFileSync(out, t); console.log(d.products.length + ' products, ' + d.cats.length + ' sections, ' + (t.length / 1e6).toFixed(1) + ' MB');
})().catch(e => { console.error(e); process.exit(1); });
