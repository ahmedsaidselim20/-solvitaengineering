// Temporary: lists osatim.com products (sku, name, image URLs) to match catalogue photos. Removed after use.
module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  const out = [];
  for (let p = 1; p <= 10; p++) {
    const r = await fetch('https://osatim.com/wp-json/wc/store/v1/products?per_page=100&page=' + p, { headers: { 'user-agent': 'Mozilla/5.0' } });
    if (!r.ok) break;
    const a = await r.json(); if (!a.length) break;
    a.forEach(x => out.push([x.id, x.sku || '', (x.name || '').replace(/\s+/g, ' '), (x.images || []).map(i => i.src).join(' ')].join(' | ')));
  }
  res.end(out.length + '\n' + out.join('\n'));
};
