// a look at the live home page and the repair page, read only
const { execSync } = require('child_process'); execSync('npm i playwright@1.49.1 --no-save --silent && npx playwright install --with-deps chromium >/dev/null 2>&1', { stdio: 'inherit' });
const { chromium } = require('playwright'), fs = require('fs'); fs.mkdirSync('hv/shots', { recursive: true });
(async () => { const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true, locale: 'ar-EG' }), p = await c.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); await p.route(/\/api\/visit|\/api\/ai|[?&]market=/, r => r.abort());
  await p.goto('https://www.solvitaengineering.com/?guard=1'); await p.waitForTimeout(12000); await p.addStyleTag({ content: '#instBar,.inst,#accBar{display:none!important}' });
  console.log(await p.evaluate(() => fetch('/version.json').then(r => r.text())), await p.evaluate(() => [...document.querySelectorAll('#labor-home .ctile')].map(e => e.querySelector('h4').textContent + ' ' + e.querySelector('img').getAttribute('src').slice(-30)).join('\n')), await p.evaluate(() => (document.querySelector('.ceo-alt') || {}).textContent));
  await p.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; document.querySelector('#labor-home').scrollIntoView(); }); await p.waitForTimeout(3000); await p.screenshot({ path: 'hv/shots/l1.png' });
  await p.evaluate(() => { location.hash = '#fix'; }); await p.waitForTimeout(3000); await p.screenshot({ path: 'hv/shots/l2.png' }); await b.close(); })();
