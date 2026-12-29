// Visitors: every visit (once per browser session) and every WhatsApp-button click is written as a row in the
// PRIVATE sheet's «زوار» tab, never the shop sheet, which is public (time in Cairo, visitor id, new or returning, city / country from Vercel's headers,
// device, where they came from, page). No IP address is stored.
// A new visitor or a WhatsApp click also pings Ahmed on WhatsApp / Telegram when CALLMEBOT_* / TELEGRAM_* are set.
// GET returns { count } = real number of visits, for the header counter. Below SHOW visits only Ahmed gets the number
// (his Google sign-in token in the Authorization header); everyone else gets 0 (Ahmed, 2026-12-27).
const crypto = require('crypto');
const SHEET = '1NYqJ6bPDof_Fdfd0GU8FCJMIFMEEoHCvOBYs_pCKOpM', SHOW = 1000;
const BOSS = ['ahmedsaid2022selimhassouna@gmail.com', 'solvitaengineering@gmail.com'];
const TAB = 'زوار';
const HEAD = ['الوقت', 'الزائر', 'جديد؟', 'المدينة', 'الدولة', 'الجهاز', 'جاي منين', 'الصفحة', 'الحدث', 'التفاصيل', 'ثواني', 'فتح من', 'لمس الصفحة'];
// what the page may report. acc / own / forget need the Google sign-in token: nobody can put another person's mail here
const EV = { visit: 'زيارة', wa: 'ضغط واتساب', trail: 'تصفّح', inst: 'تنزيل التطبيق', ord: 'طلب', acc: 'حساب', own: 'المالك' };
let TOK = null, TOK_T = 0, READY = false, CNT = null, CNT_T = 0;

async function token(sa) {
  if (TOK && Date.now() - TOK_T < 2400000) return TOK;
  const now = Math.floor(Date.now() / 1000);
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = b64({ alg: 'RS256', typ: 'JWT' }), body = b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/spreadsheets', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3000 });
  const sig = crypto.createSign('RSA-SHA256').update(head + '.' + body).sign(sa.private_key).toString('base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + head + '.' + body + '.' + sig });
  const j = await r.json(); if (!j.access_token) throw new Error('auth ' + (j.error || r.status));
  TOK = j.access_token; TOK_T = Date.now();
  return TOK;
}
const api = (tok, path, opt) => fetch('https://sheets.googleapis.com/v4/spreadsheets/' + SHEET + path, Object.assign({ headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' } }, opt)).then(async r => { const j = await r.json(); if (!r.ok) throw new Error((j.error && j.error.message) || r.status); return j; });
const rng = a1 => encodeURIComponent(TAB + '!' + a1);

async function ensureTab(tok) {
  if (READY) return;
  const meta = await api(tok, '?fields=sheets.properties.title');
  if (!(meta.sheets || []).some(x => x.properties.title === TAB)) {
    await api(tok, ':batchUpdate', { method: 'POST', body: JSON.stringify({ requests: [{ addSheet: { properties: { title: TAB, gridProperties: { frozenRowCount: 1 } } } }] }) });
    await api(tok, '/values/' + rng('A1:M1') + '?valueInputOption=RAW', { method: 'PUT', body: JSON.stringify({ values: [HEAD] }) });
  }
  READY = true;
}
async function count(tok) {
  if (CNT != null && Date.now() - CNT_T < 60000) return CNT;
  const v = await api(tok, '/values/' + rng('I2:I200000'));
  CNT = (v.values || []).filter(r => r[0] === 'زيارة').length; CNT_T = Date.now();
  return CNT;
}

function device(ua) {
  ua = String(ua || '');
  const os = /iPhone/.test(ua) ? 'آيفون' : /iPad/.test(ua) ? 'آيباد' : /Android/.test(ua) ? 'أندرويد' : /Windows/.test(ua) ? 'ويندوز' : /Mac OS/.test(ua) ? 'ماك' : /Linux/.test(ua) ? 'لينكس' : 'غير معروف';
  const br = /FBAN|FBAV|FB_IAB/.test(ua) ? 'فيسبوك' : /Instagram/.test(ua) ? 'إنستجرام' : /WhatsApp/.test(ua) ? 'واتساب' : /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /Firefox/.test(ua) ? 'Firefox' : '';
  return os + (br ? ' · ' + br : '');
}
// q = the mark in the address (?s=wa, utm_source, or the one Facebook, Google, Instagram and TikTok add themselves); in = opened inside their app
function from(ref, host, q, ua, page) {
  const m = { wa: 'واتساب', whatsapp: 'واتساب', fb: 'فيسبوك', facebook: 'فيسبوك', ig: 'إنستجرام', instagram: 'إنستجرام', tt: 'تيك توك', tiktok: 'تيك توك', google: 'جوجل', mail: 'إيميل', card: 'كارت أو QR' }[String(q || '').toLowerCase()]; if (m) return m;
  if (/^android-app:\/\//.test(ref || '')) return /solvita/.test(ref) ? 'Google Play' : 'تطبيق'; const u = String(ua || ''), app = /FBAN|FBAV|FB_IAB/.test(u) ? 'فيسبوك' : /Instagram/.test(u) ? 'إنستجرام' : /WhatsApp/.test(u) ? 'واتساب' : /TikTok|musical_ly/.test(u) ? 'تيك توك' : ''; if (app) return app;
  if (!ref) return /^#(order|receipt)\//.test(page || '') ? 'لينك فاتورة' : /^#ask/.test(page || '') ? 'واتساب' : 'مباشر';
  try { const h = new URL(ref).hostname.replace(/^www\./, ''); if (h === host || h.endsWith('.vercel.app')) return /^#(order|receipt)\//.test(page || '') ? 'لينك فاتورة' : '';
    return /google\./.test(h) ? 'جوجل' : /facebook|fb\./.test(h) ? 'فيسبوك' : /instagram/.test(h) ? 'إنستجرام' : /whatsapp|wa\.me/.test(h) ? 'واتساب' : /tiktok/.test(h) ? 'تيك توك' : h; } catch (e) { return ''; }
}
const dec = s => { try { return decodeURIComponent(String(s || '')); } catch (e) { return String(s || ''); } };
// a searched word is kept readable in the sheet: ?شريط_ليد:12. No phone numbers, no mails
const ask = x => { const m = /^\?(.+):(\d+)$/.exec(x), w = dec(m[1]).replace(/[\s:_]+/g, '_').replace(/[\u0000-\u001f<>]/g, '').slice(0, 40); return !w || /@/.test(w) || w.replace(/[^0-9٠-٩]/g, '').length > 7 ? '' : '?' + w + ':' + m[2]; };
const clip = (s, n) => String(s || '').replace(/[\r\n\t]+/g, ' ').slice(0, n);

async function notify(text) {
  const jobs = [];
  const phone = process.env.CALLMEBOT_PHONE, key = process.env.CALLMEBOT_KEY;
  if (phone && key) jobs.push(fetch('https://api.callmebot.com/whatsapp.php?phone=' + encodeURIComponent(phone) + '&apikey=' + encodeURIComponent(key) + '&text=' + encodeURIComponent(text)).catch(() => 0));
  const tg = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
  if (tg && chat) jobs.push(fetch('https://api.telegram.org/bot' + tg + '/sendMessage', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text }) }).catch(() => 0));
  await Promise.all(jobs);
}

function body(req) {
  return new Promise(ok => {
    if (req.body) return ok(typeof req.body === 'string' ? safe(req.body) : req.body);
    let d = ''; req.on('data', c => { d += c; if (d.length > 4000) req.destroy(); }); req.on('end', () => ok(safe(d))); req.on('error', () => ok({}));
  });
}
function safe(s) { try { return JSON.parse(s) || {}; } catch (e) { return {}; } }

async function isBoss(req) {
  const m = /^Bearer (\S+)$/.exec(req.headers.authorization || ''); if (!m) return false;
  try { return BOSS.includes(await require('./_orders.js').whoIs(m[1])); } catch (e) { return false; }
}
const mailOf = async t => { try { return await require('./_orders.js').whoIs(String(t || '')); } catch (e) { return null; } };
// the owner's screen: only after his sign-in is checked
async function who(tok, req, res) {
  if (!await isBoss(req)) { res.statusCode = 403; return res.end('{"error":"owner"}'); }
  const d = +((/[?&]d=(\d{1,3})/.exec(req.url) || [])[1] || 0), [v, o] = await Promise.all([api(tok, '/values/' + rng('A2:M200000')), require('./_orders.js').all().catch(() => [])]);
  return res.end(JSON.stringify(require('./_visits.js').stats((v.values || []).slice(-12000), o, d)));
}
// an account was deleted: its mail leaves the visits log too
async function forget(tok, em) {
  const v = (await api(tok, '/values/' + rng('I2:J200000'))).values || [], data = []; v.forEach((r, i) => { if (r[0] === EV.acc && String(r[1] || '').toLowerCase() === em) data.push({ range: TAB + '!J' + (i + 2), values: [['']] }); });
  if (data.length) await api(tok, '/values:batchUpdate', { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data }) });
}
const pub = n => JSON.stringify({ count: n >= SHOW ? n : 0 });

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
  const raw = process.env.GOOGLE_SA_JSON;
  if (!raw) { res.statusCode = 503; return res.end('{"error":"not_configured"}'); }
  try {
    const tok = await token(JSON.parse(raw));
    if (req.method !== 'POST' && /[?&]who=1/.test(req.url || '')) return await who(tok, req, res);
    await ensureTab(tok);
    if (req.method !== 'POST') { const n = await count(tok); return res.end(n < SHOW && await isBoss(req) ? JSON.stringify({ count: n }) : pub(n)); }
    const b = await body(req), H = req.headers, net = require('./_net.js');
    if (net.many('vis' + net.ipOf(req), 150) || !/^https:\/\/((www\.)?solvitaengineering\.com|solvitaengineering\.vercel\.app)$/i.test(String(H.origin || ''))) return res.end(pub(await count(tok)));
    if (/bot|crawl|spider|slurp|preview|lighthouse|headless/i.test(H['user-agent'] || '')) return res.end(pub(await count(tok)));
    const host = String(H['x-forwarded-host'] || H.host || '').replace(/^www\./, '');
    if (b.ev === 'forget') { const em = await mailOf(b.token); if (em) await forget(tok, em); return res.end('{"ok":true}'); }
    const ev = EV[Object.prototype.hasOwnProperty.call(EV, b.ev) ? b.ev : 'visit']; let info = '';
    if (b.ev === 'acc' || b.ev === 'own') { const em = await mailOf(b.token); if (!em || BOSS.includes(em) !== (b.ev === 'own')) return res.end('{}'); if (b.ev === 'acc') info = em; }
    else if (b.ev === 'trail') { info = String(b.d || '').split(' ').filter(x => /^(#[^\s:]{1,120}:\d{1,5}|\+[^\s]{1,80}|\?[^\s:]{1,400}:\d{1,5})$/.test(x)).slice(0, 40).map(x => x[0] === '?' ? ask(x) : x.replace(/^(#order%2F[^%:]+)[^:]*/i, '$1').replace(/^(#(?:order|receipt)\/[^\/:]+)[^:]*/, '$1')).filter(Boolean).join(' ').slice(0, 1800); if (!info) return res.end('{}'); }
    else if (b.ev === 'ord') { if (!/^SOL-\d{6}-\d{6}$/.test(b.d || '')) return res.end('{}'); info = b.d; }
    else if (b.ev === 'inst') info = /^android-app:\/\//.test(b.ref || '') ? 'Google Play' : 'من الموقع';
    const secs = b.ev === 'trail' ? Math.max(0, Math.min(7200, Math.round(Number(b.s) || 0))) : '';
    const city = dec(H['x-vercel-ip-city']), country = String(H['x-vercel-ip-country'] || '');
    const time = new Date().toLocaleString('en-GB', { timeZone: 'Africa/Cairo', hour12: false }).replace(',', '');
    const vid = clip(b.vid, 12).replace(/[^a-z0-9]/gi, '') || '?';
    const isNew = ev !== 'زيارة' ? '' : b.n ? 'جديد' : 'راجع تاني';
    const dev = device(H['user-agent']), page = clip(b.page, 80).replace(/^(#(?:order|receipt)\/[^\/]+).*/, '$1') || '#home', src = b.ev === 'visit' || !b.ev ? from(b.ref, host, b.q, H['user-agent'], page) : ''; // never the order's secret key
    await api(tok, '/values/' + rng('A:M') + ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS', { method: 'POST', body: JSON.stringify({ values: [[time, vid, isNew, city, country, dev, src, page, ev, info, secs, b.app ? 'التطبيق' : 'المتصفح', b.h ? 'نعم' : '']] }) });
    if (ev === 'زيارة' && CNT != null) CNT++;
    const where = [city, country].filter(Boolean).join('، ') || 'مكان غير معروف';
    if (b.ev === 'inst') await notify('📥 حد نزّل تطبيق سولفيتا\n' + where + ' · ' + dev + '\n' + info);
    if (ev === 'ضغط واتساب') await notify('📲 حد ضغط على واتساب من موقع سولفيتا\n' + where + ' · ' + dev + '\nالصفحة: ' + page);
    else if (b.n && ev === 'زيارة') await notify('👀 زائر جديد على موقع سولفيتا\n' + where + ' · ' + dev + (src ? '\nجاي من: ' + src : '') + '\nالصفحة: ' + page);
    res.end(pub(await count(tok)));
  } catch (e) {
    res.statusCode = 500; res.end(JSON.stringify({ error: String(e.message || e).slice(0, 200) }));
  }
};
