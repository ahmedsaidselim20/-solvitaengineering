// Emails the order invoice (a PDF the customer's browser just built) to the owner and, if the customer left an email,
// to the customer too. Tiny and cheap: no PDF work here, only a call to the mail provider.
// Environment (Vercel): BREVO_API_KEY (or RESEND_API_KEY), INVOICE_FROM (a sender the provider has verified, default
// solvitaengineering@gmail.com), OWNER_EMAIL (where the owner's copy goes, default solvitaengineering@gmail.com).
// GET answers {on:true|false} so the page knows whether to bother building the PDF.
const HITS = new Map();
function tooMany(ip) {
  const now = Date.now(), h = (HITS.get(ip) || []).filter(t => now - t < 10 * 60 * 1000);
  h.push(now); HITS.set(ip, h); return h.length > 6;
}
const clip = (s, n) => String(s == null ? '' : s).slice(0, n);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const OK_ORIGIN = /^https:\/\/((www\.)?solvitaengineering\.com|solvitaengineering\.vercel\.app|[a-z0-9-]+-ahmedsaidselim20s-projects\.vercel\.app|[a-z0-9-]+-ahmed-1b23\.vercel\.app)$/i;

async function send(to, subject, html, name, pdf) {
  const from = process.env.INVOICE_FROM || 'solvitaengineering@gmail.com';
  if (process.env.BREVO_API_KEY) {
    const r = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: { name: 'سولفيتا الهندسية', email: from }, to: [{ email: to }], subject, htmlContent: html, attachment: [{ name, content: pdf }] }) });
    if (!r.ok) throw new Error('brevo ' + r.status + ' ' + clip(await r.text(), 200));
  } else if (process.env.RESEND_API_KEY) {
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ from: 'سولفيتا الهندسية <' + from + '>', to: [to], subject, html, attachments: [{ filename: name, content: pdf }] }) });
    if (!r.ok) throw new Error('resend ' + r.status + ' ' + clip(await r.text(), 200));
  } else throw new Error('not_configured');
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  const fail = (code, err) => { res.statusCode = code; res.end(JSON.stringify({ error: err })); };
  const on = !!(process.env.BREVO_API_KEY || process.env.RESEND_API_KEY);
  if (req.method === 'GET') { res.setHeader('Cache-Control', 'public, max-age=300'); return res.end(JSON.stringify({ on })); }
  if (req.method !== 'POST') return fail(405, 'method');
  if (!on) return fail(503, 'not_configured');
  const origin = String(req.headers.origin || '');
  if (!origin || (!OK_ORIGIN.test(origin) && !/^http:\/\/localhost(:\d+)?$/.test(origin))) return fail(403, 'origin');
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  if (tooMany(ip)) return fail(429, 'busy');
  let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
  if (!b || typeof b.pdf !== 'string' || b.pdf.length < 1000 || b.pdf.length > 3000000 || b.pdf.slice(0, 5) !== 'JVBER') return fail(400, 'bad');
  const no = clip(b.no, 30).replace(/[^A-Za-z0-9-]/g, '') || 'SOL', name = clip(b.name, 80), phone = clip(b.phone, 30), addr = clip(b.addr, 200), pay = clip(b.pay, 120);
  const total = Number(b.total) || 0, email = clip(b.email, 120).trim(), file = 'Solvita-Invoice-' + no + '.pdf';
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 60).map(i => ({ name: clip(i.name, 120), qty: Number(i.qty) || 0, price: Number(i.price) || 0 }));
  const owner = process.env.OWNER_EMAIL || 'solvitaengineering@gmail.com';
  const list = items.map(i => '<tr><td style="padding:4px 8px;border-bottom:1px solid #eee">' + esc(i.name) + '</td><td style="padding:4px 8px;border-bottom:1px solid #eee;text-align:center">' + i.qty + '</td></tr>').join('');
  const table = '<table style="border-collapse:collapse;width:100%;font-size:14px"><tr><th style="text-align:right;padding:4px 8px;background:#0b1b33;color:#f7d46a">الصنف</th><th style="padding:4px 8px;background:#0b1b33;color:#f7d46a">الكمية</th></tr>' + list + '</table>';
  const wrap = body => '<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;max-width:560px;margin:auto;color:#1c2433;line-height:1.8">' + body + '<hr style="border:0;border-top:2px solid #e0ac2b;margin:18px 0 8px"><div style="font-size:12px;color:#6b7280">سولفيتا الهندسية للمقاولات العامة · 01032330331 · solvitaengineering.com</div></div>';
  const mailOwner = wrap('<h2 style="margin:0 0 8px">طلب جديد ' + esc(no) + '</h2><p><b>' + esc(name) + '</b><br>تليفون: ' + esc(phone) + '<br>العنوان: ' + esc(addr) + (email ? '<br>إيميل: ' + esc(email) : '') + '<br>الدفع: ' + esc(pay) + '<br>الإجمالي: <b>' + total.toLocaleString('en-US') + ' ج.م</b></p>' + table + '<p>الفاتورة PDF مرفقة.</p>');
  const mailCust = wrap('<h2 style="margin:0 0 8px">شكرًا لطلبك من سولفيتا الهندسية</h2><p>أهلًا ' + esc(name) + '، استلمنا طلبك رقم <b>' + esc(no) + '</b> وهنتواصل معاك على واتساب لتأكيد الطلب وتوفر المنتجات. نسخة الفاتورة PDF مرفقة.</p>' + table + '<p>الإجمالي: <b>' + total.toLocaleString('en-US') + ' ج.م</b></p>');
  const out = { owner: false, customer: false };
  try { await send(owner, 'طلب جديد ' + no + ' - ' + name, mailOwner, file, b.pdf); out.owner = true; } catch (e) { out.err = clip(e.message, 160); }
  if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.toLowerCase() !== owner.toLowerCase()) { try { await send(email, 'فاتورتك من سولفيتا الهندسية ' + no, mailCust, file, b.pdf); out.customer = true; } catch (e) { out.err = clip(e.message, 160); } }
  res.statusCode = out.owner || out.customer ? 200 : 502; res.end(JSON.stringify(out));
};
