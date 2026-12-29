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

  const at = async (sel, n, up) => { const y = await p.evaluate(s => { const e = [...document.querySelectorAll(s)].find(x => x.offsetHeight > 20); return e ? e.getBoundingClientRect().top + scrollY : -1; }, sel); console.log(sel, y); if (y < 0) return; await p.evaluate(y => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo({ top: y, behavior: 'instant' }); }, Math.max(0, y - (up || 130))); await p.waitForTimeout(4500); await shot(n); };
  await shot('1-home'); await at('.mx-t', '2-sections'); await at('.smt', '3-smart');
  await go('#cat-chandeliers', 6000); await at('.pgrid', '4-section');
  await go('#cat-smart', 5000); await go('#p-kd-K1090011760661001', 6000); await shot('5-product');
  await go('#fix', 4000); await shot('6-fix'); await go('#cams', 4000); await shot('7-cams');
  p.on('response', r => { if (/folder|sheet|data\.json|drive/.test(r.url())) console.log(r.status(), r.url().slice(0, 160)); });
  await go('#projects', 3000); await p.waitForTimeout(12000); await shot('8-projects'); console.log('proj', await p.evaluate(() => (document.querySelector('main') || document.body).innerText.slice(0, 400)));
  const F = 'https://www.solvitaengineering.com/api/folder?id=19SCOcFEy0CERzcPVRl1HfCHJiRy9wfmP'; console.log(await p.evaluate(u => fetch(u).then(async r => r.status + ' ' + (await r.text()).slice(0, 300)), F));
  console.log(await p.evaluate(() => fetch('/whatsapp-catalog.csv?x=' + Date.now()).then(async r => r.status + ' ' + (await r.text()).split('\n').slice(0, 7).map(l => l.slice(0, 90)).join('\n'))));
  await b.close(); })().catch(e => { console.log('FAIL', e.message); process.exit(1); });
