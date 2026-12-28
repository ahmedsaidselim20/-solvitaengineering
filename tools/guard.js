// The site checks itself (.github/workflows/guard.yml, about every hour, free, no Claude needed). Ahmed, 2026-12-28.
// It opens the live shop in a real Chrome like a customer, on a phone and a computer. Known faults are repaired: a new version that broke the shop is taken back to the last
// version that passed, missing white-plate photos are made again, switched-off timers are switched on. Everything else is mailed to Ahmed, once a day per subject.
// It never places an order, never writes in his sheets and never touches prices.
const fs = require('fs'), path = require('path'), http = require('http'), { execFileSync } = require('child_process');
const SITE = 'https://www.solvitaengineering.com', SHEET = '1X4tybgTtOdA-kGg8yx6ZNBifGWAkURikYz5AVCo8aAk', GID = { products: 717566397, categories: 857875322 };
const ROOT = path.join(__dirname, '..'), STATE = path.join(ROOT, '.guard', 'state.json'), DRY = process.argv.includes('--dry');
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1e8 }).trim(), wait = ms => new Promise(r => setTimeout(r, ms)), today = () => new Date(Date.now() + 72e5).toISOString().slice(0, 10);
const get = async (u, o) => { for (let i = 0; ; i++) { try { const r = await fetch(u, Object.assign({ signal: AbortSignal.timeout(45000), headers: { 'user-agent': 'SolvitaGuard/1.0' } }, o)); if (r.ok || i > 1) return r; } catch (e) { if (i > 1) return { ok: false, status: 0, text: async () => '', json: async () => ({}) }; } await wait(8000); } };
function csv(t) { const rows = []; let r = [], f = '', q = false; for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"') q = true; else if (c === ',') { r.push(f); f = ''; } else if (c === '\n') { r.push(f); rows.push(r); r = []; f = ''; } else if (c !== '\r') f += c; } if (f || r.length) { r.push(f); rows.push(r); } return rows; }
async function table(n) { const r = await get('https://docs.google.com/spreadsheets/d/' + SHEET + '/export?format=csv&gid=' + GID[n]); if (!r.ok) return null; const t = csv(await r.text()), h = t[0].map(x => x.trim()); return t.slice(1).map(x => { const o = {}; h.forEach((k, i) => o[k] = (x[i] || '').trim()); return o; }); }

// one visit like a customer's. Returns what stops people from buying (dead) and what only looks wrong (photos)
async function visit(browser, base, cats, phone, all) {
  const c = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ar-EG' } : { viewport: { width: 1366, height: 850 }, locale: 'ar-EG' });
  await c.route(/\/api\/visit|\/api\/ai|[?&]market=/, r => r.abort()); // no fake visitors in his numbers
  const p = await c.newPage(), er = [], out = { dead: [], photos: [], empty: [] }; p.on('pageerror', e => er.push(String(e.message || e).slice(0, 160)));
  try {
    await p.goto(base + '/?guard=1#shop', { waitUntil: 'domcontentloaded', timeout: 60000 }); await p.waitForSelector('.pc', { timeout: 45000 }).catch(() => {});
    if (!await p.locator('.pc').count()) out.dead.push('صفحة المنتجات فاضية'); 
    for (const id of all ? cats : cats.slice(0, 4)) {
      await p.evaluate(h => { location.hash = h; }, 'cat-' + id); await p.waitForTimeout(900); const seen = await p.waitForSelector('#view .pc', { timeout: 12000 }).then(() => true, () => false);
      if (!seen) { out.empty.push(id); continue; }
      if (!all) continue;
      await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight && y < 30000; y += 700) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 60)); } }); await p.waitForTimeout(1200);
      (await p.evaluate(() => [...document.querySelectorAll('#view .pc')].filter(x => x.style.display === 'none' || [...x.querySelectorAll('.pc-im img')].some(i => i.complete && !i.naturalWidth)).map(x => { const h = x.querySelector('h3,a[href^="#p-"]'); return (h ? h.textContent.trim() : '') || 'منتج'; }))).forEach(n => out.photos.push(n));
    }
    if (out.empty.length === Math.min(cats.length, all ? cats.length : 4)) out.dead.push('الأقسام كلها فاضية');
    await p.evaluate(() => { location.hash = 'shop'; }); await p.waitForTimeout(1500); const b = p.locator('#view [data-add]').first();
    if (!await b.count()) out.dead.push('زرار «أضف للسلة» مش موجود'); else {
      await b.evaluate(x => x.click()); await p.waitForTimeout(700); const n = await p.evaluate(() => { try { return Object.keys(JSON.parse(localStorage.getItem('solvita-cart') || '{}')).length; } catch (e) { return -1; } });
      await p.locator('[data-cart]').first().evaluate(x => x.click()).catch(() => {}); await p.waitForTimeout(1500); if (!await p.locator('#layer #o-name, #layer #o-send').count()) out.dead.push('السلة مابتفتحش' + (n === 0 ? ' أو المنتج مابيتضافش' : ''));
    }
  } catch (e) { out.dead.push('الموقع مافتحش: ' + String(e.message).split('\n')[0].slice(0, 120)); }
  out.errors = [...new Set(er)]; await c.close(); return out;
}
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', json: 'application/json', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', css: 'text/css', svg: 'image/svg+xml' };
// a saved version tried on this machine, so a fault of Google or Vercel is never taken for a fault of the new version
async function trial(browser, sha, cats) {
  const dir = path.join(ROOT, '.guard', 't-' + sha.slice(0, 8)); execFileSync('git', ['worktree', 'add', '--force', '--detach', dir, sha], { cwd: ROOT, stdio: 'ignore' });
  let bad = []; for (const f of fs.readdirSync(path.join(dir, 'api')).filter(x => x.endsWith('.js'))) { try { execFileSync(process.execPath, ['--check', path.join(dir, 'api', f)], { stdio: 'ignore' }); } catch (e) { bad.push('api/' + f); } }
  const s = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html'; const f = path.join(dir, path.normalize(u)); if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('{}'); } r.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
  await new Promise(r => s.listen(0, r)); const v = await visit(browser, 'http://localhost:' + s.address().port, cats, true, false); s.close(); execFileSync('git', ['worktree', 'remove', '--force', dir], { cwd: ROOT, stdio: 'ignore' });
  return bad.concat(v.dead);
}
function back(good) { // the last version that passed, as a new commit with a new number (history is kept, phones pick it up by themselves)
  const cur = /i(\d+)/.exec(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8'))[0], next = 'i' + (+cur.slice(1) + 1);
  const files = git('diff', '--name-only', good, 'HEAD').split('\n').filter(f => f && !/^(p\/|\.github\/|CLAUDE\.md|tools\/|api\/_guard\.js)/.test(f)), has = new Set(git('ls-tree', '-r', '--name-only', '-z', good).split('\0'));
  files.forEach(f => { f = f.replace(/^"|"$/g, ''); if (has.has(f)) git('checkout', good, '--', f); else git('rm', '-q', '--', f); });
  const old = /i(\d+)/.exec(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8'))[0];
  for (const f of ['index.html', 'version.json', 'sw.js']) { const p = path.join(ROOT, f); fs.writeFileSync(p, fs.readFileSync(p, 'utf8').split(old).join(next)); }
  git('config', 'user.name', 'solvita-guard'); git('config', 'user.email', 'guard@users.noreply.github.com'); git('add', '-A', '--', '.', ':!.guard', ':!node_modules', ':!package-lock.json'); git('commit', '-qm', 'Guard: back to the last working version (' + good.slice(0, 7) + '), ' + cur + ' broke the shop'); git('pull', '-q', '--rebase'); git('push', '-q'); return next;
}
async function mail(m) {
  if (DRY || !process.env.ACTIONS_ID_TOKEN_REQUEST_URL) { console.log('MAIL', JSON.stringify(m, null, 1)); return true; }
  const t = await (await fetch(process.env.ACTIONS_ID_TOKEN_REQUEST_URL + '&audience=solvita-guard', { headers: { authorization: 'Bearer ' + process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN } })).json();
  const r = await fetch(SITE + '/api/invoice', { method: 'POST', headers: { 'content-type': 'application/json', origin: SITE }, body: JSON.stringify(Object.assign({ kind: 'guard', token: t.value }, m)) }); console.log('mail', r.status, r.ok ? '' : await r.text()); return r.ok;
}
const names = l => l.slice(0, 4).join('، ') + (l.length > 4 ? ' و' + (l.length - 4) + ' كمان' : '');

(async () => {
  const { chromium } = require('playwright-core'), browser = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
  let st = {}; try { st = JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch (e) {} st.sent = st.sent || {}; st.runs = (st.runs || 0) + 1;
  const bad = [], fixed = [], add = (k, t) => bad.push([k, t]), head = git('rev-parse', 'HEAD'), want = JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8')).v;
  // a version pushed a moment ago needs time to go live
  let live = ''; for (let i = 0; i < 12; i++) { live = ((await (await get(SITE + '/version.json?g=' + Date.now())).json().catch(() => ({}))) || {}).v || ''; if (live === want) break; await wait(20000); }
  const [prod, cat] = await Promise.all([table('products'), table('categories')]), no = v => /^(لا|no)$/i.test(v || '');
  const shown = (prod || []).filter(x => x['الكود'] && !no(x['يظهر'])), byName = {}; (cat || []).forEach(c => { if (c['الكود'] && !no(c['يظهر'])) byName[c['الاسم بالعربي']] = c['الكود']; });
  const cats = [...new Set(shown.map(x => byName[x['القسم']] || byName[Object.keys(byName).find(k => byName[k] === x['القسم'])]).filter(Boolean))];
  console.log('live', live, 'repo', want, 'products', shown.length, 'sections', cats.length);
  if (!prod || !cat || shown.length < 50) add('sheet', 'شيت المنتجات مش مقروء أو فاضي. افتح الشيت واتأكد إنه لسه متشارك بالرابط وإن أسماء الأعمدة زي ما هي.');
  const full = async () => { const ph = await visit(browser, SITE, cats, true, true), pc = await visit(browser, SITE, cats, false, false); return { dead: [...new Set(ph.dead.concat(pc.dead))], empty: ph.empty, photos: [...new Set(ph.photos)], errors: [...new Set(ph.errors.concat(pc.errors))] }; };
  let v = await full(); if (v.dead.length) { console.log('first try', v.dead); await wait(120000); v = await full(); }
  console.log(JSON.stringify(v));
  let rolled = false;
  if (v.dead.length) {
    if (st.good && st.good !== head && (prod || []).length) {
      const a = await trial(browser, head, cats), b = await trial(browser, st.good, cats); console.log('trial now', a, 'good', b);
      if (a.length && !b.length && !DRY) { try { const n = back(st.good); rolled = true; fixed.push('آخر تحديث وقّع الموقع (' + v.dead.join('، ') + ')، فرجع لوحده لآخر نسخة سليمة. رقم النسخة ' + n + '.'); } catch (e) { console.log('back failed', e.message); } }
    }
    if (!rolled) add('dead', 'الموقع فيه عطل بيوقف البيع: ' + v.dead.join('، ') + '.');
  } else if (live === want) st.good = head;
  if (!v.dead.length && v.empty.length) add('empty', 'أقسام مش بتعرض منتجات: ' + names(v.empty.map(i => Object.keys(byName).find(k => byName[k] === i) || i)) + '.');
  if (v.photos.length) { // make the photos again; if they are still missing next time, tell him
    try { execFileSync('gh', ['workflow', 'run', 'bake.yml'], { stdio: 'inherit' }); } catch (e) { console.log('bake', e.message); }
    if (st.photos && v.photos.some(x => st.photos.includes(x))) add('photos', 'صور مش بتفتح، والمنتجات دي مخفية لحد ما تتغير صورتها: ' + names(v.photos) + '.');
  } st.photos = v.photos.slice(0, 200);
  // his sheet: a slip of the finger in a price is worth a mail
  const price = {}, odd = [], jump = [], dup = [], ids = {}; shown.forEach(x => { const id = x['الكود'], t = x['السعر'], n = parseFloat(String(t).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[,٬]/g, '')); if (ids[id]) dup.push(id); ids[id] = 1; if (t && !(n > 0)) odd.push(x['الاسم بالعربي']); if (n > 0) { price[id] = n; const o = (st.price || {})[id]; if (o && (n > o * 2 || n < o / 2)) jump.push(x['الاسم بالعربي'] + ' (من ' + o + ' لـ ' + n + ')'); } });
  if (odd.length) add('odd', 'سعر مكتوب غلط في الشيت: ' + names(odd) + '.'); if (jump.length) add('jump' + jump.length + jump[0], 'أسعار اتغيرت للضعف أو للنص. لو إنت اللي غيرتها، سيبها: ' + names(jump) + '.'); if (dup.length) add('dup', 'كود متكرر في الشيت: ' + names(dup) + '.');
  // a copper cable cannot cost less than the same copper sold as plain wire (4x35 stood at 50,000 for 100 m, 2026-12-28)
  const plain = price['ecol-t-16-r'] / 1600, cheap = []; if (plain > 0) shown.forEach(x => { const m = /(\d+)\s*[×x*X]\s*(\d+(?:\.\d+)?)\s*مم/.exec(x['الاسم بالعربي'] || ''), n = price[x['الكود']]; if (m && n && /كابل|كبل/.test(x['الاسم بالعربي']) && /لفة 100 متر/.test(x['الاسم بالعربي']) && !/تليفون|سماعات|نت|دش|ألوم/.test(x['الاسم بالعربي']) && +m[1] < 6 && +m[2] >= 1 && n < .85 * plain * m[1] * m[2] * 100) cheap.push(x['الاسم بالعربي'] + ' (' + n + ')'); }); if (cheap.length) add('cheap' + cheap.length, 'كابلات سعرها أقل من تمن النحاس اللي فيها، يعني بتخسر فيها: ' + names(cheap) + '.');
  // one photo on different lamps frightens a customer (Ahmed, 2026-12-28): only new cases are told
  const pic = {}; shown.forEach(x => { const u = x['الصورة'].split('?v=')[0]; if (/^نجف|^إضاءة/.test(x['القسم']) && u) (pic[u] = pic[u] || []).push(x['الاسم بالعربي']); }); const same = Object.keys(pic).filter(u => pic[u].length > 1), neu = st.same ? same.filter(u => !st.same.includes(u)) : []; st.same = same; if (neu.length) add('same' + neu[0].slice(-40), 'نفس الصورة على أكتر من منتج: ' + names(neu.map(u => pic[u].slice(0, 2).join(' و'))) + '.');
  if (shown.length > 50) { if (st.count && shown.length < st.count * .85) add('count', 'عدد المنتجات قل من ' + st.count + ' لـ ' + shown.length + '. اتأكد إن مفيش صفوف اتمسحت بالغلط.'); st.price = price; st.count = shown.length; }
  for (const [u, k, n] of [['/api/invoice', 'orders', 'خدمة الطلبات والفواتير'], ['/api/invoice?mail=1', 'mail', 'إرسال الإيميلات'], ['/sitemap.xml', 'map', 'صفحات البحث (جوجل وبينج)'], ['/about', 'about', 'صفحة عن الشركة'], ['/p/manifest.js', 'pman', 'قايمة الصور']]) { const r = await get(SITE + u), t = await r.text(); if (!r.ok || t.length < 5) add(k, n + ' مش بترد دلوقتي.'); else if (k === 'mail') console.log('mail', t.slice(0, 120)); }
  for (const w of ['market.yml', 'refunds.yml', 'bake.yml', 'indexnow.yml', 'guard.yml']) try { if (/disabled/.test(execFileSync('gh', ['api', 'repos/' + process.env.GITHUB_REPOSITORY + '/actions/workflows/' + w, '-q', '.state'], { encoding: 'utf8' }))) { execFileSync('gh', ['api', '-X', 'PUT', 'repos/' + process.env.GITHUB_REPOSITORY + '/actions/workflows/' + w + '/enable']); console.log('enabled', w); } } catch (e) { console.log(w, String(e.message).split('\n')[0]); }
  if (v.errors.length) console.log('page errors', v.errors);
  await browser.close();
  const d = today(), fresh = bad.filter(b => st.sent[b[0]] !== d), week = new Date().getUTCDay() === 0 && st.week !== d; if (!bad.length && st.was) fixed.push('المشكلة اللي بلغناك بيها راحت، والموقع سليم.');
  const good = !bad.length && !fixed.length && (week || !st.week) ? ['الموقع اتراجع ' + (st.runs === 1 ? 'لأول مرة' : st.runs + ' مرة') + '، و' + shown.length + ' منتج و' + cats.length + ' قسم والسلة شغالين.'] : [];
  if (fresh.length || fixed.length || good.length) if (await mail({ bad: fresh.map(b => b[1]), fixed, good }).catch(e => (console.log('mail', e.message), false))) { fresh.forEach(b => st.sent[b[0]] = d); if (good.length) { st.week = d; st.runs = 0; } }
  st.was = bad.length; for (const k in st.sent) if (st.sent[k] < new Date(Date.now() - 864e6).toISOString().slice(0, 10)) delete st.sent[k];
  fs.mkdirSync(path.dirname(STATE), { recursive: true }); fs.writeFileSync(STATE, JSON.stringify(st)); console.log('bad', bad, 'fixed', fixed);
})().catch(e => { console.error(e); process.exit(1); });
