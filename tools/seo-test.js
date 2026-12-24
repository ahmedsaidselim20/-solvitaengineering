// node tools/seo-test.js products.csv categories.csv [outdir] : builds the search pages from local CSV files and checks them
const fs = require('fs'), s = require('../api/_seo.js'), d = s.build(fs.readFileSync(process.argv[2], 'utf8'), fs.readFileSync(process.argv[3], 'utf8'));
console.log(d.products.length + ' products,', d.cats.length + ' sections'); let bad = 0;
d.products.forEach(p => { const h = s.product(d, p.id); if (!h || /undefined|NaN|\[object/.test(h.replace(/<style>[\s\S]*?<\/style>/, ''))) { bad++; if (bad < 6) console.log('bad', p.id); } });
d.cats.forEach(c => { if (/undefined|NaN/.test(s.category(d, c.id))) { bad++; console.log('bad', c.id); } });
console.log('bad pages:', bad); const out = process.argv[4]; if (out) { const w = (n, x) => fs.writeFileSync(out + '/' + n, x); w('catalog.html', s.catalog(d)); w('sitemap.xml', s.sitemap(d)); d.cats.forEach(c => w('c-' + c.id + '.html', s.category(d, c.id))); ['sv-3-red', 'smart-lock-1', d.products[0].id].concat(d.products.filter(p => p.usd).slice(0, 1).map(p => p.id)).forEach(i => { const h = s.product(d, i); if (h) w('p-' + i + '.html', h); }); }
process.exit(bad ? 1 : 0);
