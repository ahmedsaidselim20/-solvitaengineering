// Emails the order invoice (a PDF the customer's browser just built) to the owner and, if the customer left an email,
// to the customer too. Tiny and cheap: no PDF work here, only a call to the mail provider.
// Environment (Vercel): BREVO_API_KEY (or RESEND_API_KEY), INVOICE_FROM (a sender the provider has verified, default
// solvitaengineering@gmail.com), OWNER_EMAIL (where the owner's copy goes, default solvitaengineering@gmail.com).
// GET ?track=<order no> answers {step} from the private orders book (api/_orders.js); POST {kind:'order'} writes an order there.
// GET answers {on:true|false} so the page knows whether to bother building the PDF.
const orders = require('./_orders.js');
const HITS = new Map();
function tooMany(ip, max) {
  const now = Date.now(), h = (HITS.get(ip) || []).filter(t => now - t < 10 * 60 * 1000);
  h.push(now); HITS.set(ip, h); return h.length > (max || 6);
}
const clip = (s, n) => String(s == null ? '' : s).slice(0, n);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const OK_ORIGIN = /^https:\/\/((www\.)?solvitaengineering\.com|solvitaengineering\.vercel\.app|[a-z0-9-]+-ahmedsaidselim20s-projects\.vercel\.app|[a-z0-9-]+-ahmed-1b23\.vercel\.app)$/i;

async function send(to, subject, html, name, pdf, own) {
  const gm = await orders.mailer();
  if (gm) {
    const r = await fetch(gm.url, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ key: gm.key, to, subject, html, name, pdf }) }), x = await r.text(); let j = {}; try { j = JSON.parse(x); } catch (e) {}
    if (!j.ok) { console.error('gmail', r.status, clip(j.error || x, 200)); throw new Error('gmail ' + r.status + ' ' + clip(j.error || '', 80)); }
    return;
  }
  const from = process.env.INVOICE_FROM || 'solvitaengineering@gmail.com';
  if (process.env.BREVO_API_KEY) {
    const r = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: { name: 'سولفيتا الهندسية', email: from }, to: [{ email: to }], subject, htmlContent: html, attachment: [{ name, content: pdf }] }) });
    if (!r.ok) throw new Error('brevo ' + r.status + ' ' + clip(await r.text(), 200));
  } else if (process.env.RESEND_API_KEY) {
    // Resend sends only from a domain verified there, never from a gmail address; its own test sender reaches only the address the Resend account was opened with
    const mine = /@gmail\.com$/i.test(from) ? 'invoice@solvitaengineering.com' : from, errs = [];
    for (const f of own ? [mine, 'onboarding@resend.dev'] : [mine]) {
      const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'content-type': 'application/json' },
        body: JSON.stringify({ from: 'سولفيتا الهندسية <' + f + '>', to: [to], reply_to: 'solvitaengineering@gmail.com', subject, html, attachments: [{ filename: name, content: pdf }] }) });
      if (r.ok) return; errs.push('resend ' + r.status + ' ' + clip(await r.text(), 200));
    }
    console.error('mail', errs.join(' / ')); throw new Error(errs.join(' / '));
  } else throw new Error('not_configured');
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  const fail = (code, err) => { res.statusCode = code; res.end(JSON.stringify({ error: err })); };
  const book0 = !!(req.body && (req.body.kind === 'order' || /"kind":"order"/.test(typeof req.body === 'string' ? req.body : ''))), on = !book0 && (!!(process.env.BREVO_API_KEY || process.env.RESEND_API_KEY) || !!(await orders.mailer()));
  if (req.method === 'GET' && (req.query || {}).track) {
    res.setHeader('Cache-Control', 'no-store');
    try { return res.end(JSON.stringify({ step: await orders.track(String(req.query.track)), disc: await orders.disc(String(req.query.track)), mail: await orders.mailed(String(req.query.track)) })); } catch (e) { console.error('track', e.message); return fail(502, 'track'); }
  }
  if (req.method === 'GET' && (req.query || {}).mail) { // is the Resend key accepted, and is the shop's domain verified there; sends nothing
    let out = { key: false }; const gm = await orders.mailer(); if (gm) { let ok = false; try { ok = /solvita-mail/.test(await (await fetch(gm.url)).text()); } catch (e) {} res.setHeader('Cache-Control', 'no-store'); return res.end(JSON.stringify({ gmail: ok })); } try {
      const r = await fetch('https://api.resend.com/domains', { headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY } }), j = await r.json();
      out = r.ok ? { key: true, domain: ((j.data || []).filter(x => /(^|\.)solvitaengineering\.com$/.test(x.name))[0] || {}).status || 'none' } : { key: j.name === 'restricted_api_key', domain: 'unknown' };
    } catch (e) { out.err = true; }
    res.setHeader('Cache-Control', 'no-store'); return res.end(JSON.stringify(out));
  }
  if (req.method === 'GET' && (req.query || {}).o) { // /o/<id>: a small page with a WhatsApp preview card that jumps to the order
    let o = null, bad = false; try { o = await orders.open(String(req.query.o)); } catch (e) { bad = true; console.error('open', e.message); }
    const title = o ? 'طلب رقم ' + o.no : 'سولفيتا الهندسية', desc = o ? o.n + ' صنف، الإجمالي ' + o.total.toLocaleString('en-US') + ' ج.م. دوس هنا تشوف الفاتورة وتتابع الطلب.' : bad ? 'ماقدرناش نفتح الطلب دلوقتي. جرّب تاني بعد دقيقة.' : 'لينك الطلب مش صحيح. افتحه من رسالة الواتساب مرة تانية.';
    res.statusCode = o ? 200 : bad ? 502 : 404; res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Robots-Tag', 'noindex');
    return res.end('<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(title) + '</title><meta property="og:type" content="website"><meta property="og:site_name" content="سولفيتا الهندسية"><meta property="og:title" content="' + esc(title) + '"><meta property="og:description" content="' + esc(desc) + '"><meta property="og:image" content="https://www.solvitaengineering.com/icon-512.png"><style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:18px;padding:24px;box-sizing:border-box;text-align:center;background:#0b1b33;color:#fff;font:600 17px/1.8 Tahoma,Arial,sans-serif}a{background:#e5ae33;color:#1a1204;padding:12px 26px;border-radius:12px;text-decoration:none}</style></head><body><img src="/icon-192.png" width="72" height="72" alt=""><div>' + esc(o ? 'بنفتح طلبك...' : desc) + '</div><a href="/' + esc(o ? o.hash : '') + '">' + (o ? 'افتح الطلب' : 'افتح الموقع') + '</a>' + (o ? '<script>location.replace(' + JSON.stringify('/' + o.hash) + ')</script>' : '') + '</body></html>');
  }
  if (req.method === 'GET' && (req.query || {}).code) { // is this discount code good, and what does it give
    res.setHeader('Cache-Control', 'no-store');
    if (tooMany(String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() + '#c', 15)) return fail(429, 'busy');
    try { const c = await orders.coupon(String(req.query.code)); return res.end(JSON.stringify(!c || c.why === 'off' ? { no: 'none' } : c.why ? { no: c.why } : { code: c.code, pct: c.pct, val: c.val, min: c.min, cap: c.cap })); } catch (e) { console.error('code', e.message); return fail(502, 'code'); }
  }
  if (req.method === 'GET') { res.setHeader('Cache-Control', 'public, max-age=60'); return res.end(JSON.stringify({ on, codes: await orders.anyCode() })); }
  if (req.method !== 'POST') return fail(405, 'method');
  const origin = String(req.headers.origin || '');
  if (!origin || (!OK_ORIGIN.test(origin) && !/^http:\/\/localhost(:\d+)?$/.test(origin))) return fail(403, 'origin');
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
  if (b && b.kind === 'find') {
    res.setHeader('Cache-Control', 'no-store'); if (tooMany(ip + '#f', 10)) return fail(429, 'busy');
    try { return res.end(JSON.stringify({ hash: await orders.find(clip(b.no, 60), clip(b.phone, 30)) })); } catch (e) { console.error('find', e.message); return fail(502, 'find'); }
  }
  if (b && b.kind === 'mine') {
    res.setHeader('Cache-Control', 'no-store'); if (tooMany(ip + '#m', 30)) return fail(429, 'busy');
    try { return res.end(JSON.stringify({ list: await orders.mine(b.token) })); } catch (e) { console.error('mine', e.message); return fail(502, 'mine'); }
  }
  const book = !!(b && b.kind === 'order');
  if (tooMany(ip + (book ? '#o' : ''), 15)) return fail(429, 'busy');
  if (!book && !on) return fail(503, 'not_configured');
  if (!book && (!b || typeof b.pdf !== 'string' || b.pdf.length < 1000 || b.pdf.length > 4000000 || b.pdf.slice(0, 5) !== 'JVBER')) return fail(400, 'bad');
  const no = clip(b.no, 30).replace(/[^A-Za-z0-9-]/g, '') || 'SOL', name = clip(b.name, 80), phone = clip(b.phone, 30), addr = clip(b.addr, 200), pay = clip(b.pay, 120);
  const total = Number(b.total) || 0, email = clip(b.email, 120).trim(), file = 'Solvita-Invoice-' + no + '.pdf';
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, book ? 200 : 60).map(i => ({ name: clip(i.name, 160), sec: clip(i.sec, 60), qty: Number(i.qty) || 0, price: Number(i.price) || 0 }));
  const owner = process.env.OWNER_EMAIL || 'solvitaengineering@gmail.com';
  const note = clip(b.note, 300), n2 = n => (Number(n) || 0).toLocaleString('en-US'), link = /^https:\/\/www\.solvitaengineering\.com\/#order\/[^\s"<>]{5,3000}$/.test(String(b.link || '')) ? b.link : '';
  const waTo = (p, text) => 'https://wa.me/' + p + '?text=' + encodeURIComponent(text), d = orders.phone(phone).replace(/\D/g, ''), custWa = /^01\d{9}$/.test(d) ? '2' + d : /^20\d{10}$/.test(d) ? d : '';
  if (book) {
    if (!orders.NO.test(no) || !name.trim() || !phone.trim() || !items.length) return fail(400, 'bad');
    try { const sum = items.reduce((t, i) => t + i.qty * i.price, 0); const ok = await orders.add({ no, name, phone, addr, pay, note, email, code: clip(b.code, 30), total: sum, items, link, wa: custWa ? waTo(custWa, 'أهلاً ' + name + '، مع حضرتك سولفيتا الهندسية بخصوص طلبك رقم ' + no + '.') : '' }); if (ok === 'added' && b.prev) await orders.replace({ no: String(b.prev.no), key: String(b.prev.key) }, no).catch(e => console.error('replace', e.message)); return res.end(JSON.stringify({ ok })); }
    catch (e) { console.error('order', e.message); return fail(502, 'book'); }
  }
  // mail clients only understand tables and inline styles
  const F = 'font-family:Tahoma,Arial,sans-serif;', cell = 'padding:12px 8px;border-bottom:1px solid #e6eaf2;font-size:14px;line-height:1.7;color:#14213a;' + F;
  const rows = items.map((i, k) => '<tr><td style="' + cell + '"><b>' + (k + 1) + '. ' + esc(i.name) + '</b><br><span style="color:#66718a;font-size:13px">' + n2(i.qty) + ' × ' + n2(i.price) + ' ج.م</span></td><td align="left" style="' + cell + 'white-space:nowrap;font-weight:bold">' + n2(i.qty * i.price) + ' ج.م</td></tr>').join('');
  const disc = Math.max(0, Number(b.disc) || 0), discRow = disc ? '<tr><td style="' + cell + 'color:#1b6b3a"><b>خصم' + (() => { const g = total + disc, k = Math.round(disc / g * 100); return k && Math.abs(disc - Math.round(g * k / 100)) <= 1 ? ' ' + k + '%' : ''; })() + ' بكود ' + esc(clip(b.code, 30)) + '</b></td><td align="left" style="' + cell + 'white-space:nowrap;font-weight:bold;color:#1b6b3a">- ' + n2(disc) + ' ج.م</td></tr>' : '';
  const table = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">' + rows + discRow + '</table><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:14px"><tr><td bgcolor="#0b1b33" style="padding:15px 18px;color:#ffffff;font-size:15px;font-weight:bold;' + F + '">الإجمالي</td><td bgcolor="#0b1b33" align="left" style="padding:15px 18px;color:#f5cd5b;font-size:20px;font-weight:bold;white-space:nowrap;' + F + '">' + n2(total) + ' ج.م</td></tr></table>';
  const line = (k, v) => v ? '<tr><td style="padding:4px 0;color:#66718a;font-size:13px;width:92px;vertical-align:top;' + F + '">' + k + '</td><td style="padding:4px 0;color:#14213a;font-size:14px;font-weight:bold;' + F + '">' + v + '</td></tr>' : '';
  const card = x => '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px"><tr><td bgcolor="#f4f6fa" style="padding:14px 18px;border-radius:12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + x + '</table></td></tr></table>';
  const btn = (href, label, bg, fg) => '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px"><tr><td align="center" bgcolor="' + bg + '" style="border-radius:12px"><a href="' + esc(href) + '" style="display:block;padding:14px;color:' + fg + ';text-decoration:none;font-weight:bold;font-size:15px;' + F + '">' + label + '</a></td></tr></table>';
  const wrap = (title, intro, body) => '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;padding:0;background:#eef1f6"><table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" bgcolor="#eef1f6"><tr><td align="center" style="padding:22px 10px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px" bgcolor="#ffffff">' +
    '<tr><td bgcolor="#0b1b33" style="padding:20px 24px;border-bottom:4px solid #e5ae33"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td><img src="https://www.solvitaengineering.com/icon-192.png" width="46" height="46" alt="Solvita" style="display:block;border-radius:10px"></td><td style="padding:0 14px;color:#ffffff;font-size:18px;font-weight:bold;' + F + '">سولفيتا الهندسية</td></tr></table></td></tr>' +
    '<tr><td style="padding:26px 24px 28px;' + F + '"><h1 style="margin:0 0 8px;font-size:21px;line-height:1.5;color:#0b1b33;' + F + '">' + title + '</h1><p style="margin:0 0 18px;font-size:14px;line-height:1.9;color:#3d4a63;' + F + '">' + intro + '</p>' + body + '</td></tr>' +
    '<tr><td style="padding:16px 24px;border-top:1px solid #e6eaf2;color:#66718a;font-size:12px;line-height:1.9;' + F + '">سولفيتا الهندسية للمقاولات العامة<br>عمارات العبور، صلاح سالم، مصر الجديدة، القاهرة<br><span dir="ltr">01032330331</span> · www.solvitaengineering.com</td></tr></table></td></tr></table></body></html>';
  const mailOwner = wrap('طلب جديد من ' + esc(name), 'الفاتورة PDF مرفقة مع الرسالة.', card(line('رقم الطلب', '<span dir="ltr">' + esc(no) + '</span>') + line('الاسم', esc(name)) + line('التليفون', '<a href="tel:' + esc(d) + '" style="color:#14213a" dir="ltr">' + esc(phone) + '</a>') + line('العنوان', esc(addr)) + line('الإيميل', esc(email)) + line('الدفع', esc(pay)) + line('ملاحظات', esc(note))) + table +
    (custWa ? btn(waTo(custWa, 'أهلاً ' + name + '، مع حضرتك سولفيتا الهندسية بخصوص طلبك رقم ' + no + '.'), 'كلّم العميل على واتساب', '#1f9d57', '#ffffff') : '') + (link ? btn(link, 'افتح الفاتورة على الموقع', '#e5ae33', '#1a1204') : ''));
  const mailCust = wrap('شكرًا لطلبك يا ' + esc(name), 'استلمنا طلبك، وهنتواصل معاك على واتساب نأكد توفر الأصناف والأسعار قبل الدفع. الفاتورة المبدئية PDF مرفقة مع الرسالة.', card(line('رقم الطلب', '<span dir="ltr">' + esc(no) + '</span>') + line('العنوان', esc(addr)) + line('الدفع', esc(pay))) + table +
    (link ? btn(link, 'تابع طلبك والفاتورة', '#e5ae33', '#1a1204') : '') + btn(waTo('201032330331', 'السلام عليكم، بخصوص طلبي رقم ' + no), 'اسألنا على واتساب', '#1f9d57', '#ffffff'));
  const out = { owner: false, customer: false };
  const jobs = [send(owner, 'طلب جديد: ' + name + ' - ' + total.toLocaleString('en-US') + ' ج.م - ' + no, mailOwner, file, b.pdf, true).then(() => { out.owner = true; })];
  if (/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(email) && email.toLowerCase() !== owner.toLowerCase()) jobs.push(send(email, 'فاتورة طلبك من سولفيتا الهندسية ' + no, mailCust, file, b.pdf).then(() => { out.customer = true; }));
  await Promise.all(jobs.map(p => p.catch(e => { out.err = clip(e.message, 160); })));
  const at = new Date().toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' });
  await orders.mark(no, (out.owner && out.customer ? 'الفاتورة اتبعتت للاتنين' : out.owner ? (jobs.length > 1 ? 'الفاتورة وصلت لك بس' : 'الفاتورة اتبعتت لك') : out.customer ? 'الفاتورة اتبعتت للعميل بس' : 'الإيميل فشل') + ' ' + at + (out.err ? ' (' + clip(out.err, 60) + ')' : '')).catch(e => console.error('mark', e.message));
  res.statusCode = out.owner || out.customer ? 200 : 502; res.end(JSON.stringify(out));
};
