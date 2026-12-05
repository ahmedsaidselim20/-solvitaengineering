// Temporary: reads one listing page of lightingaddress.com (?page=N) and returns sku | name | photo | price for each product. Removed after use.
module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
  const H = { 'user-agent': 'Mozilla/5.0', 'accept-language': 'ar' };
  try {
    const page = +req.query.page || 1;
    const html = await (await fetch('https://lightingaddress.com/products?page=' + page, { headers: H })).text();
    const urls = [...new Set([...html.matchAll(/href="((?:https:\/\/lightingaddress\.com)?\/products\/[^"?#]+)"/g)].map(m => m[1].startsWith('/') ? 'https://lightingaddress.com' + m[1] : m[1]))];
    if (req.query.debug) return res.end(JSON.stringify({ len: html.length, head: html.slice(0, 300), sample: (html.match(/.{0,60}\/products\/.{0,80}/g) || []).slice(0, 6) }));
    const out = await Promise.all(urls.map(async u => {
      try {
        const h = await (await fetch(u, { headers: H })).text();
        const sku = (h.match(/"sku"\s*:\s*"([^"]*)"/) || [])[1] || '';
        const m = h.match(/"@type":\s*"Product"[\s\S]*?"name":\s*"((?:[^"\\]|\\.)*)"[\s\S]*?"image":\s*\[\s*"([^"]+)"/);
        const price = (h.match(/"price"\s*:\s*"?([\d.]+)/) || [])[1] || '';
        return [sku, m ? JSON.parse('"' + m[1] + '"') : '', m ? m[2].replace(/\\\//g, '/') : '', price];
      } catch (e) { return null; }
    }));
    res.end(JSON.stringify({ page, n: urls.length, items: out.filter(Boolean) }));
  } catch (e) { res.statusCode = 502; res.end(JSON.stringify({ error: String(e.message).slice(0, 200) })); }
};
