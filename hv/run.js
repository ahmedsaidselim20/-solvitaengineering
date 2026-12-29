// speed of the live shop, read only: no orders, no fake visits
const { execSync } = require('child_process'); execSync('npm i playwright@1.49.1 --no-save --silent && npx playwright install --with-deps chromium >/dev/null 2>&1', { stdio: 'inherit' });
const { chromium } = require('playwright');
(async () => { const b = await chromium.launch();
  for (const phone of [true, false]) for (const again of [0]) {
    const c = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ar-EG' } : { viewport: { width: 1366, height: 850 }, locale: 'ar-EG' });
    const p = await c.newPage(); await p.route(/\/api\/visit|\/api\/ai|[?&]market=/, r => r.abort());
    const cd = await c.newCDPSession(p); await cd.send('Network.enable'); await cd.send('Network.emulateNetworkConditions', { offline: false, latency: 80, downloadThroughput: 1.25e6, uploadThroughput: 4e5 }); if (phone) await cd.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    for (const round of ['first', 'second']) {
      const rq = {}, t0 = Date.now(), L = []; const a = e => { rq[e.requestId] = { u: e.request.url, s: Date.now() - t0 }; }, r = e => { if (rq[e.requestId]) { rq[e.requestId].st = e.response.status; rq[e.requestId].h = e.response.headers['x-vercel-cache'] || ''; } }, f = e => { const x = rq[e.requestId]; if (x) L.push(Object.assign(x, { e: Date.now() - t0, kb: Math.round(e.encodedDataLength / 1024) })); };
      cd.on('Network.requestWillBeSent', a); cd.on('Network.responseReceived', r); cd.on('Network.loadingFinished', f);
      await p.goto('https://www.solvitaengineering.com/?guard=1', { waitUntil: 'commit' });
      await p.waitForFunction(() => document.querySelector('.hero-card')); const hero = Date.now() - t0;
      await p.waitForFunction(() => { try { return (localStorage.getItem('solvita-sheet2') || '').length > 5e5; } catch (e) { return false; } }, null, { timeout: 45000 }).catch(() => {}); const sheet = Date.now() - t0; await p.waitForTimeout(6000);
      const m = await p.evaluate(() => ({ fcp: Math.round((performance.getEntriesByName('first-contentful-paint')[0] || {}).startTime || 0), ls: Object.keys(localStorage).map(k => k + ':' + Math.round(localStorage[k].length / 1024)).join(' '), nodes: document.querySelectorAll('*').length }));
      console.log('\n==', phone ? 'phone' : 'pc', round, 'hero', hero, 'sheet', sheet, JSON.stringify(m), 'req', L.length, 'KB', L.reduce((s, x) => s + x.kb, 0));
      L.sort((x, y) => y.kb - x.kb).slice(0, 16).forEach(x => console.log(x.kb + 'KB', x.s + '-' + x.e, x.st, x.h, x.u.replace('https://www.solvitaengineering.com', '').slice(0, 110)));
      cd.off('Network.requestWillBeSent', a); cd.off('Network.responseReceived', r); cd.off('Network.loadingFinished', f);
    } await c.close(); }
  const h = await fetch('https://www.solvitaengineering.com/'); console.log(JSON.stringify([...h.headers])); await b.close(); })().catch(e => console.log('ERR', e.message));
