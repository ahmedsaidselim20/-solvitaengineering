// store screenshots of the live shop (public pages only) and a look at the search. No orders, no fake visits
const { execSync } = require('child_process'); execSync('npm i playwright@1.49.1 --no-save --silent && npx playwright install --with-deps chromium >/dev/null 2>&1', { stdio: 'inherit' });
const { chromium } = require('playwright'), fs = require('fs'); fs.mkdirSync('hv/shots', { recursive: true });
(async () => { const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 432, height: 768 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true, locale: 'ar-EG', userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' });
  await c.addInitScript(() => { try { localStorage.setItem('solvita-inst', '1'); } catch (e) {} });
  const p = await c.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); await p.route(/\/api\/visit|\/api\/ai|[?&]market=/, r => r.abort());
  const clean = () => p.addStyleTag({ content: '#instBar,.inst,#accBar,#fabBack{display:none!important}' });
  await p.goto('https://www.solvitaengineering.com/?guard=1'); await p.waitForTimeout(12000); await clean();
  console.log('ver', await p.evaluate(() => fetch('/version.json').then(r => r.text())));
  const shot = async n => { await p.evaluate(() => document.querySelectorAll('.toast').forEach(e => e.remove())); await p.screenshot({ path: 'hv/shots/' + n + '.png' }); };
  const go = async (h, w) => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(w || 4000); await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(800); };
  await shot('1-home');
  for (const s of ['.mx-t', '.smt']) { const ok = await p.evaluate(s => { const e = document.querySelector(s); if (!e) return 0; e.scrollIntoView({ block: 'start' }); scrollBy(0, -150); return 1; }, s); await p.waitForTimeout(4000); if (ok) await shot(s === '.smt' ? '3-smart' : '2-sections'); }
  await go('#cat-chandeliers', 6000); await p.evaluate(() => { const e = document.querySelector('.pgrid'); if (e) { e.scrollIntoView(); scrollBy(0, -130); } }); await p.waitForTimeout(3000); await shot('4-section');
  await go('#cat-smart', 5000); const id = await p.evaluate(() => { const a = [...document.querySelectorAll('.pgrid a[href^="#p-"]')][0]; return a && a.getAttribute('href'); }); console.log('product', id); if (id) { await go(id, 5000); await shot('5-product'); }
  await go('#fix', 4000); await shot('6-fix'); await go('#cams', 4000); await shot('7-cams'); await go('#projects', 6000); await shot('8-projects');
  await go('#shop', 4000);
  for (const q of ['مفتاح شنايدر', 'شنايدر مفتاح', 'كاميرا داهوا', 'لمبه', 'شريط ليد', 'سلك 3 مم', 'نجفه', 'هارد كاميرات']) { await p.evaluate(q => { const i = document.querySelector('#q'); i.value = q; i.dispatchEvent(new Event('input', { bubbles: true })); }, q); await p.waitForTimeout(900); console.log(q, '=>', await p.textContent('#shopN')); }
  await b.close(); })().catch(e => { console.log('FAIL', e.message); process.exit(1); });
