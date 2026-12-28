// Public price lists of Egyptian camera shops, read once, slowly, with an honest name. A shop that refuses is skipped.
const fs = require('fs'), UA = 'SolvitaPriceCheck/1.0 (+https://www.solvitaengineering.com)';
const nap = ms => new Promise(r => setTimeout(r, ms));
async function get(u, json) { for (let n = 0; ; n++) { let r; try { r = await fetch(u, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(40000) }); } catch (e) { if (n > 1) throw e; await nap(3000); continue; } if (r.ok) return json ? r.json() : r.text(); if (n > 1 || (r.status !== 429 && r.status < 500)) throw new Error(r.status + ' ' + u); await nap(4000 * (n + 1)); } }
const blocked = {}; async function robots(b) { try { const t = await get(b + '/robots.txt'); const g = t.split(/user-agent:/i).filter(x => /^\s*\*/.test(x)).join('\n'); blocked[b] = (g.match(/^\s*disallow:\s*(\S+)/gim) || []).map(x => x.replace(/.*?:\s*/, '')); console.log(b, 'robots', blocked[b].slice(0, 25).join(' ')); } catch (e) { blocked[b] = []; console.log(b, 'robots?', e.message); } }
const free = (b, p) => !blocked[b].some(d => d && new RegExp('^' + d.replace(/[.+^${}()|[\]\\?]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$')).test(p));
async function woo(name, b, qs) {
  const pp = () => free(b, '/wp-json/wc/store/v1/products?per_page=100&page=1') ? 100 : 10;
  await robots(b); const N = pp(), path = (q, p) => '/wp-json/wc/store/v1/products?' + (N === 100 ? 'per_page=100&' : '') + 'page=' + p + '&' + q; console.log(name, 'page size', N); if (!free(b, path(qs[0], 1))) return console.log(name, 'not allowed'); const all = {};
  for (const q of qs) for (let p = 1; p < 90; p++) { let j; try { j = await get(b + path(q, p), true); } catch (e) { console.log(name, q, p, e.message); break; }
    j.forEach(x => { all[x.id] = { id: x.id, name: x.name, sku: x.sku, url: x.permalink, price: x.prices && +x.prices.price / 10 ** (x.prices.currency_minor_unit || 0), reg: x.prices && +x.prices.regular_price / 10 ** (x.prices.currency_minor_unit || 0), cur: x.prices && x.prices.currency_code, stock: x.is_in_stock, cats: (x.categories || []).map(c => c.name), tags: (x.tags || []).map(c => c.name), brands: (x.brands || []).map(c => c.name), imgs: (x.images || []).map(i => i.src), short: String(x.short_description || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 700), attrs: (x.attributes || []).map(a => a.name + '=' + (a.terms || []).map(t => t.name).join(',')) }; });
    console.log(name, q, p, j.length); if (j.length < N) break; await nap(1500); }
  fs.writeFileSync('hv/' + name + '.json', JSON.stringify(Object.values(all), null, 0)); console.log(name, 'total', Object.keys(all).length);
}
async function dolink() {
  const b = 'https://dolinkegypt.com'; await robots(b); if (!free(b, '/en/shop/')) return console.log('dolink not allowed');
  const h0 = await get(b + '/en/shop/category/hd-cameras-security-products-egypt-107'), cats = {}; for (const m of h0.matchAll(/href="((?:\/en)?\/shop\/category\/([^"?]+))"[^>]*>([\s\S]{0,200}?)<\/a>/g)) cats[m[1]] = m[3].replace(/<[^>]+>/g, '').trim();
  for (const m of h0.matchAll(/(?:data-link-href|value)="((?:\/en)?\/shop\/category\/[^"?]+)"/g)) cats[m[1]] = cats[m[1]] || '';
  console.log('dolink cats', JSON.stringify(cats)); fs.writeFileSync('hv/dolink-cat.html', h0); const out = [];
  const want = Object.keys(cats).filter(c => /camera|nvr|dvr|cctv|monitor|switch|storage|hard|security|intercom|recorder/i.test(c + cats[c])); if (!want.length) want.push('/en/shop/category/hd-cameras-security-products-egypt-107');
  for (const c of want) for (let p = 1; p < 15; p++) { let h; try { h = await get(b + c.replace(/\/$/, '') + (p > 1 ? '/page/' + p : '')); } catch (e) { console.log(c, p, e.message); break; }
    const bits = h.split(/<form[^>]*action="\/(?:en\/)?shop\/cart\/update"/).slice(1); let n = 0;
    bits.forEach(t => { const u = /href="(\/(?:en\/)?shop\/[^"]+)"/.exec(t), im = /src="(\/web\/image\/product[^"]+)"/.exec(t), pr = [...t.matchAll(/oe_currency_value">([\d,.]+)</g)].map(x => +x[1].replace(/,/g, '')); const tx = t.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#34;|&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().slice(0, 500); if (u) { n++; out.push({ cat: c, url: b + u[1], img: im && b + im[1].replace(/&amp;/g, '&'), prices: pr, text: tx }); } });
    console.log(c, p, n); if (!new RegExp('/page/' + (p + 1) + '\\b').test(h)) break; await nap(1500); }
  fs.writeFileSync('hv/dolink.json', JSON.stringify(out)); console.log('dolink total', out.length);
}
async function more() {
  const b = 'https://dolinkegypt.com'; await robots(b); const out = [];
  const read = async (c, from, max) => { for (let p = from; p <= max; p++) { const pt = c + (p > 1 ? '/page/' + p : ''); if (!free(b, pt)) return console.log('no', pt); let h; try { h = await get(b + pt); } catch (e) { console.log(pt, e.message); break; }
    let n = 0; h.split(/<form[^>]*action="\/(?:en\/)?shop\/cart\/update"/).slice(1).forEach(t => { const u = /href="(\/(?:en\/)?shop\/[^"]+)"/.exec(t), pr = [...t.matchAll(/oe_currency_value">([\d,.]+)</g)].map(x => +x[1].replace(/,/g, '')); const tx = t.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#34;|&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().slice(0, 500); if (u) { n++; out.push({ cat: c, url: b + u[1], prices: pr, text: tx }); } });
    console.log(c, p, n); if (!new RegExp('/page/' + (p + 1) + '\\b').test(h)) break; await nap(1200); } };
  await read('/en/shop/category/hikvision-security-products-egypt-11', 15, 60);
  fs.writeFileSync('hv/dolink2.json', JSON.stringify(out)); console.log('more', out.length);
}
async function maps(name, b, list) { await robots(b); const seen = new Set(), all = []; const q = [...list]; const t = await get(b + '/robots.txt').catch(() => ''); [...t.matchAll(/sitemap:\s*(\S+)/gi)].forEach(m => q.push(m[1])); while (q.length && seen.size < 60) { const u = q.shift(); if (seen.has(u)) continue; seen.add(u); try { const x = await get(u), l = [...x.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map(m => m[1].replace(/&amp;/g, '&')); console.log('map', u, l.length); l.forEach(v => /\.xml/i.test(v) ? q.push(v) : all.push(v)); } catch (e) { console.log('map', u, e.message); } await nap(800); } fs.writeFileSync('hv/map-' + name + '.txt', all.filter(u => /product/i.test(u)).join('\n')); console.log(name, 'urls', all.length); }
async function peek(u) { try { const h = await get(u); console.log('PEEK', u, h.length, (h.match(/og:image"[^>]*content="[^"]+"/) || [])[0], [...new Set(h.match(/https?:\/\/[^"'\s)]+\.(?:png|jpg|webp)/gi) || [])].slice(0, 12).join(' ')); } catch (e) { console.log('PEEK', u, e.message); } }
(async () => {
  for (const f of [more, () => maps('hik', 'https://www.hikvision.com', ['https://www.hikvision.com/sitemap.xml', 'https://www.hikvision.com/en/sitemap.xml']), () => maps('dahua', 'https://www.dahuasecurity.com', ['https://www.dahuasecurity.com/sitemap.xml']),
    () => peek('https://www.hikvision.com/en/products/IP-Products/Network-Cameras/Pro-Series-EasyIP-/ds-2cd2143g2-li/'), () => peek('https://www.dahuasecurity.com/products/All-Products/HDCVI-Cameras/')]) { try { await f(); } catch (e) { console.log('ERR', e.message); } }
})();
