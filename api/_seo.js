// Pages Google can find: /catalog, /category/<id>, /product/<code> and /sitemap.xml (rewrites in vercel.json -> /api/folder?seo=...).
// The shop itself is one page with # addresses, which search engines do not index. These pages show the same live sheet
// products, prices and photos, and their buttons lead into the shop.
// The rules (what is shown, prices, photos, groups) are not copied here: the functions are read out of index.html itself,
// so the two can never disagree. If one of the names below is renamed in index.html, rename it here (tools/seo-test.js checks).
const fs = require('fs'), path = require('path'), vm = require('vm');
const { CATS: TX, SVCS } = require('./_seo-text.js');
const SITE = 'https://www.solvitaengineering.com', SHEET = '1X4tybgTtOdA-kGg8yx6ZNBifGWAkURikYz5AVCo8aAk', GID = '717566397';
const NAMES = ['parseCSV', 'seiPlasticPhotos', 'seiCatalogItems', 'seiCatalogRows', 'num', 'yes', 'no', 'HMAP', 'catMatch', 'sheetProducts', 'CMAP', 'hIdx', 'cellOf', 'sheetCats', 'IMGMAP', 'BUILD', 'img', 'libImg', 'catOf', 'LANG', 'ADMIN', 'L', 'catName', 'PCUT_V', 'cyrb', 'PM_OK', 'pcutApi', 'pcut', 'thumb', 'noPh', 'SKX', 'PTYPES', 'PTORD', 'LTK', 'ltype', 'BXK', 'btype', 'MKK', 'MKS', 'mkt', 'mkz', 'ptype', 'useFor', 'groupedRows', 'PTIC', 'BRAND_AR', 'bnd', 'WCOL', 'wcInfo', 'isWC', 'wireOrder', 'sorted', 'deptOf'];
let CODE = null;
function code() {
  if (CODE) return CODE;
  const root = process.cwd(), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), lines = html.split('\n');
  const start = {}; lines.forEach((l, i) => { const m = l.match(/^(?:function|var) ([A-Za-z_$][\w$]*)/); if (m && start[m[1]] == null) start[m[1]] = i; });
  const parts = [];
  NAMES.forEach(n => {
    if (start[n] == null) { if (/^(sorted|SKX|PTORD|useFor)$/.test(n)) return; throw new Error('seo: ' + n + ' not found in index.html'); }
    let j = start[n] + 1; while (j < lines.length && /^(\s|[}\])]|\["|$)/.test(lines[j])) j++;
    parts.push(lines.slice(start[n], j).join('\n'));
  });
  const cat = html.match(/<script type="application\/json" id="catalog">([\s\S]*?)<\/script>/)[1];
  const man = fs.readFileSync(path.join(root, 'p/manifest.js'), 'utf8');
  CODE = 'var window = {};\n' + man + '\nvar CAT = ' + cat.replace(/<\\\//g, '</') + ';\n' + parts.join('\n') +
    '\nthis.build = function (pcsv, ccsv) { var cs = sheetCats(parseCSV(ccsv)); if (cs.length) CAT.cats = cs; var ps = sheetProducts(parseCSV(pcsv), CAT.cats); if (ps.extra && ps.extra.length) CAT.cats = CAT.cats.concat(ps.extra);' +
    ' CAT.products = ps.filter(function (p) { return !noPh(p); });' +
    ' return JSON.stringify({ depts: CAT.depts, cats: CAT.cats.map(function (c) { var l = CAT.products.filter(function (p) { return p.cat === c.id; }); return { id: c.id, dept: c.dept, ar: String(c.ar).trim(), n: l.length, groups: groupedRows(wireOrder(l)).map(function (g) { return { t: g.t.ar, ids: g.items.map(function (p) { return p.id; }) }; }) }; }),' +
    ' products: CAT.products.map(function (p) { return { id: p.id, cat: p.cat, name: p.name.ar, en: p.name.en, price: p.price, usd: p.usd, old: p.old, unit: p.unit.ar, stock: p.stock, brand: bnd(p.brand), desc: p.desc.ar, specs: p.specs, im: pcut(thumb(img(p.img))), big: pcut(img(p.img)) }; }) }); };';
  return CODE;
}
// services tab: code, name, English, price, unit, …, description (column I), shown (K)
function services(t) {
  const rows = []; let row = [], v = '', q = false; t = String(t || '') + '\n';
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { v += c; i++; } else q = false; } else v += c; } else if (c === '"') q = true; else if (c === ',') { row.push(v); v = ''; } else if (c === '\n') { row.push(v); rows.push(row); row = []; v = ''; } else if (c !== '\r') v += c; }
  return rows.slice(1).filter(r => SVCS[r[0]] && r[1] && String(r[10] || '').trim() !== 'لا').map(r => ({ id: r[0], ar: r[1].trim(), price: Number(String(r[3]).replace(/[^\d.]/g, '')) || 0, unit: r[4] || '', desc: r[8] || '' }));
}
function build(pcsv, ccsv, scsv) {
  const box = vm.createContext({}); vm.runInContext(code(), box, { timeout: 8000 });
  const d = JSON.parse(box.build(pcsv, ccsv)); d.svcs = services(scsv); return index(d);
}
// the quick look-up tables; they are not in the ready file
function index(d) {
  d.by = {}; d.products.forEach(p => { d.by[p.id] = p; }); d.cat = {}; d.cats = d.cats.filter(c => c.n); d.cats.forEach(c => { d.cat[c.id] = c; }); return d;
}
const pack = d => JSON.stringify({ depts: d.depts, cats: d.cats, products: d.products, svcs: d.svcs });
let DATA = null, AT = 0, BUSY = null;
async function csv(u) { const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0' } }); const t = r.ok ? await r.text() : ''; if (t.length < 50 || /<(html|!doctype)/i.test(t.slice(0, 300))) throw new Error('sheet ' + r.status); return t; }
function load() {
  if (DATA && Date.now() - AT < 1800000) return Promise.resolve(DATA);
  BUSY = BUSY || ready().catch(e => { console.error('seo ready', e.message); return fresh(); }).then(d => { DATA = d; AT = Date.now(); BUSY = null; return d; }).catch(e => { BUSY = null; if (DATA) return DATA; throw e; });
  return BUSY;
}
// made by the workflow `seo` every few hours (tools/seo-data.js): reading it costs Vercel almost nothing, working it out costs about a second each time
const READY = 'https://raw.githubusercontent.com/ahmedsaidselim20/-solvitaengineering/seo-data/seo.json';
async function ready() { const r = await fetch(READY, { signal: AbortSignal.timeout(3500) }); if (!r.ok) throw new Error('ready ' + r.status); const d = await r.json(); if (!d || !d.products || d.products.length < 1000) throw new Error('ready few'); return index(d); }
// worked out from the sheet itself
function fresh() {
  const base = 'https://docs.google.com/spreadsheets/d/' + SHEET;
  return Promise.all([csv(base + '/export?format=csv&gid=' + GID), csv(base + '/gviz/tq?tqx=out:csv&headers=1&sheet=categories'), csv(base + '/gviz/tq?tqx=out:csv&headers=1&sheet=services').catch(() => '')]).then(r => { const d = build(r[0], r[1], r[2]); if (d.products.length < 50) throw new Error('few products'); return d; });
}

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const abs = u => !u ? SITE + '/og-image.jpg' : /^https?:/.test(u) ? u : SITE + '/' + String(u).replace(/^\//, '');
const n = x => Number(x).toLocaleString('en-US'), money = p => p.usd ? n(p.price) + ' $' : n(p.price) + ' ج.م';
const purl = p => '/product/' + encodeURIComponent(p.id), curl = c => '/category/' + encodeURIComponent(c.id), surl = v => '/service/' + v.id;
const clip = (s, k) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length <= k ? s : s.slice(0, k).replace(/\s\S*$/, '') + '…'; };
const wa = m => 'https://wa.me/201032330331?text=' + encodeURIComponent(m);
const ld = o => '<script type="application/ld+json">' + JSON.stringify(o).replace(/</g, '\\u003c') + '</script>';
const CSS = '.ld{position:fixed;top:0;right:0;left:0;height:3px;background:#f2c14e;transform-origin:right;animation:ld 2.5s ease-out both}@keyframes ld{from{transform:scaleX(0)}to{transform:scaleX(.92)}}*{box-sizing:border-box}body{margin:0;background:#060d1a;color:#e9eef7;font-family:Alexandria,"IBM Plex Sans Arabic",Tahoma,sans-serif;font-size:16px;line-height:1.8}a{color:inherit;text-decoration:none}img{max-width:100%}.w{max-width:1160px;margin:0 auto;padding:0 18px}' +
  'header{border-bottom:1px solid #1d2b45;background:#081222}header .w{display:flex;align-items:center;justify-content:space-between;gap:14px;min-height:68px}.lg{display:flex;align-items:center;gap:11px;font-weight:700;font-size:1.08rem}.lg img{width:42px;height:42px;border-radius:10px}' +
  '.bt{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 22px;border-radius:12px;font-weight:700;background:#f2c14e;color:#1a1204}.bt.g{background:#22b35b;color:#fff}.bt.l{background:none;border:1px solid #3a4c6e;color:#e9eef7}header .bt{min-height:42px;padding:0 16px;font-size:.92rem}.bt:hover{filter:brightness(1.08)}a:focus-visible{outline:3px solid #f2c14e;outline-offset:3px}' +
  '.cr{padding:18px 0 4px;font-size:.88rem;color:#9fb0cc}.cr a:hover{color:#f2c14e}h1{font-size:clamp(1.45rem,3.6vw,2.15rem);line-height:1.5;margin:6px 0 8px;text-wrap:balance}h2{font-size:1.2rem;margin:38px 0 14px}h3{font-size:1.02rem;margin:18px 0 4px}.in{color:#b4c1d8;margin:0 0 8px;max-width:70ch}' +
  '.pd{display:grid;grid-template-columns:minmax(0,460px) minmax(0,1fr);gap:clamp(20px,4vw,52px);align-items:start;padding:14px 0 6px}.ph{background:#fff;border-radius:18px;aspect-ratio:1;display:grid;place-items:center;overflow:hidden}.ph img{width:100%;height:100%;object-fit:contain}.pr{font-size:1.9rem;font-weight:700;color:#f7cf5f}.pr small{font-size:.92rem;color:#9fb0cc;font-weight:500}.pr s{font-size:1rem;color:#8b9bb8;margin-inline-start:10px}' +
  '.mt{margin:4px 0 14px;color:#b4c1d8}.cta{display:flex;flex-wrap:wrap;gap:10px;margin:20px 0}.sp{list-style:none;margin:0;padding:0;border-top:1px solid #1d2b45}.sp li{padding:8px 0;border-bottom:1px solid #1d2b45}' +
  '.gr{display:grid;grid-template-columns:repeat(auto-fill,minmax(178px,1fr));gap:14px;list-style:none;margin:0;padding:0}.gr a{display:block;height:100%;background:#0d1a30;border:1px solid #1d2b45;border-radius:14px;overflow:hidden}.gr a:hover{border-color:#f2c14e}.gr .ph{border-radius:0}.gr .t{padding:11px 13px 14px}.gr b{display:block;font-size:.93rem;font-weight:600;line-height:1.65}.gr span{color:#f7cf5f;font-weight:700}' +
  '.ct{display:grid;grid-template-columns:repeat(auto-fill,minmax(215px,1fr));gap:10px;list-style:none;margin:0;padding:0}.ct a{display:flex;justify-content:space-between;gap:10px;padding:13px 16px;border:1px solid #1d2b45;border-radius:12px;background:#0d1a30}.ct a:hover{border-color:#f2c14e}.ct small{color:#9fb0cc}' +
  'footer{margin-top:52px;border-top:1px solid #1d2b45;background:#081222;color:#9fb0cc;font-size:.9rem}footer .w{padding-block:26px}footer nav{display:flex;flex-wrap:wrap;gap:6px 18px;margin-bottom:16px}footer nav a:hover{color:#f2c14e}@media(max-width:760px){.pd{grid-template-columns:1fr}.gr{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.cta .bt{flex:1 1 100%}}';
// a visitor who comes from a search lands on this light page, and the real shop opens in its place by itself, on the same section or product (Ahmed, 2026-12-28).
// It is drawn over this page (no redirect), and the title, address and product data of this page go along, so search engines keep it. No network = the light page stays. If the shop does not come up in 7 s, a plain reload opens it
const OPEN = "(function(){var h=document.currentScript.getAttribute('data-h');if(!window.fetch||!history.replaceState)return;var b=document.createElement('i');b.className='ld';document.body.appendChild(b);fetch('/').then(function(r){if(!r.ok)throw 0;return r.text()}).then(function(x){if(x.indexOf('id=\"app\"')<0&&x.length<3e5)throw 0;var q=function(s){var e=document.querySelector(s);return e?e.outerHTML:''},c=q('link[rel=canonical]'),k='';document.querySelectorAll('script[type=\"application/ld+json\"]').forEach(function(e){k+=e.outerHTML});" +
  "var put=function(re,v){if(v)x=x.replace(re,function(){return v})};put(/<title>[^<]*<\\/title>/,q('title'));put(/<meta name=\"description\"[^>]*>/,q('meta[name=description]'));put(/<link rel=\"canonical\"[^>]*>/,c+k);['title','description','url','image'].forEach(function(n){put(new RegExp('<meta property=\"og:'+n+'\"[^>]*>'),q('meta[property=\"og:'+n+'\"]'))});" +
  "x=x.replace('</head>',function(){return '<script>setTimeout(function(){if(!document.querySelector(\"header.hdr\"))location.reload()},7000)<\\/script></head>'});history.replaceState(null,'','/'+location.search+h);document.open();document.write(x);document.close()}).catch(function(){b.remove()})})()";
const BACK = '<script src="/back.js"></script><a class="bkb" href="/"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>رجوع</a>'; // pages the shop does not draw over (/about, not found)
function page(d, o) {
  const url = SITE + o.path;
  return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(o.title) + '</title><meta name="description" content="' + esc(o.desc) + '">' + (o.noindex ? '<meta name="robots" content="noindex">' : '<link rel="canonical" href="' + url + '">') +
    '<meta property="og:type" content="' + (o.type || 'website') + '"><meta property="og:site_name" content="سولفيتا الهندسية"><meta property="og:locale" content="ar_EG"><meta property="og:title" content="' + esc(o.title) + '"><meta property="og:description" content="' + esc(o.desc) + '"><meta property="og:url" content="' + url + '"><meta property="og:image" content="' + esc(abs(o.image)) + '">' + (!o.image || /^\/img\/(fb|wa-card)/.test(o.image) ? '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:type" content="image/jpeg">' : '') + '<meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#060d1a">' +
    '<link rel="shortcut icon" type="image/x-icon" href="/favicon.ico"><link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png"><link rel="icon" type="image/png" sizes="96x96" href="/favicon-96.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Alexandria:wght@500;600;700&display=swap"><style>' + CSS + '</style>' + (o.ld || []).map(ld).join('') + '</head><body>' +
    '<script>try{var q=new URLSearchParams(location.search),r=document.referrer,s=q.get("s")||q.get("utm_source")||(q.get("fbclid")?"fb":q.get("gclid")?"google":"")||(/google\\./.test(r)?"google":/facebook|fb\\./.test(r)?"fb":/instagram/.test(r)?"ig":/tiktok/.test(r)?"tt":"");if(s)sessionStorage.setItem("solvita-src",s.slice(0,20))}catch(e){}</script>' + // where he came from is kept for the shop page (visits log)
    '<header><div class="w"><a class="lg" href="/"><img src="/icon-192.png" alt="" width="42" height="42">سولفيتا الهندسية</a><a class="bt" href="/#shop">افتح المتجر</a></div></header><main class="w">' + (o.app ? '' : BACK) + o.body + '</main>' +
    '<footer><div class="w"><nav aria-label="أقسام المتجر"><a href="/about">عن الشركة</a><a href="/catalog">كل الأقسام</a>' + (d ? d.cats.map(c => '<a href="' + curl(c) + '">' + esc(c.ar) + '</a>').join('') + (d.svcs || []).map(v => '<a href="' + surl(v) + '">' + esc(v.ar) + '</a>').join('') : '') + '</nav>سولفيتا الهندسية للمقاولات العامة · عمارات العبور، صلاح سالم، مصر الجديدة، القاهرة<br>مدينة 6 أكتوبر، الشيخ زايد، الحي الأول، مول اللؤلؤة<br><a href="tel:+201032330331" dir="ltr">0103 233 0331</a> · <a href="mailto:solvitaengineering@gmail.com">solvitaengineering@gmail.com</a></div></footer>' + (o.app ? '<script data-h="' + esc(o.app) + '">' + OPEN + '</script>' : '') + '</body></html>';
}
const crumbs = l => '<nav class="cr" aria-label="مسار الصفحة">' + l.map((x, i) => x[1] && i < l.length - 1 ? '<a href="' + x[1] + '">' + esc(x[0]) + '</a> / ' : '<span>' + esc(x[0]) + '</span>').join('') + '</nav>';
const crumbLd = l => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: l.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x[0], item: SITE + x[1] })) });
const grid = l => '<ul class="gr">' + l.map(p => '<li><a href="' + purl(p) + '"><div class="ph"><img src="' + esc(abs(p.im)) + '" alt="' + esc(p.name) + '" loading="lazy" width="360" height="360"></div><div class="t"><b>' + esc(p.name) + '</b><span>' + (p.price ? money(p) : 'السعر عند الطلب') + '</span></div></a></li>').join('') + '</ul>';

// questions people ask: shown on the page, and the same words for search engines
const faq = q => q && q.length ? '<h2>أسئلة بتتسأل كتير</h2>' + q.map(x => '<h3>' + esc(x[0]) + '</h3><p class="in">' + esc(x[1]) + '</p>').join('') : '';
const faqLd = q => q && q.length ? [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: q.map(x => ({ '@type': 'Question', name: x[0], acceptedAnswer: { '@type': 'Answer', text: x[1] } })) }] : [];
const svcOf = (d, cid) => (d.svcs || []).filter(v => SVCS[v.id].c.indexOf(cid) >= 0);
const svcLinks = l => l.length ? '<h2>عايزنا نركّب؟</h2><ul class="ct">' + l.map(v => '<li><a href="' + surl(v) + '"><b>' + esc(v.ar) + '</b><small>' + (v.price ? 'من ' + n(v.price) + ' ج.م / ' + esc(v.unit) : 'بعد المعاينة') + '</small></a></li>').join('') + '</ul>' : '';
function service(d, id) {
  const v = (d.svcs || []).filter(x => x.id === id)[0], x = SVCS[id]; if (!v || !x) return null;
  const tr = [['الرئيسية', '/'], ['كل الأقسام', '/catalog'], [v.ar, surl(v)]], pr = v.price ? n(v.price) + ' ج.م / ' + v.unit : 'بعد المعاينة', cats = x.c.map(c => d.cat[c]).filter(Boolean);
  const L = { '@context': 'https://schema.org', '@type': 'Service', name: x.h, serviceType: v.ar, description: v.desc, url: SITE + surl(v), areaServed: { '@type': 'Country', name: 'Egypt' }, provider: { '@type': 'Electrician', name: 'سولفيتا الهندسية', telephone: '+201032330331', url: SITE + '/', image: SITE + '/og-image.jpg', address: { '@type': 'PostalAddress', streetAddress: 'عمارات العبور، صلاح سالم', addressLocality: 'مصر الجديدة', addressRegion: 'القاهرة', addressCountry: 'EG' } } };
  if (v.price) L.offers = { '@type': 'Offer', price: v.price, priceCurrency: 'EGP', description: 'السعر لكل ' + v.unit };
  return page(d, { app: '#labor', path: surl(v), title: x.h + ' - ' + x.s + ' | سولفيتا الهندسية', desc: clip(x.h + '. ' + v.desc + ' ' + x.s + ': ' + pr + '. اطلب معاينة من سولفيتا الهندسية.', 158), ld: [L, crumbLd(tr)].concat(faqLd(x.q)),
    body: crumbs(tr) + '<h1>' + esc(x.h) + '</h1><p class="in">' + esc(v.desc) + '</p><div class="pr"><small>' + esc(x.s) + ': </small>' + esc(pr) + '</div><p class="in">السعر للمصنعية، والسعر النهائي بعد المعاينة.</p><div class="cta"><a class="bt g" href="' + esc(wa('السلام عليكم، عايز معاينة: ' + v.ar)) + '" rel="nofollow">اطلب معاينة على واتساب</a><a class="bt l" href="/#labor">كل خدمات التركيب</a></div>' + faq(x.q) +
      (cats.length ? '<h2>الخامات اللي هتحتاجها</h2><ul class="ct">' + cats.map(c => '<li><a href="' + curl(c) + '"><b>' + esc(c.ar) + '</b><small>' + c.n + ' منتج</small></a></li>').join('') + '</ul>' : '') });
}

function product(d, id) {
  const p = d.by[id]; if (!p) return null;
  const c = d.cat[p.cat] || { id: p.cat, ar: 'المتجر', groups: [] }, path_ = purl(p), tr = [['الرئيسية', '/'], [c.ar, curl(c)], [p.name, path_]];
  const g = c.groups.filter(x => x.ids.indexOf(p.id) >= 0)[0], pool = (g ? g.ids : []).concat([].concat.apply([], c.groups.map(x => x.ids))), seen = {}; seen[p.id] = 1;
  const rel = pool.filter(x => { if (seen[x]) return false; seen[x] = 1; return true; }).slice(0, 8).map(x => d.by[x]);
  const price = p.price ? money(p) : '', brand = p.brand ? ' من ' + p.brand : '';
  const title = p.name + (price ? ' - السعر ' + price : '') + ' | سولفيتا';
  const desc = clip((price ? 'سعر ' + p.name + ' ' + price + ' / ' + p.unit + '. ' : p.name + '. ') + p.desc, 125) + ' اطلب من سولفيتا الهندسية، توريد وتركيب.';
  const L = { '@context': 'https://schema.org', '@type': 'Product', name: p.name, sku: p.id, image: [abs(p.big)], description: clip(p.desc || p.name, 480), category: c.ar, url: SITE + path_ };
  if (p.en && p.en !== p.name) L.alternateName = p.en; if (p.brand) L.brand = { '@type': 'Brand', name: p.brand };
  if (p.price) L.offers = { '@type': 'Offer', price: p.price, priceCurrency: p.usd ? 'USD' : 'EGP', availability: 'https://schema.org/' + (p.stock ? 'InStock' : 'OutOfStock'), itemCondition: 'https://schema.org/NewCondition', url: SITE + path_, seller: { '@type': 'Organization', name: 'سولفيتا الهندسية' } };
  return page(d, { app: '#p-' + p.id, path: path_, title, desc, image: p.big, type: 'product', ld: (p.price ? [L] : []).concat([crumbLd(tr)]), body: crumbs(tr) +
    '<div class="pd"><div class="ph"><img src="' + esc(abs(p.big)) + '" alt="' + esc(p.name) + '" width="800" height="800" fetchpriority="high"></div><div><h1>' + esc(p.name) + '</h1><p class="mt">' + (p.brand ? 'الماركة: ' + esc(p.brand) + ' · ' : '') + (p.stock ? 'متوفر' : 'غير متوفر حاليًا') + ' · كود <bdi>' + esc(p.id) + '</bdi></p>' +
    '<div class="pr">' + (price ? price + ' <small>/ ' + esc(p.unit) + '</small>' + (p.old > p.price ? '<s>' + n(p.old) + '</s>' : '') : 'السعر عند الطلب') + '</div>' +
    '<div class="cta"><a class="bt" href="/#p-' + esc(p.id) + '">' + (p.price && p.stock && !p.usd ? 'اطلبه من المتجر' : 'افتحه في المتجر') + '</a><a class="bt g" href="' + esc(wa('السلام عليكم، عايز أسأل عن: ' + p.name + ' (كود ' + p.id + ')')) + '" rel="nofollow">اسأل على واتساب</a></div>' +
    (p.desc ? '<p class="in">' + esc(p.desc) + '</p>' : '') + (p.specs.length ? '<h2>المواصفات</h2><ul class="sp">' + p.specs.map(s => '<li><bdi>' + esc(s) + '</bdi></li>').join('') + '</ul>' : '') + '</div></div>' +
    (rel.length ? '<h2>منتجات من ' + esc(c.ar) + '</h2>' + grid(rel) + '<p style="margin-top:18px"><a class="bt l" href="' + curl(c) + '">كل ' + esc(c.ar) + ' (' + c.n + ')</a></p>' : '') });
}
// section pictures for shared links (1200x630, made by hand): a changed picture needs a new ?v=
const SHARE = { cables: 1, chandeliers: 1, track: 1, smart: 1, cameras: 1, breakers: 1, strips: 1, outdoor: 1 };
function category(d, id) {
  const c = d.cat[id] || d.cat[{ pendants: 'chandeliers', sconces: 'chandeliers' }[id]]; if (!c) return null; // moved sections: same page, canonical = the new one
  const all = [].concat.apply([], c.groups.map(g => g.ids)).map(x => d.by[x]), pr = all.filter(p => p.price && !p.usd).map(p => p.price), min = pr.length ? Math.min.apply(null, pr) : 0;
  const brands = Object.keys(all.reduce((o, p) => { if (p.brand) o[p.brand] = (o[p.brand] || 0) + 1; return o; }, {})).slice(0, 6), dep = d.depts.filter(x => x.id === c.dept)[0], tr = [['الرئيسية', '/'], ['كل الأقسام', '/catalog'], [c.ar, curl(c)]];
  const intro = 'أسعار ' + c.ar + ' في مصر: ' + all.length + ' منتج' + (min ? '، والأسعار من ' + n(min) + ' ج.م' : '') + (brands.length ? '. الماركات: ' + brands.join('، ') : '') + '. توريد وتركيب من سولفيتا الهندسية.';
  const x = TX[c.id] || { h: c.ar, a: '', p: '', q: [] };
  return page(d, { app: '#cat-' + c.id, path: curl(c), title: x.h + ' - الأسعار في مصر | سولفيتا', desc: clip(x.h + ' في مصر: ' + all.length + ' منتج' + (min ? ' من ' + n(min) + ' ج.م' : '') + '. ' + (x.p || intro), 158), image: SHARE[c.id] ? '/img/fb/' + c.id + '.jpg?v=1' : all[0] && all[0].big, ld: faqLd(x.q).concat([crumbLd(tr), { '@context': 'https://schema.org', '@type': 'ItemList', name: c.ar, numberOfItems: all.length, itemListElement: all.slice(0, 60).map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: SITE + purl(p) })) }]),
    body: crumbs(tr) + '<h1>' + esc(x.h) + '</h1>' + (x.p ? '<p class="in">' + esc(x.p) + '</p>' : '') + '<p class="in">' + esc(intro) + '</p><div class="cta"><a class="bt" href="/#cat-' + esc(c.id) + '">افتح القسم في المتجر</a></div>' + (c.groups.length > 1 ? c.groups.map(g => '<h2>' + esc(g.t) + ' (' + g.ids.length + ')</h2>' + grid(g.ids.map(x => d.by[x]))).join('') : grid(all)) + faq(x.q) + svcLinks(svcOf(d, c.id)) + (x.a ? '<h2>بتدوّر عليه باسم تاني؟</h2><p class="in">' + esc(x.a) + '</p>' : '') });
}
// the company and its head, in words search engines and their assistants can quote (Ahmed asked, 2026-12-28). Only what he told us: no years, numbers or certificates until he gives them
const ZAYED = 'https://www.google.com/maps/search/?api=1&query=30.0439955,31.0090302&query_place_id=ChIJ4_xEvOFbWBQRIRNlcPoawB8';
function about(d) {
  const tr = [['الرئيسية', '/'], ['عن الشركة', '/about']], ceo = 'المهندس أحمد سعيد', m = (code(), fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8')).match(/^var WORKS0 = '([^']*)'/m), works = m ? m[1].split('\\n').map(x => x.split('|').map(y => y.trim())).filter(x => x[0]) : [];
  const F = [['الرسومات والتصميم الهندسي الكهربائي', 'رسومات تنفيذية وشوب دروينج ورسومات As-Built على AutoCAD وRevit، وحسابات الأحمال والقصر على ETAP، وحسابات الإضاءة على DIALux evo.'], ['الكهرباء والقوى', 'تأسيس وتشطيب الشقق والفيلل والمباني الإدارية، ولوحات التوزيع والكابلات والأرضي ومانعات الصواعق.'], ['تصميم وتنفيذ الإضاءة', 'دراسات إضاءة على برنامج DIALux evo، وإضاءة داخلية وواجهات ولاند سكيب.'], ['التيار الخفيف', 'كاميرات مراقبة، شبكات وداتا، تحكم في الدخول وإنتركم، وأنظمة صوت.'], ['البيت الذكي', 'أنظمة زيجبي وواي فاي وKNX للشقق والفيلل، تركيب وبرمجة.'], ['الإنذار والحريق', 'كواشف ولوحات إنذار وسارينات، تركيب واختبار وتسليم.'], ['التوريد', d.products.length + ' منتج كهرباء وإضاءة وتأسيس بأسعار معلنة على الموقع.']];
  const org = { '@context': 'https://schema.org', '@type': 'AboutPage', url: SITE + '/about', name: 'عن سولفيتا الهندسية', mainEntity: { '@type': ['GeneralContractor', 'Electrician'], name: 'سولفيتا الهندسية', legalName: 'سولفيتا الهندسية للمقاولات العامة', alternateName: 'SOLVITA ENGINEERING', url: SITE + '/', logo: SITE + '/icon-512.png', image: SITE + '/og-image.jpg', telephone: '+201032330331', address: { '@type': 'PostalAddress', streetAddress: 'عمارات العبور، صلاح سالم', addressLocality: 'مصر الجديدة', addressRegion: 'القاهرة', addressCountry: 'EG' }, location: { '@type': 'Place', name: 'سولفيتا الهندسية - الشيخ زايد', address: { '@type': 'PostalAddress', streetAddress: 'مول اللؤلؤة، الحي الأول', addressLocality: 'الشيخ زايد', addressRegion: 'الجيزة', addressCountry: 'EG' }, geo: { '@type': 'GeoCoordinates', latitude: 30.0439955, longitude: 31.0090302 }, hasMap: ZAYED }, areaServed: { '@type': 'Country', name: 'Egypt' }, employee: { '@type': 'Person', name: 'أحمد سعيد', honorificPrefix: 'المهندس', alternateName: ['أحمد سعيد سليم حسونة', 'Ahmed Saeed'], jobTitle: 'المدير التنفيذي', worksFor: { '@type': 'Organization', name: 'سولفيتا الهندسية' }, knowsAbout: F.slice(0, 5).map(x => x[0]) } } };
  return page(d, { path: '/about', title: 'سولفيتا الهندسية - المدير التنفيذي المهندس أحمد سعيد', desc: 'سولفيتا الهندسية SOLVITA ENGINEERING شركة مصرية للكهرباء والإضاءة والتيار الخفيف والبيت الذكي، يديرها المهندس أحمد سعيد، المدير التنفيذي. توريد وتركيب. العنوان: مصر الجديدة بالقاهرة، ومول اللؤلؤة بالشيخ زايد، 6 أكتوبر.', ld: [org, crumbLd(tr)],
    body: crumbs(tr) + '<h1>عن سولفيتا الهندسية</h1><p class="in">سولفيتا الهندسية للمقاولات العامة (SOLVITA ENGINEERING) شركة مصرية مقرها مصر الجديدة بالقاهرة، ولها عنوان في مول اللؤلؤة بالحي الأول في الشيخ زايد، مدينة 6 أكتوبر، بتقدّم حلول متكاملة في الكهرباء والإضاءة والتيار الخفيف والبيت الذكي: من التصميم والتوريد للتركيب والصيانة، للمشروعات السكنية والإدارية والبنوك والمدارس.</p>' +
      '<h2>عناوين سولفيتا الهندسية</h2><h3>مصر الجديدة، القاهرة</h3><p class="in">مكتب A1 شقة 5، الدور السابع، عقار رقم 4، عمارات العبور، صلاح سالم.</p><h3>الشيخ زايد، مدينة 6 أكتوبر</h3><p class="in">مدينة 6 أكتوبر، الشيخ زايد، الحي الأول، مول اللؤلؤة.</p><iframe loading="lazy" title="سولفيتا الهندسية، مول اللؤلؤة، الشيخ زايد" src="https://maps.google.com/maps?q=30.0439955,31.0090302&z=16&output=embed&hl=ar" style="display:block;width:100%;height:340px;border:0;border-radius:14px;background:#e8eaed"></iframe><p><a class="bt l" style="margin-top:12px" href="' + ZAYED.replace(/&/g, '&amp;') + '" target="_blank" rel="noopener">افتح الاتجاهات على خرائط جوجل</a></p>' +
      '<h2>المدير التنفيذي: ' + ceo + '</h2><p class="in">' + ceo + ' هو المدير التنفيذي لسولفيتا الهندسية، وصاحب خبرة واسعة في أعمال الكهرباء والقوى، وتصميم الإضاءة، وأنظمة التيار الخفيف وكاميرات المراقبة، والبيت الذكي، والإنذار والحريق. بيتابع المشروعات من المعاينة والتصميم لحد التسليم.</p>' +
      '<h2>مجالات الخبرة</h2>' + F.map(x => '<h3>' + esc(x[0]) + '</h3><p class="in">' + esc(x[1]) + '</p>').join('') +
      (works.length ? '<h2>جهات ومواقع اشتغلنا فيها</h2><ul class="sp">' + works.map(x => '<li>' + esc(x[0]) + (x[1] ? ' - ' + esc(x[1]) : '') + '</li>').join('') + '</ul>' : '') + svcLinks(d.svcs || []).replace('عايزنا نركّب؟', 'خدماتنا') +
      '<div class="cta"><a class="bt g" href="' + esc(wa('السلام عليكم، عايز أستفسر عن خدمات سولفيتا')) + '" rel="nofollow">كلمنا على واتساب</a><a class="bt l" href="/catalog">كل المنتجات والأسعار</a></div>' });
}
function catalog(d) {
  const tr = [['الرئيسية', '/'], ['كل الأقسام', '/catalog']], ds = d.depts.concat([{ id: '', ar: 'أقسام أخرى' }]);
  return page(d, { app: '#shop', image: '/img/wa-card-catalog1.jpg', path: '/catalog', title: 'كل أقسام المتجر: كهرباء وإضاءة وتيار خفيف | سولفيتا الهندسية', desc: 'أسعار ' + d.products.length + ' منتج كهرباء وإضاءة وتأسيس وكاميرات ومنزل ذكي في مصر، مع التوريد والتركيب من سولفيتا الهندسية.', ld: [crumbLd(tr)],
    body: crumbs(tr) + '<h1>كل أقسام المتجر</h1><p class="in">' + d.products.length + ' منتج بأسعار محدّثة، مع التوريد والتركيب.</p>' + ds.map(x => { const l = d.cats.filter(c => (d.depts.some(y => y.id === c.dept) ? c.dept : '') === x.id); return l.length ? '<h2>' + esc(x.ar) + '</h2><ul class="ct">' + l.map(c => '<li><a href="' + curl(c) + '"><b>' + esc(c.ar) + '</b><small>' + c.n + ' منتج</small></a></li>').join('') + '</ul>' : ''; }).join('') + ((d.svcs || []).length ? svcLinks(d.svcs).replace('عايزنا نركّب؟', 'خدمات التركيب والصيانة') : '') });
}
function sitemap(d) {
  const u = (p, im) => '<url><loc>' + esc(SITE + p) + '</loc>' + (im ? '<image:image><image:loc>' + esc(abs(im)) + '</image:loc></image:image>' : '') + '</url>';
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n' + [u('/'), u('/about'), u('/catalog'), u('/refund-policy.html'), u('/terms.html'), u('/privacy.html')].concat(d.cats.map(c => u(curl(c))), (d.svcs || []).map(v => u(surl(v))), d.products.map(p => u(purl(p), p.big))).join('\n') + '\n</urlset>';
}
// Product list for Meta Commerce Manager (WhatsApp Business catalogue): /whatsapp-catalog.csv, read by Meta on a schedule, so prices follow the sheet.
// Ahmed (2026-12-27): only good-looking products, because WhatsApp shows any six of them on his profile. The list is hand-picked from the photos:
// api/_wa-pick.json, best first. Pound prices, available and shown products only. Meta takes JPG/PNG only: /wa-photo/<code>.jpg = the shop's photo on white.
// Ahmed (2027-01-01): ONLY the mixed products of WATOP, everything else off his WhatsApp catalogue. api/_wa-pick.json is the older long list, not used now
const WAMAX = 500;
// the first six show on his WhatsApp profile (Ahmed, 2026-12-29: one of each kind, wires, sockets, LED...). WhatsApp sorts by the item's code, so these get 01-, 02-... in front in the feed
const WA6 = ['ecol-t-2-5-r', 'gvs-s10-black', 'ls-cu240w', 'kd-K1000011750851331', 'hik-ds-2de7a432iw-aeb-t5', 'smart-lock-1']; // the six on his WhatsApp profile, own pictures in img/wa (Ahmed, 2027-01-01); a changed picture needs a new file name
const WATOP = [...WA6, 'hz-w-817985', 'ls-220-240w', 'kd-K1090011760661001', 'hik-ds-2ce10dv0t-lps', 'hz-b-054337', 'hz-trk-spot30-white', 'ls-h-d-b-r', 'la-1100977', 'moes-614843', 'hz-w-064321', 'ecol-t-4-bl', 'hz-cyl-spot-12w', 'ls-il240w', 'la-1100984', 'av-zb-flat-1-w', 'ecol-t-3-e'];
const waId = id => { const i = WATOP.indexOf(id); return i < 0 ? id : ('0' + (i + 1)).slice(-2) + '-' + id; };
const waPick = d => WATOP.map(id => d.by[id]).filter(p => p && p.price && !p.usd && p.stock && p.big).slice(0, WAMAX);
function waFeed(d) {
  const q = v => '"' + String(v == null ? '' : v).replace(/\s+/g, ' ').trim().replace(/"/g, '""') + '"';
  const rows = waPick(d).map(p => { const c = d.cat[p.cat];
    return [waId(p.id), clip(p.name, 145), clip('السعر لكل ' + p.unit + '. ' + (p.desc || p.name) + (p.specs.length ? ' ' + p.specs.join('، ') : ''), 900), 'in stock', 'new', Number(p.price).toFixed(2) + ' EGP', SITE + purl(p), WA6.includes(p.id) ? SITE + '/img/wa/' + p.id + '.jpg' : SITE + '/wa-photo/' + encodeURIComponent(p.id) + '.jpg?v=' + ver(p.big), p.brand || 'سولفيتا الهندسية', c.ar, c.ar].map(q).join(','); });
  return ['id,title,description,availability,condition,price,link,image_link,brand,product_type,custom_label_0'].concat(rows).join('\r\n') + '\r\n';
}
const ver = s => { let h = 5381; for (const c of String(s)) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return h.toString(36); }; // a changed photo gets a new address, so Meta fetches it again
async function waPhoto(d, id) {
  const p = d.by[id]; if (!p || !p.big) return null;
  const r = await fetch(abs(p.big), { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error('photo ' + r.status);
  return toJpg(Buffer.from(await r.arrayBuffer()));
}
const toJpg = b => require('sharp')(b).flatten({ background: '#ffffff' }).resize(1024, 1024, { fit: 'contain', background: '#ffffff' }).jpeg({ quality: 88 }).toBuffer();
// Product links must still open the normal shop if the SEO data request fails or stalls.
// The shop uses its shared data cache and its bundled backup; keep the 503 for crawlers,
// and never cache this emergency response or change the normal canonical product page.
function productLoad() {
  let timer;
  return Promise.race([load(), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('product data timeout')), 4000); })]).finally(() => clearTimeout(timer));
}
function productFallback(res, id) {
  const hash = '#p-' + encodeURIComponent(id), href = '/' + hash;
  res.statusCode = 503; res.setHeader('Retry-After', '300'); res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.end('<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>سولفيتا الهندسية</title><script>location.replace("/"+location.search+' + JSON.stringify(hash) + ')</script></head><body><a href="' + href + '">افتح المنتج في متجر سولفيتا</a></body></html>');
}
async function handler(req, res) {
  const q = req.query || {}, kind = String(q.seo), id = String(q.id || '');
  try {
    const d = await (kind === 'product' ? productLoad() : load()), xml = kind === 'sitemap';
    if (kind === 'wafeed') { res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800'); return res.end(waFeed(d)); }
    if (kind === 'waphoto') { const small = !!q.s; let b = await waPhoto(d, id).catch(e => { if (small) return null; throw e; }); if (small) { // for mails: 180px, never blank
      const sh = require('sharp'); b = await (b ? sh(b) : sh(Buffer.from(await (await fetch(SITE + '/icon-512.png', { signal: AbortSignal.timeout(9000) })).arrayBuffer())).flatten({ background: '#ffffff' })).resize(180, 180).jpeg({ quality: 82 }).toBuffer(); }
      if (!b) { res.statusCode = 404; return res.end(); } res.setHeader('Content-Type', 'image/jpeg'); res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=2592000'); return res.end(b); }
    const out = xml ? sitemap(d) : kind === 'product' ? product(d, id) : kind === 'category' ? category(d, id) : kind === 'service' ? service(d, id) : kind === 'about' ? about(d) : catalog(d);
    res.setHeader('Content-Type', (xml ? 'application/xml' : 'text/html') + '; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=86400, stale-while-revalidate=604800');
    if (!out) { res.statusCode = 404; res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300'); return res.end(page(d, { path: '/catalog', noindex: true, title: 'الصفحة مش موجودة | سولفيتا الهندسية', desc: 'المنتج ده مش متاح حاليًا.', body: '<h1 style="margin-top:44px">المنتج ده مش متاح حاليًا</h1><p class="in">ممكن يكون اتشال أو اسمه اتغيّر. شوف الأقسام أو اسألنا على واتساب.</p><div class="cta"><a class="bt" href="/catalog">كل الأقسام</a><a class="bt g" href="' + esc(wa('السلام عليكم، بدوّر على منتج')) + '">اسأل على واتساب</a></div>' })); }
    res.end(out);
  } catch (e) { console.error('seo', e && e.message); if (kind === 'product' && id) return productFallback(res, id); res.statusCode = 503; res.setHeader('Retry-After', '300'); res.setHeader('Cache-Control', 'no-store'); res.setHeader('Content-Type', 'text/plain; charset=utf-8'); res.end('الموقع مشغول، جرّب بعد دقايق. ' + SITE); }
}
module.exports = { handler, fresh, pack, index, waPick, waFeed, toJpg, build, product, category, service, about, catalog, sitemap };
