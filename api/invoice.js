// Emails the order invoice (a PDF the customer's browser just built) to the owner and, if the customer left an email,
// to the customer too. Tiny and cheap: no PDF work here, only a call to the mail provider.
// Environment (Vercel): BREVO_API_KEY (or RESEND_API_KEY), INVOICE_FROM (a sender the provider has verified, default
// solvitaengineering@gmail.com), OWNER_EMAIL (where the owner's copy goes, default solvitaengineering@gmail.com).
// GET ?track=<order no> answers {step} from the private orders book (api/_orders.js); POST {kind:'order'} writes an order there.
// GET answers {on:true|false} so the page knows whether to bother building the PDF.
const orders = require('./_orders.js');
const xpay = require('./_xpay.js')(orders);
const bosta = require('./_bosta.js')(orders); // shipping
const HITS = new Map(); let RFQ_T = 0;
function tooMany(ip, max) {
  const now = Date.now(), h = (HITS.get(ip) || []).filter(t => now - t < 10 * 60 * 1000);
  h.push(now); HITS.set(ip, h); if (HITS.size > 5000) for (const [k, v] of HITS) if (now - v[v.length - 1] > 600000) HITS.delete(k); return h.length > (max || 6);
}
const clip = (s, n) => String(s == null ? '' : s).slice(0, n);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const OK_ORIGIN = /^https:\/\/((www\.)?solvitaengineering\.com|solvitaengineering\.vercel\.app|[a-z0-9-]+-ahmedsaidselim20s-projects\.vercel\.app|[a-z0-9-]+-ahmed-1b23\.vercel\.app)$/i;

const plain = h => h.replace(/<(style|head)[\s\S]*?<\/\1>/g, '').replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g, '$2 $1').replace(/<br>|<\/(tr|p|h1|div)>/g, '\n').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
async function send(to, subject, html, name, pdf, own) {
  const gm = await orders.mailer();
  if (gm && gm.rs) { // the shop's own domain first; if Resend refuses (domain not verified yet, limit reached), the owner's Gmail takes over
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + gm.rs, 'content-type': 'application/json' },
      body: JSON.stringify({ from: 'سولفيتا الهندسية <invoice@solvitaengineering.com>', to: [to], reply_to: 'solvitaengineering@gmail.com', subject, html, text: plain(html), ...(pdf ? { attachments: [{ filename: name, content: pdf }] } : {}) }) }).catch(e => ({ ok: false, status: 0, text: async () => e.message }));
    if (r.ok) return; console.error('resend', r.status, clip(await r.text(), 200)); if (!gm.url || !pdf) throw new Error('resend ' + r.status);
  }
  if (gm && gm.url) {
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

// Mail clients only understand tables and inline styles. Gmail on phones repaints dark areas in dark mode (navy came out lilac), so the design is all light areas with dark text:
// Gmail turns those into a clean dark version by itself. No navy blocks, no white text on colour. The navy header is a picture (img/mail-head2.png): pictures keep their colours in dark mode, like the product photos.
const F = 'font-family:Tahoma,Arial,sans-serif;', INK = '#14213a', DIM = '#5b6780', LINE = '#e3e7ef', cell = 'padding:14px 0;border-bottom:1px solid ' + LINE + ';font-size:15px;line-height:1.7;color:' + INK + ';' + F;
const T = (inner, st) => '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;' + (st || '') + '">' + inner + '</table>';
const sum = (k, v, st) => '<tr><td style="padding:7px 0;font-size:15px;color:' + DIM + ';' + F + (st || '') + '">' + k + '</td><td align="left" style="padding:7px 0;font-size:15px;white-space:nowrap;color:' + INK + ';' + F + (st || '') + '">' + v + '</td></tr>';
const line = (k, v) => v ? '<tr><td style="padding:5px 0;color:' + DIM + ';font-size:14px;width:112px;white-space:nowrap;vertical-align:top;' + F + '">' + k + '</td><td style="padding:5px 0;color:' + INK + ';font-size:14px;font-weight:bold;' + F + '">' + v + '</td></tr>' : '';
const card = x => T('<tr><td bgcolor="#f4f6fa" style="padding:14px 18px;border-radius:12px;background:#f4f6fa">' + T(x) + '</td></tr>', 'margin:0 0 14px;');
const btn = (href, label, bg, fg) => T('<tr><td align="center" bgcolor="' + bg + '" style="border-radius:12px;background:' + bg + ';border:1px solid ' + fg + '"><a href="' + esc(href) + '" style="display:block;padding:14px;color:' + fg + ';text-decoration:none;font-weight:bold;font-size:16px;' + F + '">' + label + '</a></td></tr>', 'margin-top:14px;border-collapse:separate;');
const RATE = btn('https://www.solvitaengineering.com/rate', '★ قيّم الشركة', '#f1f4f9', '#14213a');
// one invoice line with the product's photo (made small and on white by /wa-photo); no code or no photo = the shop's logo
// the delivery line: the governorate's emblem, img/gov/<index in SGOV>.png
const gov = (id, b) => { const m = /^ship-(\d{1,2})-/.exec(id || ''), n = /^الشحن - ([^(]+)/.exec(b || ''), i = m ? +m[1] : n ? orders.SGOV.indexOf(n[1].trim()) : -1; return orders.SGOV[i] ? '/img/gov/' + i + '.png' : ''; };
const pic = (id, b) => 'https://www.solvitaengineering.com' + (/^fix-/.test(id || '') || /^شغل إضافي/.test(b || '') ? /^fix-(visit|urg)-/.test(id) ? '/img/fix-visit.png' : '/img/fix-work.png' : gov(id, b) || (id ? '/wa-photo/' + encodeURIComponent(id) + '.jpg?s=1' : '/icon-192.png'));
const item = (i, k) => '<tr><td width="66" valign="top" style="padding:12px 0;border-bottom:1px solid ' + LINE + '"><img src="' + esc(pic(i.id, i.b)) + '" width="60" height="60" alt="" style="display:block;border-radius:12px;border:1px solid ' + LINE + ';background:#ffffff"></td><td valign="middle" style="padding:12px;border-bottom:1px solid ' + LINE + ';font-size:15px;line-height:1.6;color:' + INK + ';' + F + '"><b>' + (k + 1) + '. ' + esc(i.b) + '</b><br><span style="color:' + DIM + ';font-size:13px">' + n2(i.q) + (i.u && i.u !== 'قطعة' ? ' ' + esc(i.u) : '') + ' × ' + n2(i.p) + ' ج.م</span></td><td align="left" valign="middle" style="padding:12px 0;border-bottom:1px solid ' + LINE + ';white-space:nowrap;font-size:16px;font-weight:bold;color:#8a6207;' + F + '">' + n2(i.q * i.p) + ' ج.م</td></tr>';
const itemsT = l => T('<tr><td bgcolor="#fdf1d3" style="padding:10px 16px;border-radius:10px;background:#fdf1d3;color:#6b4a05;font-size:15px;font-weight:bold;' + F + '">' + (l.length === 1 ? 'صنف واحد' : l.length === 2 ? 'صنفين' : l.length + (l.length < 11 ? ' أصناف' : ' صنف')) + '</td></tr>', 'margin:18px 0 0;border-collapse:separate;') + T(l.slice(0, 60).map(item).join('') + (l.length > 60 ? '<tr><td colspan="3" style="' + cell + '">وباقي الأصناف في الفاتورة.</td></tr>' : ''));
// the total: a gold panel
const totalP = v => '<tr><td colspan="2" style="padding:10px 0">' + T('<tr><td bgcolor="#fbe4a6" style="padding:14px 16px;border-radius:0 12px 12px 0;background:#fbe4a6;color:#3a2800;font-size:17px;font-weight:bold;' + F + '">الإجمالي</td><td align="left" bgcolor="#fbe4a6" style="padding:14px 16px;border-radius:12px 0 0 12px;background:#fbe4a6;color:#3a2800;font-size:23px;font-weight:bold;white-space:nowrap;' + F + '">' + v + '</td></tr>', 'border-collapse:separate;') + '</td></tr>';
const GOLD = ['#fdf1d3', '#6b4a05'], GREEN = ['#e6f5ea', '#175c33'], n2 = n => (Number(n) || 0).toLocaleString('en-US');
const wrap = (title, intro, body, pre) => '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light dark"><title>' + title + '</title></head><body style="margin:0;padding:0;background:#ffffff"><div style="display:none;max-height:0;overflow:hidden">' + pre + '</div>' +
  '<table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:20px 14px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;border-collapse:separate">' +
  '<tr><td><img src="https://www.solvitaengineering.com/img/mail-head2.png" width="560" alt="سولفيتا الهندسية" style="display:block;width:100%;max-width:560px;height:auto;border-radius:14px;font-size:22px;font-weight:bold;color:#d9a62e;' + F + '"></td></tr>' +
  '<tr><td style="padding:24px 0;' + F + '"><h1 style="margin:0 0 8px;font-size:22px;line-height:1.5;color:' + INK + ';' + F + '">' + title + '</h1><p style="margin:0 0 18px;font-size:15px;line-height:1.9;color:' + DIM + ';' + F + '">' + intro + '</p>' + body + '</td></tr>' +
  '<tr><td bgcolor="#f1f4f9" style="padding:16px 18px;border-radius:14px;background:#f1f4f9;color:' + DIM + ';font-size:12px;line-height:1.9;' + F + '">سولفيتا الهندسية للمقاولات العامة<br>عمارات العبور، صلاح سالم، مصر الجديدة، القاهرة<br>مدينة 6 أكتوبر، الشيخ زايد، الحي الأول<br><span dir="ltr">01032330331</span> · www.solvitaengineering.com</td></tr></table></td></tr></table></body></html>';

// the mail a customer gets when Ahmed changes «الحالة» or writes an amount in «المدفوع» (sent by the edit trigger in tools/mail-script.gs)
const SAY = { 'اتأكد': ['طلبك اتأكد', 'راجعنا طلبك وأكدناه، وهنبدأ نجهزه.'], 'بيتجهز': ['طلبك بيتجهز', 'بنجهز الأصناف دلوقتي، وهنبلغك أول ما تخرج للتوصيل.'], 'خرج للتوصيل': ['طلبك خرج للتوصيل', 'طلبك في الطريق. خلي تليفونك قريب منك.'], 'اتسلّم': ['طلبك اتسلّم', 'شكرًا لثقتك في سولفيتا الهندسية. لو محتاج أي حاجة إحنا معاك.'], 'اتلغى': ['طلبك اتلغى', 'الطلب ده اتلغى. لو فيه أي استفسار كلمنا.'] };
// how near the order is: a bar that fills up, then the five steps
const NEAR = ['باقي 4 خطوات لحد ما طلبك يوصلك', 'باقي 3 خطوات لحد ما طلبك يوصلك', 'باقي خطوتين لحد ما طلبك يوصلك', 'باقي خطوة واحدة، طلبك قرّب', 'طلبك وصلك'];
const track5 = k => '<p style="margin:0 0 8px;font-size:15px;font-weight:bold;color:' + INK + ';' + F + '">' + NEAR[k] + '</p>' + T('<tr><td bgcolor="#f2c14e" width="' + (k * 20 + 20) + '%" style="height:8px;line-height:8px;font-size:0;background:#f2c14e;border-radius:4px">&nbsp;</td>' + (k < 4 ? '<td bgcolor="#e6eaf2" width="' + (80 - k * 20) + '%" style="height:8px;line-height:8px;font-size:0;background:#e6eaf2;border-radius:4px">&nbsp;</td>' : '') + '</tr>', 'margin:0 0 14px;') + T('<tr>' + ['استلمناه', 'اتأكد', 'بيتجهز', 'في الطريق', 'اتسلّم'].map((x, i) => '<td align="center" width="20%" style="padding:4px 2px;' + F + '"><div style="width:30px;height:30px;line-height:30px;margin:0 auto 6px;border-radius:15px;text-align:center;font-size:14px;font-weight:bold;' + (i <= k ? 'background:#f2c14e;color:#3a2800' : 'background:#e6eaf2;color:#7a859c') + '">' + (i < k ? '✓' : i + 1) + '</div><span style="font-size:12px;color:' + (i <= k ? INK : DIM) + (i === k ? ';font-weight:bold' : '') + '">' + x + '</span></td>').join('') + '</tr>', 'margin:0 0 18px;');
// how to pay, inside the mail: the online button when it is on, and Ahmed's transfer numbers
const payCard = (o, pay, to) => (pay ? btn(o.url, 'ادفع أونلاين دلوقتي', ...GREEN) : '') + (to.length ? '<p style="margin:18px 0 8px;font-size:15px;font-weight:bold;color:' + INK + ';' + F + '">' + (pay ? 'أو حوّل المبلغ على' : 'حوّل المبلغ على') + '</p>' + card(to.map(x => line(x[0], '<span dir="ltr">' + esc(x[1]) + '</span>')).join('')) + '<p style="margin:0;font-size:14px;line-height:1.9;color:' + DIM + ';' + F + '">بعد التحويل ابعت صورته على واتساب <span dir="ltr">01032330331</span> ومعاها رقم الطلب.</p>' : '');
// a quick repair request (#fix, Ahmed 2026-12-29): same book and stages as an order, other words; «بيتجهز» is not used for it
const isFix = o => /[\/,]fix-[a-z]/.test((o && o.link) || '');
const SAYF = { 'اتأكد': ['ميعاد الصيانة اتأكد', 'أكدنا طلبك، والفني هيكون عندك في الميعاد. الدفع بعد الشغل.'], 'بيتجهز': ['ميعاد الصيانة اتأكد', 'أكدنا طلبك، والفني هيكون عندك في الميعاد. الدفع بعد الشغل.'], 'خرج للتوصيل': ['الفني في الطريق ليك', 'الفني خرج، خلي تليفونك قريب منك.'], 'اتسلّم': ['الصيانة خلصت', 'شكرًا لثقتك في سولفيتا الهندسية. لو محتاج أي حاجة إحنا معاك.'], 'اتلغى': ['طلب الصيانة اتلغى', 'الطلب ده اتلغى. لو فيه أي استفسار كلمنا.'] };
const stepsM = o => { if (!isFix(o)) return track5(o.step); const k = [0, 1, 1, 2, 3][o.step]; return T('<tr>' + ['استلمناه', 'الميعاد اتأكد', 'الفني في الطريق', 'خلصت'].map((x, i) => '<td align="center" width="25%" style="padding:4px 2px;' + F + '"><div style="width:30px;height:30px;line-height:30px;margin:0 auto 6px;border-radius:15px;text-align:center;font-size:14px;font-weight:bold;' + (i <= k ? 'background:#f2c14e;color:#3a2800' : 'background:#e6eaf2;color:#7a859c') + '">' + (i < k ? '✓' : i + 1) + '</div><span style="font-size:12px;color:' + (i <= k ? INK : DIM) + '">' + x + '</span></td>').join('') + '</tr>', 'margin:0 0 18px;'); };
const isBack = (o, prev) => prev > o.paid && (o.step === 5 || prev > o.total);
function newsMail(o, what, prev, pay, to) {
  const left = Math.max(0, Math.round((o.total - o.paid) * 100) / 100), full = o.total > 0 && o.paid > 0 && left === 0, live = o.step >= 0 && o.step < 5, egp = n => n2(n) + ' ج.م';
  const money = o.paid || o.back ? line('المدفوع', '<span style="color:#1b6b3a">' + egp(o.paid + (o.back || 0)) + '</span>') + (o.back ? line('تم استرداده', egp(o.back)) : '') + (live && !full && o.total ? line('الباقي', egp(left)) : '') : '';
  const end = btn(o.url, pay && !(what === 'st' && o.step === 1 && orders.needPay(o)) ? 'ادفع أونلاين وتابع طلبك' : 'افتح الفاتورة وتابع طلبك', ...GOLD) + (o.step === 5 ? '' : RATE) + '<p style="margin:18px 0 0;font-size:14px;line-height:1.9;color:' + DIM + ';' + F + '">عندك سؤال؟ كلمنا على واتساب <span dir="ltr">01032330331</span>.</p>';
  const num = line('رقم الطلب', '<span dir="ltr">' + esc(o.no) + '</span>'), hi = o.name ? 'أهلاً ' + esc(o.name) + '، ' : '';
  let title, text, body;
  const credit = Math.max(0, Math.round((o.step === 5 ? o.paid : o.paid - o.total) * 100) / 100), owe = credit ? line('ليك عندنا', '<span style="color:#1b6b3a">' + egp(credit) + '</span>') : '';
  if (what === 'paid' && isBack(o, prev)) { // money given back: he had paid more than the invoice (lines were removed), or the order was cancelled
    const gave = egp(Math.round((prev - o.paid) * 100) / 100); title = 'تم استرداد المبلغ لك: ' + gave;
    text = 'حوّلنالك ' + gave + ' من حساب طلبك.' + (credit ? ' ولسه ليك عندنا ' + egp(credit) + '.' : ' وكده حسابك خالص.') + (o.file ? ' فاتورتك بعد الاسترداد PDF مرفقة مع الرسالة.' : '') + (credit ? '' : ' شكرًا لثقتك.');
    body = T('<tr><td align="center" bgcolor="#e6f5ea" style="padding:16px;border-radius:14px;border:2px solid #2f8f57;background:#e6f5ea;color:#175c33;' + F + '"><span style="font-size:15px;font-weight:bold">✓ تم استرداد المبلغ لك</span><br><span style="font-size:28px;font-weight:bold;line-height:1.6">' + gave + '</span></td></tr>', 'margin:0 0 14px;border-collapse:separate;') + card(num + (o.step === 5 ? '' : line('إجمالي الفاتورة', egp(o.total))) + line('كنت دافع', egp(prev)) + line('تم استرداده لك', '<span style="color:#1b6b3a">' + gave + '</span>') + owe);
    if (o.lines) { const t = invTable(o.lines, o); body += '<p style="margin:20px 0 6px;font-size:16px;font-weight:bold;color:' + INK + ';' + F + '">فاتورتك بعد الاسترداد</p>' + t.rows + T(t.money, 'margin:14px 0 18px;'); }
  } else if (what === 'paid') {
    const more = prev > 0 ? Math.round((o.paid - prev) * 100) / 100 : 0;
    title = more < 0 ? 'عدّلنا المبلغ المسجل لطلبك' : full ? more > 0 && prev < o.total ? 'استلمنا باقي المبلغ' : 'تم دفع المبلغ بالكامل' : 'استلمنا دفعتك';
    text = more < 0 ? 'المبلغ المسجل دلوقتي ' + egp(o.paid) + '.' : (full && more > 0 && prev < o.total ? 'استلمنا منك الباقي ' : 'استلمنا منك ') + egp(more || o.paid) + (full ? '، وكده طلبك مدفوع بالكامل. شكرًا لثقتك.' : '. شكرًا لثقتك.') + (o.moved ? o.step === 2 ? ' وبدأنا نجهز طلبك.' : ' وطلبك اتأكد.' : '');
    const now = more > 0 ? more : o.paid;
    if (more >= 0) body = T('<tr><td align="center" bgcolor="#e6f5ea" style="padding:20px 16px;border-radius:16px;border:2px solid #2f8f57;background:#e6f5ea;color:#175c33;' + F + '"><span style="font-size:15px;font-weight:bold">✓ تم الدفع</span><br><span style="font-size:32px;font-weight:bold;line-height:1.6">' + egp(now) + '</span><br><span style="font-size:14px">إيصال دفع من سولفيتا الهندسية</span></td></tr>', 'margin:0 0 14px;border-collapse:separate;') +
      card(num + line('التاريخ', '<span dir="ltr">' + new Date().toLocaleString('en-GB', { timeZone: 'Africa/Cairo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).replace(',', '') + '</span>') + line('طريقة الدفع', esc(o.by)) + line('إجمالي الطلب', egp(o.total)) + (more > 0 ? line('المدفوع كله', egp(o.paid + (o.back || 0))) : '') + (full ? line('الحالة', '<span style="color:#1b6b3a;font-weight:bold">مدفوع بالكامل</span>') : live ? line('الباقي', egp(left)) : '') + owe) + btn(o.url.replace('/o/', '/r/'), 'افتح الإيصال واحفظه', ...GREEN) + '<div style="height:18px;line-height:18px">&nbsp;</div>' + (live ? stepsM(o) : '');
    else body = (live ? stepsM(o) : '') + card(num + line('الإجمالي', egp(o.total)) + (more > 0 ? line(full ? 'الباقي اللي وصل' : 'الدفعة دي', egp(more)) : '') + money + owe);
  } else if (o.step === 1 && orders.needPay(o)) { title = 'طلبك اتأكد، يرجى الدفع'; text = 'راجعنا طلبك وأكدناه. ادفع عشان نبدأ نجهزه على طول.'; body = track5(1) + card(num + line('المطلوب دفعه', egp(o.total))) + payCard(o, pay, to || []);
  } else { const W = isFix(o) ? SAYF : SAY; title = W[o.st][0]; text = isFix(o) && o.tech && o.step >= 1 && o.step <= 3 ? (o.step === 3 ? 'الفني ' + o.tech + ' خرج، خلي تليفونك قريب منك.' : 'أكدنا طلبك، والفني ' + o.tech + ' هيكون عندك في الميعاد. الدفع بعد الشغل.') : W[o.st][1]; body = (live ? stepsM(o) : '') + card(num + (isFix(o) ? line('الفني', esc(o.tech)) : '') + line('الإجمالي', egp(o.total)) + money + owe); }
  return { to: o.email, subject: (what === 'paid' && !isBack(o, prev) && !(prev > o.paid) ? 'إيصال دفع: ' : '') + title + ' - ' + o.no, html: wrap(title, hi + text, body + end, text), text: text + ' ' + o.url };
}

// a quick repair request has no invoice PDF at first, so the owner is told right here, the moment it is saved
async function fixMail(o) {
  const waTo = 'https://wa.me/' + o.custWa + '?text=' + encodeURIComponent('أهلاً ' + o.name + '، مع حضرتك سولفيتا الهندسية بخصوص طلب الصيانة رقم ' + o.no + '.'), when = (/^الميعاد: ([^\n]+)/.exec(o.note) || [])[1] || '';
  const urg = /fix-urg-/.test(o.link), html = wrap((urg ? 'طوارئ مستعجل جدًا من ' : 'طلب صيانة سريعة من ') + esc(o.name), urg ? 'كلّم العميل حالًا.' : 'أكّد الميعاد مع العميل من صفحة طلبات العملاء.', card(line('الميعاد', esc(when)) + line('العنوان', esc(o.addr)) + line('التليفون', '<a href="tel:' + esc(o.d) + '" style="color:' + INK + '" dir="ltr">' + esc(o.phone) + '</a>') + line('الاسم', esc(o.name)) + line('ملاحظات', esc(o.note.replace(/^الميعاد: [^\n]+\n?/, ''))) + line('رقم الطلب', '<span dir="ltr">' + esc(o.no) + '</span>')) + itemsT(o.items.map(i => ({ id: i.id, b: i.name, q: i.qty, p: i.price }))) + T(totalP(n2(o.total) + ' ج.م'), 'margin-top:14px;') + btn('https://www.solvitaengineering.com/#desk', 'افتح طلبات العملاء', ...GOLD) + (o.custWa ? btn(waTo, 'كلّم العميل على واتساب', ...GREEN) : ''), when);
  const pdf = receipt(['Quick repair request', 'Order: ' + o.no, 'Phone: ' + o.phone, 'Total: ' + n2(o.total) + ' EGP', 'www.solvitaengineering.com']); let ok = 0;
  await Promise.all((await orders.owners()).map(to => send(to, (urg ? 'طوارئ مستعجل: ' : 'صيانة سريعة: ') + o.name + (when ? ' - ' + when : '') + ' - ' + o.no, html, 'Solvita-' + o.no + '.pdf', pdf, true).then(() => { ok++; }, e => console.error('fix mail', e.message))));
  await orders.mark(o.no, (ok ? 'طلب صيانة، وصلك إيميل ' : 'طلب صيانة، الإيميل فشل ') + clock()).catch(() => {});
}
// a one-page receipt in plain PDF (Latin letters only): the Gmail script in the orders sheet sends nothing without a file
function receipt(l) {
  const c = x => String(x).replace(/[^ -~]/g, '').replace(/[\\()]/g, '\\$&'), body = 'BT /F1 20 Tf 50 340 Td (SOLVITA ENGINEERING) Tj /F1 13 Tf 0 -40 Td 24 TL ' + l.map(x => '(' + c(x) + ') Tj T*').join(' ') + ' ET';
  const o = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 420 400]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', '<</Length ' + body.length + '>>stream\n' + body + '\nendstream', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
  let p = '%PDF-1.4\n'; const at = o.map((x, i) => { const n = p.length; p += (i + 1) + ' 0 obj\n' + x + '\nendobj\n'; return n; }), xr = p.length;
  p += 'xref\n0 6\n0000000000 65535 f \n' + at.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer<</Size 6/Root 1 0 R>>\nstartxref\n' + xr + '\n%%EOF'; return Buffer.from(p, 'latin1').toString('base64');
}
// a payment that XPay itself confirmed: tell the customer and the owner once (mail trouble never undoes the payment)
async function paidIn(id) {
  const r = await xpay.settle(id); if (!r.fresh) return r; let say = '';
  try {
    await orders.told(r.no, r.prev + r.amt).catch(() => {}); const o0 = await orders.row(r.no), o = await orders.advance(o0), jobs = [], cust = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(o.email), t = r.live ? '' : 'تجربة: ', f = 'Solvita-Receipt-' + r.no + '.pdf', pdf = receipt(['Payment receipt' + (r.live ? '' : ' (TEST, no real money)'), 'Order: ' + r.no, 'Received: ' + n2(r.amt) + ' EGP (XPay)', 'Paid so far: ' + n2(o.paid) + ' of ' + n2(o.total) + ' EGP', 'www.solvitaengineering.com']);
    if (cust) { const m = newsMail(o, 'paid', r.prev); jobs.push(send(m.to, t + m.subject, m.html, f, pdf)); }
    for (const to of await orders.owners()) jobs.push(send(to, t + 'وصلك دفع أونلاين ' + n2(r.amt) + ' ج.م - ' + r.no, wrap('وصلك دفع أونلاين', esc(o.name) + ' دفع ' + n2(r.amt) + ' ج.م عن طريق XPay' + (r.live ? '.' : ' (تجربة، مش فلوس حقيقية).') + (o.moved ? ' وحالة الطلب بقت «' + o.st + '» لوحدها.' : '') + (o0.step === 0 ? ' راجع إن الأصناف موجودة عندك، ولو فيه صنف مش موجود رجّع المبلغ من لوحة XPay.' : ''), card(line('رقم الطلب', '<span dir="ltr">' + esc(r.no) + '</span>') + line('الإجمالي', n2(o.total) + ' ج.م') + line('المدفوع', n2(o.paid) + ' ج.م')) + btn(o.url, 'افتح الطلب', ...GOLD), 'دفع أونلاين'), f, pdf, true));
    const bad = (await Promise.allSettled(jobs)).filter(x => x.reason).map(x => x.reason.message), at = new Date().toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' });
    say = bad.length ? 'فشل ' + at + ': ' + clip(bad.join(' / '), 200) : 'اتبعت ' + (cust ? 'لك وللعميل ' : 'لك ') + at;
  } catch (e) { say = 'فشل: ' + clip(e.message, 200); }
  await xpay.note(id, say).catch(e => console.error('note', e.message));
  return r;
}

// the owner's copy of a message his customer gets (he asked on 2026-12-25), with the customer's name on top; trouble here never stops the customer's mail
async function copyOwner(o, m) {
  const l = (await orders.owners()).filter(x => x.toLowerCase() !== o.email.toLowerCase()), sub = 'نسخة ليك: ' + m.subject;
  (await Promise.allSettled(l.map(x => send(x, sub, m.html.replace(/(<h1 )/, '<p style="margin:0 0 14px;padding:10px 14px;border-radius:10px;background:#eef3fb;font-size:14px;line-height:1.8;color:' + INK + ';' + F + '">دي نسخة من الرسالة اللي بتتبعت للعميل ' + esc(o.name) + ' على <span dir="ltr">' + esc(o.email) + '</span></p>$1'), m.file || 'Solvita-' + o.no + '.pdf', m.pdf || receipt(['Order: ' + o.no, 'Total: ' + n2(o.total) + ' EGP', 'Paid: ' + n2(o.paid) + ' EGP', 'Copy of the message sent to the customer', 'www.solvitaengineering.com']), true)))).forEach(x => { if (x.reason) console.error('copy', x.reason.message); });
}
// ---- shipping with Bosta: what one shipment's news does to its order. «مع المندوب للعميل» → «خرج للتوصيل», all shipments delivered → «اتسلّم» (never backwards, never on an unpaid order);
// the customer is mailed by the same call as the owner's buttons. Trouble, and cash Bosta collected, are mailed to the owner
async function shipIn(tn) {
  const r = await bosta.refresh(tn); if (!r || r.code === r.was) return r;
  const o = await orders.row(r.no); if (!o) return r; let to = '';
  if (!r.back && o.step >= 0 && o.step < 4) {
    if (r.code === 45) { const l = (await bosta.of(r.no, 0)).filter(x => ![48, 49, 104].includes(x.code)); if (l.length && l.every(x => x.code === 45)) to = 'اتسلّم'; }
    if (!to && o.step < 3 && (r.code === 41 || r.code === 45)) to = 'خرج للتوصيل';
  }
  if (to) await bossDo({ kind: 'stage', no: r.no, st: to }).catch(e => console.error('ship stage', e.message));
  if (bosta.BAD.includes(r.code) || (r.code === 45 && r.cod > 0)) {
    const good = r.code === 45, head = good ? 'بوسطة سلّمت الشحنة وحصّلت ' + n2(r.cod) + ' ج.م' : 'شحنة محتاجة منك متابعة';
    for (const to2 of await orders.owners()) await send(to2, head + ' - ' + r.no, wrap(head, 'طلب ' + esc(o.name) + ': ' + esc(r.st) + '.' + (good ? ' لما بوسطة تحوّلك المبلغ، سجّله في «المدفوع».' : ' افتح لوحة بوسطة واعرف السبب.'), card(line('رقم الطلب', '<span dir="ltr">' + esc(r.no) + '</span>') + line('رقم التتبع', '<span dir="ltr">' + esc(tn) + '</span>')) + btn(good ? SITE_DESK : 'https://business.bosta.co/orders', good ? 'افتح طلبات العملاء' : 'افتح لوحة بوسطة', ...GOLD), 'بوسطة'), 'Solvita-' + r.no + '.pdf', receipt(['Order: ' + r.no, 'Bosta tracking number: ' + tn, 'www.solvitaengineering.com']), true).catch(e => console.error('ship mail', e.message));
  }
  return r;
}
const SITE_DESK = 'https://www.solvitaengineering.com/#desk', arn = v => String(v || '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/(^| )ال/g, '$1').trim();
// the area of the address, when its name is written in it: the longest name wins; nothing found = he picks it
function guessArea(l, addr) {
  const seg = String(addr || '').split('،').map(x => x.trim()), ex = l.find(x => seg.includes(x.z && x.z !== x.n ? x.z + ' - ' + x.n : x.n)); if (ex) return { dist: ex.id, find: '' }; // picked by the customer in the cart
  const a = ' ' + arn(addr) + ' ', hit = k => { let b = null, len = 2; for (const x of l) { const n = arn(x[k]); if (n.length > len && a.includes(' ' + n + ' ')) { b = x; len = n.length; } } return b; };
  const n = hit('n'), z = n ? null : hit('z'); return { dist: n ? n.id : '', find: z ? z.z : '' }; // only the bigger zone is written: the list opens on it and he picks
}
async function bostaDo(b, no) {
  if (b.do === 'news') { for (const tn of await bosta.stale()) await shipIn(tn).catch(e => console.error('ship news', e.message)); return { ok: true }; }
  if (b.do === 'areas') return { areas: await bosta.districts(Number(b.gov)) };
  if (b.do === 'awb') { if (!(await bosta.of(no)).some(x => x.tn === String(b.tn))) return { code: 404, err: 'none' }; try { return { pdf: await bosta.awb(String(b.tn), !!b.a6) }; } catch (e) { console.error('awb', e.message, e.say || ''); return { code: 502, err: 'awb' }; } }
  const o = await orders.full(no); if (!o) return { code: 404, err: 'none' };
  if (b.do === 'list') { const l = await bosta.of(no, 0); if (b.ask) for (const x of l) if (!x.end) await shipIn(x.tn).catch(e => console.error('ship ask', e.message)); return { ships: b.ask ? await bosta.of(no, 0) : l }; }
  if (o.step === 5) return { code: 400, err: 'off' }; if (orders.needPay(o)) return { need: true, total: o.total };
  if (b.do === 'form') {
    const [d, ships, k, places] = await Promise.all([linesOf(o), bosta.of(no, 0), bosta.key(), bosta.places().catch(e => { console.error('places', e.message); return []; })]); if (!k) return { nokey: true, ships };
    const goods = (d ? d.items : []).filter(i => !/^الشحن - /.test(i.b) && !/^ship-/.test(i.id || '')), sum = goods.reduce((t, i) => t + i.q * i.p, 0), m = /[\/,]ship-(\d{1,2})-/.exec(o.link), at = orders.SGOV.findIndex(g => arn(o.addr).startsWith(arn(g))), gov = m && orders.SGOV[+m[1]] ? +m[1] : at;
    let areas = []; if (gov >= 0) areas = await bosta.districts(gov).catch(e => { console.error('areas', e.message); return []; });
    const by = {}; goods.forEach(i => { if (i.id) by[i.id] = 1; });
    return { name: o.name, phone: o.phone, addr: o.addr, gov, areas, ...guessArea(areas, o.addr), cod: Math.max(0, Math.round(o.total - o.paid)), val: Math.max(1, Math.round(sum - (o.disc || 0))), n: Math.min(999, Math.max(1, Math.round(goods.reduce((t, i) => t + i.q, 0)))), desc: clip(goods.map(i => i.b).join('، '), 150), items: goods.map(i => ({ b: i.b, q: i.q, u: i.u || '' })), ships, seq: ships.length + 1, places, place: (places.find(x => x.def) || places[0] || {}).id || '' };
  }
  if (b.do === 'send') {
    let r; try { r = await bosta.send(o, b.f || {}); } catch (e) { console.error('bosta send', e.message, e.code || '', e.say || ''); return e.message === 'nokey' ? { nokey: true } : { refused: e.status === 401 || e.status === 403 ? 'المفتاح مش مقبول عند بوسطة.' : e.say || '', maybe: !e.status || e.status >= 500 }; }
    if (r.err) return { bad: r.err }; await orders.mark(no, 'اتسجلت في بوسطة ' + r.tn + ' ' + clock()).catch(() => {}); return { tn: r.tn, saved: r.saved, ships: await bosta.of(no, 0) };
  }
  return { code: 400, err: 'bad' };
}
// ---- the owner's invoice editor and the order page when he opens it. Who asks is checked with his Google sign-in (verified email), same two addresses as ADMINS in index.html
const BOSS = ['ahmedsaid2022selimhassouna@gmail.com', 'solvitaengineering@gmail.com'], MAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/;
const clock = () => new Date().toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' });
// the WhatsApp message for the stage an order is in: same words as column U of the orders sheet
function waSay(o, prev) {
  const left = Math.max(0, Math.round((o.total - o.paid) * 100) / 100), n = x => String(Math.round(x * 100) / 100), S = { 'اتأكد': orders.needPay(o) ? ' اتأكد. يرجى الدفع عشان نبدأ نجهزه.\nالمطلوب: ' + n(o.total) + ' ج.م، وطرق الدفع في اللينك.' : ' اتأكد، وهنبدأ نجهزه.', 'بيتجهز': ' بيتجهز دلوقتي.', 'خرج للتوصيل': ' خرج للتوصيل، خلي تليفونك قريب منك.', 'اتسلّم': ' اتسلّم. شكرًا لثقتك.', 'اتلغى': ' اتلغى. لو فيه استفسار رد علينا هنا.' }; if (isFix(o)) Object.assign(S, { 'اتأكد': ' اتأكد، والفني هيكون عندك في الميعاد. الدفع بعد الشغل.', 'بيتجهز': ' اتأكد، والفني هيكون عندك في الميعاد. الدفع بعد الشغل.', 'خرج للتوصيل': ': الفني في الطريق ليك، خلي تليفونك قريب منك.', 'اتسلّم': ': الصيانة خلصت. شكرًا لثقتك.' }); if (isFix(o) && o.tech) Object.keys(S).forEach(k => { S[k] = S[k].replace(/(و)?الفني (?=هيكون|في الطريق)/, '$1الفني ' + o.tech + ' '); });
  const credit = Math.max(0, o.step === 5 ? o.paid : o.paid - o.total), back = prev != null && isBack(o, prev), got = prev > 0 && o.paid > prev;
  return 'أهلاً ' + o.name + '، مع حضرتك سولفيتا الهندسية.\nطلبك رقم \u200E' + o.no + (back ? '\nتم استرداد المبلغ لك: ' + n(prev - o.paid) + ' ج.م.' : (prev == null ? S[o.st] || ' اتسجل عندنا.' : '') + (o.paid > 0 || (o.back && prev == null) ? '\nاستلمنا منك ' + (got ? (left > 0 || prev >= o.total ? '' : 'الباقي ') + n(o.paid - prev) : n(o.paid + (o.back || 0))) + ' ج.م' + (o.back && !got ? '، ورجّعنالك ' + n(o.back) + ' ج.م' : '') + (o.st === 'اتلغى' ? '.' : left > 0 ? '، والباقي ' + n(left) + ' ج.م.' : '، وكده الطلب مدفوع بالكامل.') : '')) + (credit ? '\nليك عندنا ' + n(credit) + ' ج.م.' : back ? '\nوكده حسابك خالص.' : '') + (got || (prev === 0 && o.paid > 0) ? '\n\n*إيصال الدفع:*\n' + o.url.replace('/o/', '/r/') : '') + '\n\n*افتح الفاتورة وتابع طلبك:*\n' + o.url + (o.step === 5 ? '' : '\n\n*قيّم الشركة:*\nhttps://www.solvitaengineering.com/rate') + '\n\nسولفيتا الهندسية';
}
// the lines of an invoice and its money, as mail tables
function invTable(d, o) {
  const m = orders.invSum(d), egp = n => n2(n) + ' ج.م', left = Math.round((m.total - o.paid) * 100) / 100;
  const rows = itemsT(d.items);
  const money = (m.disc || m.vat ? sum('المجموع', egp(m.s)) : '') + (m.disc ? sum('خصم' + (d.dp ? ' ' + Math.min(100, Number(d.disc) || 0) + '%' : ''), '- ' + egp(m.disc), 'color:#1b6b3a;font-weight:bold;') : '') + (m.vat ? sum('ضريبة القيمة المضافة 14%', egp(m.vat)) : '') + totalP(egp(m.total)) +
    (o.paid || o.back ? sum('المدفوع', egp(o.paid + (o.back || 0)), 'color:#1b6b3a;font-weight:bold;') + (o.back ? sum('تم استرداد المبلغ لك' + (o.backAt ? ' بتاريخ ' + esc(o.backAt) : ''), '- ' + egp(o.back), 'color:#1b6b3a;font-weight:bold;') : '') + (o.step === 5 ? '' : sum(left < 0 ? 'ليك عندنا' : 'الباقي', egp(Math.abs(left)), 'font-weight:bold;color:' + INK + ';')) : '');
  return { rows, money };
}
// the invoice mail: the PDF, the lines, the money, where the order stands and «تابع طلبك»
function invMail(o, pay, to, edit) {
  const d = o.data, m = orders.invSum(d), egp = n => n2(n) + ' ج.م', left = Math.round((m.total - o.paid) * 100) / 100, due = orders.needPay(o) || (o.paid > 0 && left >= 1 && o.step < 5);
  const { rows, money } = invTable(d, o);
  const bal = o.paid > 0 && left >= 1 ? ' الباقي عليك ' + egp(left) + '.' : o.paid > 0 && left < 0 ? ' ليك عندنا ' + egp(-left) + ' وهنرجعهالك.' : '';
  const say = edit ? 'عدّلنا فاتورتك، والإجمالي بقى ' + egp(m.total) + '.' + bal + ' الفاتورة الجديدة PDF مرفقة مع الرسالة.' : 'دي فاتورتك من سولفيتا الهندسية، وملف الـ PDF مرفق مع الرسالة. من زرار «تابع طلبك» هتشوف طلبك وصل لفين في أي وقت.';
  return { to: o.email, subject: (edit ? 'فاتورتك اتعدلت - ' : 'فاتورتك من سولفيتا الهندسية - ') + o.no, html: wrap(edit ? 'فاتورتك اتعدلت' : 'فاتورتك جاهزة', (o.name ? 'أهلاً ' + esc(o.name) + '، ' : '') + say, (o.step >= 0 && o.step < 5 ? stepsM(o) : '') + btn(o.url, 'افتح الفاتورة وتابع طلبك', ...GOLD) + RATE + '<div style="height:18px;line-height:18px">&nbsp;</div>' + card(line('رقم الفاتورة', '<span dir="ltr">' + esc(o.no) + '</span>') + line('التاريخ', esc(d.date)) + line('العنوان', esc(o.addr)) + line('الدفع', esc(o.by))) + rows + T(money, 'margin:14px 0 18px;') + (due ? payCard(o, pay, to) : '') + '<p style="margin:18px 0 0;font-size:14px;line-height:1.9;color:' + DIM + ';' + F + '">عندك سؤال؟ كلمنا على واتساب <span dir="ltr">01032330331</span>.</p>', 'الإجمالي ' + egp(m.total) + '. الفاتورة مرفقة، وتقدر تتابع طلبك.') };
}
// refunds Ahmed typed in the orders sheet: the customer gets the mail with his invoice after the refund, and column R says what happened
let RF_T = 0;
// quick = called by ordinary visits to the site (the sheet's formula works only after «Allow access»): at most one look a minute, because Google counts the reads
async function refundsIn(quick, twice) {
  if (quick) { if (Date.now() - RF_T < 60000) return; RF_T = Date.now(); if (!await orders.fresh()) return; }
  for (const r of await orders.refunds(!twice)) try {
    const o = await orders.full(r.no); let say = ': مفيش إيميل، استخدم «بلّغه واتساب» '; o.lines = await linesOf(o);
    if (MAIL.test(o.email)) { const m = newsMail(o, 'paid', r.prev, '', []); say = ': الرسالة اتبعتت '; await send(m.to, m.subject, m.html, 'Solvita-Refund-' + r.no + '.pdf', receipt(['Refund receipt', 'Order: ' + r.no, 'Refunded: ' + n2(r.prev - o.paid) + ' EGP', 'Date: ' + o.backAt, 'Invoice total: ' + n2(o.total) + ' EGP', 'www.solvitaengineering.com'])).catch(e => { say = ': الإيميل فشل '; console.error('refund mail', e.message); }); if (!/فشل/.test(say)) await copyOwner(o, m); }
    await orders.mark(r.no, 'تم رد ' + n2(r.prev - o.paid) + say + clock());
  } catch (e) { console.error('refund', r.no, e.message); }
}
// what the order's invoice holds: the owner's own invoice, or the lines of a shop order
async function linesOf(o) { try { if (o.data) return o.data; const [l, g] = await Promise.all([orders.lines(o.no), orders.goods().catch(() => new Map())]), by = {}; g.forEach((v, id) => { if (!by[v.name.slice(0, 160)] || v.ok) by[v.name.slice(0, 160)] = id; }); return l.length ? { items: l.map(x => ({ id: by[x.name.slice(0, 160)] || '', b: x.name, u: '', q: x.qty, p: x.price })), disc: o.disc, dp: false, vat: false } : null; } catch (e) { return null; } }
// GitHub runs its timers only every few hours, so visits to the shop move the price round on as well: one step, at most every 5 minutes
let MK_T = 0;
async function marketTick() { if (Date.now() - MK_T < 1800000) return; MK_T = Date.now(); try { await require('./_market.js').step(); } catch (e) { console.error('market', e.message); } }
async function bossDo(b) {
  if (b.kind === 'prices') return { n: await require('./_market.js').apply() }; // the prices he ticked in «الأسعار والمكسب», now
  if (b.kind === 'boq') return require('./_boq.js').run(b); // estimates: his costs and profits, private sheet only
  if (b.kind === 'days') return require('./_days.js').run(b); // #days: workers, attendance, advances and pay, in his own private book
  if (b.kind === 'prod') return require('./_prods.js').run(b); // #products: he adds and edits products from his phone
  if (b.kind === 'desk') { const [list, m] = await Promise.all([orders.all(), bosta.byOrder()]); list.forEach(o => { if (m[o.no]) o.ships = m[o.no]; }); return { list }; }
  if (b.kind === 'bosta' && (b.do === 'news' || b.do === 'areas')) return bostaDo(b, '');
  const no = String(b.no || ''); if (!orders.NO.test(no)) return { code: 400, err: 'bad' };
  if (b.kind === 'inv') {
    const x = b.inv || {}, num = v => { const n = Number(v); return isFinite(n) && n >= 0 ? n : 0; }, items = (Array.isArray(x.items) ? x.items : []).slice(0, 200).map(i => ({ id: clip(i.id, 80), b: clip(i.b, 200).trim(), u: clip(i.u, 30), q: num(i.q), p: num(i.p), sec: clip(i.sec, 60) })).filter(i => i.b && i.q > 0);
    const name = clip(b.name, 80).trim(), phone = clip(b.phone, 30).trim(), email = clip(b.email, 120).trim(); if (!name || !phone || !items.length || (email && !MAIL.test(email))) return { code: 400, err: 'bad' };
    const wa = orders.phone(phone).replace(/\D/g, ''), data = { items, disc: num(x.disc), dp: !!x.dp, vat: !!x.vat, sc: ['s', 'i', 'si'].includes(x.sc) ? x.sc : '', date: clip(x.date, 20), notes: clip(x.notes, 1500) };
    const r = await orders.saveInv({ no, key: String(b.key || ''), name, phone, addr: clip(b.addr, 320), email, pay: clip(b.pay, 120), paid: num(b.paid), paid0: num(b.paid0), data, wa: /^01\d{9}$/.test(wa) ? 'https://wa.me/2' + wa + '?text=' + encodeURIComponent('أهلاً ' + name + '، مع حضرتك سولفيتا الهندسية بخصوص طلبك رقم ' + no + '.') : '' });
    return r.clash ? { code: 409, err: 'clash' } : r;
  }
  if (b.kind === 'invget') { const o = await orders.full(no); return o ? { name: o.name, phone: o.phone, addr: o.addr, email: o.email, pay: o.by, paid: o.paid, back: o.back, backAt: o.backAt, st: o.st, key: o.key, data: o.data } : { code: 404, err: 'none' }; }
  if (b.kind === 'invmail') {
    if (typeof b.pdf !== 'string' || b.pdf.length < 1000 || b.pdf.length > 4000000 || b.pdf.slice(0, 5) !== 'JVBER') return { code: 400, err: 'pdf' };
    const o = await orders.full(no); if (!o || !o.data) return { code: 404, err: 'none' }; if (!MAIL.test(o.email)) return { code: 400, err: 'email' };
    const m = Object.assign(invMail(o, (await xpay.can(no, o)).pay, await orders.payTo(), !!b.edit), { file: 'Solvita-' + no + '.pdf', pdf: b.pdf }); let ok = true, why = '';
    await send(m.to, m.subject, m.html, m.file, m.pdf).catch(e => { ok = false; why = clip(e.message, 80); console.error('invmail', e.message); });
    if (ok) await copyOwner(o, m); await orders.mark(no, (ok ? 'الفاتورة اتبعتت للعميل ' : 'الإيميل فشل ') + clock()).catch(() => {}); return ok ? { sent: true } : { code: 502, err: why || 'mail' };
  }
  if (b.kind === 'bosta') return bostaDo(b, no);
  if (b.kind === 'desklines') { const o = await orders.full(no), d = o && await linesOf(o); return { items: d ? d.items.map(i => ({ id: i.id, b: i.b, q: i.q, p: i.p })) : [] }; }
  // stage: the owner moves the order or writes what he received, from the order page. The customer is mailed, and the WhatsApp text comes back ready
  let o = await orders.row(no), what = 'st', prev = 0; if (!o) return { code: 404, err: 'none' };
  if (b.tech != null) { const te = clip(b.tech, 40).replace(/\s+/g, ' ').trim(); if (te !== o.tech) { if (!await orders.setTech(no, te)) return { code: 404, err: 'none' }; o = Object.assign({}, o, { tech: te }); }
    if (b.st == null && b.paid == null) { const c = await orders.full(no), p = orders.phone(c.phone).replace(/\D/g, ''); return { ok: true, step: o.step, st: o.st, paid: o.paid, total: o.total, tech: te, mail: 'none', phone: /^01\d{9}$/.test(p) ? '2' + p : '', wa: waSay(o, null) }; } }
  if (b.st != null) {
    const to = String(b.st); if (!Object.prototype.hasOwnProperty.call(SAY, to)) return { code: 400, err: 'bad' }; const k = orders.STATES.indexOf(to);
    if (k >= 2 && k <= 4 && orders.needPay(o)) return askPay(o);
    if (o.st !== to) { if (!await orders.setState(no, o.st, to)) return { code: 409, err: 'changed' }; o = Object.assign({}, o, { st: to, step: k }); } else what = '';
  } else {
    const amt = Math.round(Number(b.paid) * 100) / 100; if (!(amt >= 0) || amt > 1e8) return { code: 400, err: 'bad' };
    if (b.was != null && Math.abs(Number(b.was) - o.paid) >= .01) return { code: 409, err: 'changed' }; // the page showed another amount: nothing is announced
    if (amt === o.paid) what = ''; else { prev = await orders.setPaid(no, amt); if (prev == null) return { code: 404, err: 'none' }; await orders.told(no, amt).catch(() => {}); o = Object.assign({}, o, { paid: amt }); if (isBack(o, prev)) Object.assign(o, await orders.gave(no, prev - amt).catch(e => { console.error('gave', e.message); return {}; })); what = amt > 0 || isBack(o, prev) ? 'paid' : ''; if (amt > 0) o = await orders.advance(o); }
  }
  let mail = what ? 'none' : 'same'; const c = await orders.full(no);
  if (what && MAIL.test(o.email)) {
    // a refund goes out with the invoice itself, made by the owner's page with «تم استرداد المبلغ» on it
    const inv = what === 'paid' && isBack(o, prev) && typeof b.pdf === 'string' && b.pdf.length > 1000 && b.pdf.length < 4000000 && b.pdf.slice(0, 5) === 'JVBER'; o.file = inv; if (what === 'paid' && isBack(o, prev)) o.lines = await linesOf(c);
    const m = newsMail(o, what, prev, (await xpay.can(no, o)).pay, await orders.payTo()), pdf = inv ? b.pdf : receipt(['Order: ' + no, 'Total: ' + n2(o.total) + ' EGP', 'Paid: ' + n2(o.paid) + ' EGP', 'www.solvitaengineering.com']); if (inv) Object.assign(m, { file: 'Solvita-' + no + '.pdf', pdf }); mail = 'sent';
    await send(m.to, m.subject, m.html, 'Solvita-' + no + '.pdf', pdf).catch(e => { mail = 'fail'; console.error('stage', e.message); }); if (mail === 'sent') await copyOwner(o, m);
  }
  if (what) await orders.mark(no, (what === 'paid' ? isBack(o, prev) ? 'تم رد ' + n2(prev - o.paid) : 'دفع ' + n2(o.paid) : o.st) + (mail === 'sent' ? ': الرسالة اتبعتت ' : mail === 'fail' ? ': الإيميل فشل ' : ': مفيش إيميل ') + clock()).catch(() => {});
  const p = orders.phone(c.phone).replace(/\D/g, ''); return { ok: true, step: o.step, st: o.st, paid: o.paid, total: o.total, tech: o.tech, mail, phone: /^01\d{9}$/.test(p) ? '2' + p : '', wa: waSay(o, what === 'paid' ? prev : null) };
}

// the owner pressed «بيتجهز» or later on an unpaid order: it stays «اتأكد» and the customer is asked to pay first (Ahmed, 2026-12-28)
const ASKED = {};
async function askPay(o) {
  if (!(o.step >= 0 && o.step <= 4)) return { need: true, total: o.total };
  if (o.step !== 1) { if (!await orders.setState(o.no, o.st, 'اتأكد')) return { code: 409, err: 'changed' }; o = Object.assign({}, o, { st: 'اتأكد', step: 1 }); }
  let mail = 'none';
  if (Date.now() - (ASKED[o.no] || 0) < 6e5) mail = 'again'; // pressed twice: one mail is enough
  else if (MAIL.test(o.email)) {
    const m = newsMail(o, 'st', 0, (await xpay.can(o.no, o)).pay, await orders.payTo()); mail = 'sent';
    await send(m.to, m.subject, m.html, 'Solvita-' + o.no + '.pdf', receipt(['Order confirmed: ' + o.no, 'Amount to pay: ' + n2(o.total) + ' EGP', 'www.solvitaengineering.com'])).catch(e => { mail = 'fail'; console.error('askPay', e.message); });
    if (mail === 'sent') { ASKED[o.no] = Date.now(); await copyOwner(o, m); }
  }
  if (mail !== 'again') await orders.mark(o.no, 'لسه مادفعش' + (mail === 'sent' ? '، طلبنا منه الدفع ' : mail === 'fail' ? '، والإيميل فشل ' : '. مفيش إيميل، بلّغه واتساب ') + clock()).catch(() => {});
  const c = await orders.full(o.no).catch(() => null), p = orders.phone((c || {}).phone || '').replace(/\D/g, '');
  return { need: true, total: o.total, paid: o.paid, step: 1, st: 'اتأكد', mail, phone: /^01\d{9}$/.test(p) ? '2' + p : '', wa: waSay(o, null) };
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  const fail = (code, err) => { res.statusCode = code; res.end(JSON.stringify({ error: err })); };
  const ip0 = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  if (req.method === 'POST' && (req.query || {}).hook === 'xpay') { // XPay's notice: only the session number is read from it, the payment itself is checked with XPay
    if (tooMany('hook' + ip0, 600)) return fail(429, 'busy');
    try { const e = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}, id = String(((e.data || {}).object || {}).id || ''); if (xpay.SID.test(id)) await paidIn(id); return res.end('{"ok":true}'); } catch (e) { console.error('hook', e.message); return fail(502, 'hook'); }
  }
  if (req.method === 'POST' && (req.query || {}).hook === 'bosta') { // Bosta's notice: only the tracking number is read from it, then Bosta itself is asked
    if (tooMany('bosta' + ip0, 600)) return fail(429, 'busy');
    try { const e = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}, tn = String(e.trackingNumber || ''); if (bosta.TN.test(tn)) await shipIn(tn); return res.end('{"ok":true}'); } catch (e) { console.error('bosta hook', e.message); return fail(502, 'hook'); }
  }
  if (req.method === 'GET' && (req.query || {}).areas) { // the areas of a governorate as Bosta names them, for the address in the cart; kept a day at Vercel
    if (tooMany(ip0 + '#a', 60)) return fail(429, 'busy'); const i = /^\d{1,2}$/.test(String(req.query.areas)) ? +req.query.areas - 1 : -1; if (i < 0 || i > 26) return fail(400, 'bad');
    try { const l = await bosta.districts(i); res.setHeader('Cache-Control', l.length ? 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800, stale-if-error=604800' : 'no-store'); return res.end(JSON.stringify({ l: l.map(x => [x.z, x.n]) })); } catch (e) { console.error('areas', e.message); return fail(502, 'areas'); }
  }
  if (req.method === 'GET' && (req.query || {}).bosta) { res.setHeader('Cache-Control', 'no-store'); if (tooMany(ip0 + '#x', 10)) return fail(429, 'busy'); try { return res.end(JSON.stringify(await bosta.check())); } catch (e) { console.error('bosta', e.message); return fail(502, 'bosta'); } }
  if (req.method === 'GET' && (req.query || {}).market) { // called by the workflow `market`; answers counts only, never prices or costs
    res.setHeader('Cache-Control', 'no-store'); if (tooMany('market', 60)) return fail(429, 'busy');
    try { return res.end(JSON.stringify(await require('./_market.js').step())); } catch (e) { console.error('market', e.message); return fail(502, 'market'); }
  }
  if (req.method === 'GET' && (req.query || {}).refunds) { // called by the formula in Y1 of the orders sheet; the answer becomes that hidden cell
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('Content-Type', 'text/csv; charset=utf-8'); if (tooMany('refunds', 120)) return fail(429, 'busy'); if (Date.now() - RFQ_T < 20000) return res.end("آخر فحص " + clock()); RFQ_T = Date.now();
    try { await refundsIn(false, true); return res.end('آخر فحص ' + clock()); } catch (e) { console.error('refunds', e.message); return fail(502, 'refunds'); }
  }
  if (req.method === 'GET' && (req.query || {}).xpay) { res.setHeader('Cache-Control', 'no-store'); if (tooMany(ip0 + '#x', 10)) return fail(429, 'busy'); try { return res.end(JSON.stringify(await xpay.check())); } catch (e) { console.error('xpay', e.message); return fail(502, 'xpay'); } }
  if (req.method === 'GET' && (req.query || {}).hman) { // /h/<key>.webmanifest: a man's attendance page as an icon on his phone, opening on his own link (Ahmed, 2027-01-02)
    const k = String(req.query.hman); if (!/^[a-z2-9]{24}$/.test(k)) { res.statusCode = 404; return res.end('{}'); } const ic = n => ({ src: '/img/hodoor-icon-' + n + '.png', sizes: n + 'x' + n, type: 'image/png', purpose: 'any' });
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8'); res.setHeader('X-Robots-Tag', 'noindex'); res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=2592000');
    return res.end(JSON.stringify({ id: '/h/' + k, name: 'حضور سولفيتا', short_name: 'الحضور', lang: 'ar', dir: 'rtl', start_url: '/h/' + k, scope: '/h/', display: 'standalone', orientation: 'portrait', background_color: '#0b1b33', theme_color: '#0b1b33', icons: [ic(192), ic(512)] }));
  }
  const book0 = !!(req.body && (req.body.kind === 'order' || /"kind":"order"/.test(typeof req.body === 'string' ? req.body : ''))), on = !book0 && (!!(process.env.BREVO_API_KEY || process.env.RESEND_API_KEY) || !!(await orders.mailer()));
  if (req.method === 'GET' && (req.query || {}).track) {
    res.setHeader('Cache-Control', 'no-store');
    try { const no = String(req.query.track); if (tooMany(String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() + '#t', 200)) return fail(429, 'busy'); if (!await orders.knows(no, String(req.query.k || ''))) return res.end('{}'); if (req.query.f) orders.forget(); /* just back from paying: read the sheet again */ if (await orders.fresh()) await refundsIn().catch(e => console.error('refunds', e.message)); const r0 = await orders.row(no, req.query.f ? 0 : 12000), ro = orders.shown(r0); return res.end(JSON.stringify(Object.assign({ step: orders.held(r0) ? 1 : await orders.track(no), disc: await orders.disc(no), ...(r0 && r0.tech ? { tech: r0.tech } : {}), mail: await orders.mailed(no), seen: await orders.seen(no), ...await xpay.can(no, ro), ...(ro && ro.step === 1 && orders.needPay(ro) ? { need: ro.total } : {}), ...(ro && ro.step >= 1 && ro.step <= 4 ? { ship: await bosta.track(no) } : {}) }, await orders.paid(no, String(req.query.k || ''))))); } catch (e) { console.error('track', e.message); return fail(502, 'track'); }
  }
  if (req.method === 'GET' && (req.query || {}).inv) { // the lines of an invoice the owner made, for a page that knows its key
    res.setHeader('Cache-Control', 'no-store'); if (tooMany(ip0 + '#i', 60)) return fail(429, 'busy');
    try { const no = String(req.query.inv); if (!req.query.k || !await orders.knows(no, String(req.query.k))) return res.end('{}'); return res.end(JSON.stringify(await orders.invoiceOf(no) || {})); } catch (e) { console.error('inv', e.message); return fail(502, 'inv'); }
  }
  if (req.method === 'GET' && (req.query || {}).slippdf) { // /k/<key>.pdf: the same account as a real PDF file; not there any more = the page that draws it
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Robots-Tag', 'noindex'); if (tooMany(ip0 + '#k', 40)) return fail(429, 'busy');
    const k = String(req.query.slippdf).replace(/[^a-z2-9]/g, ''); let f = null; try { f = await require('./_days.js').openPdf(k); } catch (e) { console.error('slippdf', e.message); }
    if (!f) { res.statusCode = 302; res.setHeader('Location', '/kashf.html#' + k); return res.end(); }
    res.setHeader('Content-Type', 'application/pdf'); res.setHeader('Content-Disposition', 'inline; filename="Solvita.pdf"'); res.setHeader('Content-Length', f.length); return res.end(f);
  }
  if (req.method === 'GET' && (req.query || {}).slip) { // a worker's own account (kashf.html), only with its secret key
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Robots-Tag', 'noindex'); if (tooMany(ip0 + '#k', 40)) return fail(429, 'busy');
    try { const d = await require('./_days.js').open(String(req.query.slip)); return d ? res.end(JSON.stringify(d)) : fail(404, 'none'); } catch (e) { console.error('slip', e.message); return fail(502, 'book'); }
  }
  if (req.method === 'GET' && (req.query || {}).mail) {
    if (tooMany(ip0 + '#x', 10)) return fail(429, 'busy'); // does the mail work: the Gmail script answers, the Resend key is accepted, the domain is verified; sends nothing
    const gm = await orders.mailer(), out = { gmail: false, key: false, domain: 'none', env: String(process.env.OWNER_EMAIL || '').replace(/^(.{3}).*?(.{3}@.*)$/, '$1…$2'), owners: (await orders.owners()).length };
    if (gm && gm.url) try { out.gmail = /solvita-mail/.test(await (await fetch(gm.url)).text()); } catch (e) {}
    if (gm && gm.rs) try {
      const r = await fetch('https://api.resend.com/domains', { headers: { Authorization: 'Bearer ' + gm.rs } }), j = await r.json();
      if (r.ok) { out.key = true; out.domain = ((j.data || []).filter(x => /(^|\.)solvitaengineering\.com$/.test(x.name))[0] || {}).status || 'none'; } else { out.key = j.name === 'restricted_api_key'; out.domain = 'unknown'; }
    } catch (e) {}
    res.setHeader('Cache-Control', 'no-store'); return res.end(JSON.stringify(out));
  }
  if (req.method === 'GET' && ((req.query || {}).r || (req.query || {}).o) && tooMany(ip0 + '#l', 120)) { res.setHeader('Retry-After', '60'); return fail(429, 'busy'); }
  if (req.method === 'GET' && (req.query || {}).r) { // /r/<key>: the payment receipt. A WhatsApp card of its own, then the receipt page
    let o = null, bad = false; try { o = await orders.open(String(req.query.r)); } catch (e) { bad = true; console.error('receipt', e.message); } if (o && !(o.paid > 0)) o = null;
    const title = o ? 'تم الدفع - إيصال من سولفيتا الهندسية' : 'سولفيتا الهندسية', desc = o ? 'استلمنا ' + n2(o.paid) + ' ج.م لطلب رقم ' + o.no + '. دوس هنا تفتح الإيصال وتحفظه.' : bad ? 'ماقدرناش نفتح الإيصال دلوقتي. جرّب تاني بعد دقيقة.' : 'مفيش إيصال على اللينك ده.', to = o ? '/#receipt/' + o.no + '/' + o.key : '/#track';
    res.statusCode = o ? 200 : bad ? 502 : 404; res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Robots-Tag', 'noindex');
    return res.end('<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(title) + '</title><meta property="og:type" content="website"><meta property="og:site_name" content="سولفيتا الهندسية"><meta property="og:title" content="' + esc(title) + '"><meta property="og:description" content="' + esc(desc) + '"><meta property="og:image" content="https://www.solvitaengineering.com/img/receipt-card1.jpg"><meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:18px;padding:24px;box-sizing:border-box;text-align:center;background:#0b1b33;color:#fff;font:600 18px/1.7 system-ui,sans-serif}a{padding:12px 26px;border-radius:12px;background:#f2c14e;color:#241a02;text-decoration:none}</style></head><body><p>' + esc(desc) + '</p><a href="' + esc(to) + '">' + (o ? 'افتح الإيصال' : 'تابع طلبك') + '</a>' + (o ? '<script>location.replace(' + JSON.stringify(to) + ')</script>' : '') + '</body></html>');
  }
  if (req.method === 'GET' && (req.query || {}).o) { // /o/<id>: a small page with a WhatsApp preview card that jumps to the order
    let o = null, bad = false, wait = false;
    if (xpay.SID.test(String(req.query.s || '')) && !tooMany(ip0 + '#s', 40)) try { wait = (await paidIn(String(req.query.s))).st === 'pending'; } catch (e) { console.error('return', e.message); wait = true; } // back from XPay's page
    try { o = await orders.open(String(req.query.o)); } catch (e) { bad = true; res.setHeader('X-Why', clip(e.message, 60).replace(/[^ -~]/g, '')); console.error('open', e.message); }
    const title = o ? 'فاتورة طلب رقم ' + o.no : 'سولفيتا الهندسية', desc = o ? (o.inv ? 'فاتورتك من سولفيتا الهندسية، الإجمالي ' : 'فاتورتك جاهزة، عدد الأصناف ' + o.n + '، الإجمالي ') + o.total.toLocaleString('en-US') + ' ج.م. دوس هنا تفتح الفاتورة وتتابع طلبك.' : bad ? 'ماقدرناش نفتح الطلب دلوقتي. جرّب تاني بعد دقيقة.' : 'لينك الطلب مش صحيح. افتحه من رسالة الواتساب مرة تانية.';
    res.statusCode = o ? 200 : bad ? 502 : 404; res.setHeader('Content-Type', 'text/html; charset=utf-8');
    // an opened order is kept a while at Vercel: the WhatsApp card comes at once and the link works even if Google is busy (the page itself reads the live state)
    res.setHeader('Cache-Control', o && !req.query.s ? 'public, max-age=0, s-maxage=120, stale-while-revalidate=604800, stale-if-error=604800' : 'no-store'); res.setHeader('X-Robots-Tag', 'noindex');
    return res.end('<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(title) + '</title><meta property="og:type" content="website"><meta property="og:site_name" content="سولفيتا الهندسية"><meta property="og:title" content="' + esc(title) + '"><meta property="og:description" content="' + esc(desc) + '"><meta property="og:image" content="https://www.solvitaengineering.com/img/invoice-card3.jpg"><meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:18px;padding:24px;box-sizing:border-box;text-align:center;background:#0b1b33;color:#fff;font:600 17px/1.8 Tahoma,Arial,sans-serif}a{background:#e5ae33;color:#1a1204;padding:12px 26px;border-radius:12px;text-decoration:none}</style></head><body><img src="/icon-192.png" width="72" height="72" alt=""><div>' + esc(o ? wait ? 'الدفع لسه بيتأكد. لو اخترت فوري، ادفع بالكود اللي ظهرلك، وأول ما المبلغ يوصل هيظهر في صفحة طلبك.' : 'بنفتح طلبك...' : desc) + '</div><a href="/' + esc(o ? o.hash : '') + '">' + (o ? 'افتح الطلب' : 'افتح الموقع') + '</a>' + (o && !wait ? '<script>' + (req.query.s ? 'try{sessionStorage.setItem("solvita-fresh","1")}catch(e){}' : '') + 'location.replace(' + JSON.stringify('/' + o.hash) + ')</script>' : '') + '</body></html>');
  }
  if (req.method === 'GET' && (req.query || {}).code) { // is this discount code good, and what does it give
    res.setHeader('Cache-Control', 'no-store');
    if (tooMany(String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() + '#c', 15)) return fail(429, 'busy');
    try { const c = await orders.coupon(String(req.query.code)); return res.end(JSON.stringify(!c || c.why === 'off' ? { no: 'none' } : c.why ? { no: c.why } : { code: c.code, pct: c.pct, val: c.val, min: c.min, cap: c.cap })); } catch (e) { console.error('code', e.message); return fail(502, 'code'); }
  }
  if (req.method === 'GET') { res.setHeader('Cache-Control', 'public, max-age=60'); res.end(JSON.stringify({ on, codes: await orders.anyCode(), pay: await xpay.mode() })); return refundsIn(true).catch(e => console.error('refunds', e.message)).then(marketTick); }
  if (req.method !== 'POST') return fail(405, 'method');
  if (/"?kind"?\s*:\s*"news"/.test(typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}))) { // Ahmed's own sheet asks, with the password from its private tab
    res.setHeader('Cache-Control', 'no-store'); if (tooMany(ip0 + '#news', 300)) return fail(429, 'busy');
    try {
      const q = typeof req.body === 'string' ? JSON.parse(req.body) : req.body, gm = await orders.mailer(), h = x => require('crypto').createHash('sha256').update(String(x)).digest();
      if (!gm || !gm.key || !require('crypto').timingSafeEqual(h(q.key), h(gm.key))) return fail(403, 'key'); if (q.ping) return res.end('{"ok":true}');
      let o = await orders.row(String(q.no)); if (!o) return res.end('{"skip":"none"}');
      if (q.what === 'paid' ? !o.paid || o.paid !== Number(q.val) : !Object.prototype.hasOwnProperty.call(SAY, o.st) || o.st !== q.val) return res.end('{"skip":"changed"}');
      const cust = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(o.email), back = q.what === 'st' && o.step >= 2 && o.step <= 4 && orders.needPay(o);
      // not paid yet: the order goes back to «اتأكد» and the customer is asked to pay instead
      if (back) { if (!await orders.setState(o.no, o.st, 'اتأكد')) return res.end('{"skip":"changed"}'); o = Object.assign({}, o, { st: 'اتأكد', step: 1 }); }
      else if (q.what === 'paid') o = await orders.advance(o);
      const hm = () => new Date().toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' });
      const last0 = q.what === 'paid' ? await orders.told(o.no, o.paid).catch(() => null) : null, last = last0 != null ? last0 : Number(q.prev) || 0;
      if (q.what === 'paid' && isBack(o, last)) Object.assign(o, await orders.gave(o.no, last - o.paid).catch(e => console.error('gave', e.message)));
      if (!cust) { if (!back) return res.end('{"skip":"noemail"}'); await orders.mark(o.no, 'لسه مادفعش، رجّعناه «اتأكد». مفيش إيميل، استخدم «بلّغه واتساب» ' + hm()).catch(() => {}); return res.end('{"skip":"pay"}'); }
      const m = newsMail(o, q.what, last, (await xpay.can(o.no, o)).pay, await orders.payTo());
      await copyOwner(o, m);
      if (back) { // sent from here with the amount as a small file, because the sheet's script must not log it as the status Ahmed picked
        let ok = true; await send(m.to, m.subject, m.html, 'Solvita-' + o.no + '.pdf', receipt(['Order confirmed: ' + o.no, 'Amount to pay: ' + n2(o.total) + ' EGP', 'www.solvitaengineering.com'])).catch(e => { ok = false; console.error('back', e.message); });
        await orders.mark(o.no, 'لسه مادفعش، رجّعناه «اتأكد»' + (ok ? ' وطلبنا منه الدفع ' : '، والإيميل فشل ') + hm()).catch(() => {}); return res.end('{"skip":"pay"}');
      }
      if (gm.rs) try { await send(m.to, m.subject, m.html, '', null); return res.end('{"sent":true}'); } catch (e) { console.error('news', e.message); }
      return res.end(JSON.stringify(m)); // no shop-domain mail yet: the sheet's script sends it from Ahmed's Gmail
    } catch (e) { console.error('news', e.message); return fail(502, 'news'); }
  }
  const origin = String(req.headers.origin || '');
  if (!origin || (!OK_ORIGIN.test(origin) && !/^http:\/\/localhost(:\d+)?$/.test(origin))) return fail(403, 'origin');
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
  if (b && b.kind === 'punch') { // a man of the crew on his own link: when he came and left, nothing else in or out
    res.setHeader('Cache-Control', 'no-store'); if (tooMany(ip0 + '#h', 60)) return fail(429, 'busy');
    try { const r = await require('./_days.js').punch({ key: String(b.key || ''), do: String(b.do || ''), p: String(b.p || '') }); return !r ? fail(404, 'none') : r.code ? fail(r.code, 'bad') : res.end(JSON.stringify(r)); } catch (e) { console.error('punch', e.message); return fail(502, 'book'); }
  }
  if (b && b.kind === 'find') {
    res.setHeader('Cache-Control', 'no-store'); if (tooMany(ip + '#f', 10)) return fail(429, 'busy');
    try { return res.end(JSON.stringify({ hash: await orders.find(clip(b.no, 60), clip(b.phone, 30)) })); } catch (e) { console.error('find', e.message); return fail(502, 'find'); }
  }
  if (b && b.kind === 'pay') { // «ادفع أونلاين» on the order page → the address of XPay's page
    res.setHeader('Cache-Control', 'no-store'); if (tooMany(ip + '#p', 15)) return fail(429, 'busy');
    try { const no = String(b.no); if (!await orders.knows(no, String(b.key || '')) || !b.key) return fail(403, 'key'); return res.end(JSON.stringify(await xpay.start(no))); } catch (e) { console.error('pay', e.message); return fail(502, 'pay'); }
  }
  if (b && b.kind === 'say') { // the customer checked his invoice, or says he paid: written for Ahmed in the orders sheet, needs the order's secret key
    res.setHeader('Cache-Control', 'no-store'); if (tooMany(ip + '#s', 20)) return fail(429, 'busy');
    try { const no = String(b.no); if (!b.key || !await orders.knows(no, String(b.key))) return fail(403, 'key'); return res.end(JSON.stringify({ ok: await orders.say(no, b.what === 'paid' ? 'paid' : 'seen', String(b.by || '')) })); } catch (e) { console.error('say', e.message); return fail(502, 'say'); }
  }
  if (b && b.kind === 'mine') {
    res.setHeader('Cache-Control', 'no-store'); if (tooMany(ip + '#m', 30)) return fail(429, 'busy');
    try { return res.end(JSON.stringify({ list: await orders.mine(b.token) })); } catch (e) { console.error('mine', e.message); return fail(502, 'mine'); }
  }
  if (b && b.kind === 'guard') { // the site's own check has something to tell the owner
    res.setHeader('Cache-Control', 'no-store'); if (tooMany(ip + '#g', 6)) return fail(429, 'busy');
    try {
      if (!await require('./_guard.js').ok(b.token)) return fail(403, 'guard'); const l = x => (Array.isArray(x) ? x : []).slice(0, 30).map(v => clip(v, 300)).filter(Boolean), ul = (t, x, c) => x.length ? '<p style="margin:16px 0 6px;font-size:16px;font-weight:bold;color:' + c + ';' + F + '">' + t + '</p>' + x.map(v => '<p style="margin:0 0 8px;font-size:15px;line-height:1.8;color:' + INK + ';' + F + '">• ' + esc(v) + '</p>').join('') : '', fixed = l(b.fixed), bad = l(b.bad), good = l(b.good);
      const sub = bad.length ? 'مراجعة الموقع: محتاج تبص على ' + (bad.length === 1 ? 'حاجة' : bad.length + ' حاجات') : fixed.length ? 'مراجعة الموقع: مشكلة واتصلحت لوحدها' : 'مراجعة الموقع: كله سليم';
      const html = '<div dir="rtl" style="max-width:560px;margin:0 auto;padding:20px">' + '<h1 style="margin:0;font-size:21px;color:' + INK + ';' + F + '">' + sub + '</h1>' + ul('محتاج منك', bad, '#a5341f') + ul('اتصلح لوحده', fixed, '#1f6e40') + ul('سليم', good, '#1f6e40') + '<p style="margin:18px 0 0;font-size:13px;color:' + DIM + ';' + F + '">دي مراجعة أوتوماتيك بتشتغل من GitHub، من غير اشتراك.</p></div>';
      const r = await Promise.allSettled((await orders.owners()).map(x => send(x, sub, html, 'Solvita-check.pdf', receipt(['Site check', new Date().toISOString().slice(0, 16), 'www.solvitaengineering.com'])))); return r.some(x => x.status === 'fulfilled') ? res.end('{"sent":true}') : fail(502, 'mail');
    } catch (e) { console.error('guard', e.message); return fail(502, 'guard'); }
  }
  if (b && b.kind === 'social') { // the workflow `social`: posts to his own pages, only rows he marked «نعم» (api/_social.js)
    res.setHeader('Cache-Control', 'no-store'); if (tooMany(ip + '#so', 60)) return fail(429, 'busy');
    try { if (!await require('./_guard.js').ok(b.token, 'social')) return fail(403, 'social'); const so = require('./_social.js')(orders, require('./photos.js').list), f = { next: so.next, post: so.post, failed: so.failed, check: so.check }[b.op]; return f ? res.end(JSON.stringify(await f(b))) : fail(400, 'op'); } catch (e) { console.error('social', e.message, e.say || ''); return fail(502, e.message === 'nokey' ? 'nokey' : 'social'); }
  }
  if (b && /^(inv|invget|invmail|stage|desk|desklines|prices|bosta|boq|prod|days)$/.test(b.kind)) {
    res.setHeader('Cache-Control', 'no-store'); if (tooMany(ip + '#b', 120)) return fail(429, 'busy');
    try { const who = await orders.whoIs(b.token); if (!who || !BOSS.includes(who)) return fail(403, 'owner'); const r = await bossDo(b); if (r.code) return fail(r.code, r.err); return res.end(JSON.stringify(r)); } catch (e) { console.error('owner', b.kind, e.message); return fail(502, e.message === 'long' ? 'long' : 'book'); }
  }
  const book = !!(b && b.kind === 'order');
  if (tooMany(ip + (book ? '#o' : ''), 15)) return fail(429, 'busy');
  if (!book && !on) return fail(503, 'not_configured');
  if (!book && (!b || typeof b.pdf !== 'string' || b.pdf.length < 1000 || b.pdf.length > 4000000 || b.pdf.slice(0, 5) !== 'JVBER')) return fail(400, 'bad');
  const no = clip(b.no, 30).replace(/[^A-Za-z0-9-]/g, '') || 'SOL', name = clip(b.name, 80), phone = clip(b.phone, 30), addr = clip(b.addr, 320); let pay = clip(b.pay, 120);
  const ok0 = v => { const n = Number(v); return isFinite(n) && n > 0 && n < 1e8 ? n : 0; }; // never a negative line
  const total = ok0(b.total), email = clip(b.email, 120).trim(), file = 'Solvita-Invoice-' + no + '.pdf';
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, book ? 200 : 60).map(i => ({ id: /^fix-[a-z]+-(\d{1,5}|x)$/.test(String(i.id || '')) ? i.id : '', name: clip(i.name, 160), sec: clip(i.sec, 60), ship: /^ship-\d{1,2}-(\d{1,5}|x)$/.test(String(i.id || '')), qty: ok0(i.qty), price: ok0(i.price) }));
  const own = await orders.owners(), owner = own[0];
  const note = clip(b.note, 300), link = /^https:\/\/www\.solvitaengineering\.com\/#order\/[^\s"<>]{5,3000}$/.test(String(b.link || '')) ? b.link : '';
  const waTo = (p, text) => 'https://wa.me/' + p + '?text=' + encodeURIComponent(text), d = orders.phone(phone).replace(/\D/g, ''), custWa = /^01\d{9}$/.test(d) ? '2' + d : /^20\d{10}$/.test(d) ? d : '';
  if (book) {
    if (!orders.NO.test(no) || !name.trim() || !phone.trim() || !items.length || !items.some(i => i.qty > 0)) return fail(400, 'bad');
    // words that lift the pay-first rule count only where the shop itself offers them, whatever the page sent
    if (/بعد الشغل/.test(pay) && !items.every(i => /^fix-/.test(i.id))) pay = 'إنستاباي'; if (/(^|\s)[آأا]جل/.test(pay) || (/استلام/.test(pay) && !await orders.codOn().catch(() => false))) pay = 'إنستاباي';
    try { const sum = items.reduce((t, i) => t + i.qty * i.price, 0); const ok = await orders.add({ no, name, phone, addr, pay, note, email, code: clip(b.code, 30), total: sum, items, link, wa: custWa ? waTo(custWa, 'أهلاً ' + name + '، مع حضرتك سولفيتا الهندسية بخصوص طلبك رقم ' + no + '.') : '' }); if (ok === 'added' && isFix({ link })) await Promise.race([fixMail({ no, name, phone, d, custWa, addr, note, link, items, total: sum }), new Promise(r => setTimeout(r, 9000))]).catch(e => console.error('fix mail', e.message)); if (ok === 'added' && b.prev) await orders.replace({ no: String(b.prev.no), key: String(b.prev.key) }, no).catch(e => console.error('replace', e.message)); return res.end(JSON.stringify({ ok })); }
    catch (e) { console.error('order', e.message); return fail(502, 'book'); }
  }
  // the page's link holds the product codes in the same order as the lines
  const ids = ((link.split('/')[7] || '').split(',')).map(x => { try { return decodeURIComponent(x.slice(0, x.lastIndexOf(':'))); } catch (e) { return ''; } }), rows = itemsT(items.map((i, k) => ({ id: ids.length === items.length ? ids[k] : '', b: i.name, q: i.qty, p: i.price })));
  const disc = Math.max(0, Number(b.disc) || 0), pct = (() => { const g = total + disc, k = Math.round(disc / g * 100); return k && Math.abs(disc - Math.round(g * k / 100)) <= 1 ? ' ' + k + '%' : ''; })();
  const table = rows + T((disc ? sum('المجموع', n2(total + disc) + ' ج.م') + sum('خصم' + pct + ' بكود ' + esc(clip(b.code, 30)), '- ' + n2(disc) + ' ج.م', 'color:#1b6b3a;font-weight:bold;') : '') + totalP(n2(total) + ' ج.م'), 'margin-top:14px;');
  const lk = /\/([a-z0-9]{8})$/.exec(link), shortLink = lk ? 'https://www.solvitaengineering.com/o/' + lk[1] : link;
  const mailOwner = wrap('طلب جديد من ' + esc(name), 'الفاتورة PDF مرفقة مع الرسالة.', card(line('رقم الطلب', '<span dir="ltr">' + esc(no) + '</span>') + line('الاسم', esc(name)) + line('التليفون', '<a href="tel:' + esc(d) + '" style="color:' + INK + '" dir="ltr">' + esc(phone) + '</a>') + line('العنوان', esc(addr)) + line('الإيميل', esc(email)) + line('الدفع', esc(pay)) + line('ملاحظات', esc(note))) + table +
    (custWa ? btn(waTo(custWa, 'أهلاً ' + name + '، مع حضرتك سولفيتا الهندسية بخصوص طلبك رقم ' + no + '.'), 'كلّم العميل على واتساب', ...GREEN) : '') + (link ? btn(shortLink, 'افتح الفاتورة على الموقع', ...GOLD) : ''), items.length + ' صنف، الإجمالي ' + n2(total) + ' ج.م');
  // the customer's copy links only to the shop's own site: chat links and long addresses push mail into Spam
  const mailCust = wrap('شكرًا لطلبك يا ' + esc(name), 'استلمنا طلبك، وهنتواصل معاك نأكد توفر الأصناف والأسعار قبل الدفع. الفاتورة المبدئية PDF مرفقة مع الرسالة.', track5(0) + card(line('رقم الطلب', '<span dir="ltr">' + esc(no) + '</span>') + line('العنوان', esc(addr)) + line('الدفع', esc(pay))) + table +
    (link ? btn(shortLink, 'افتح الفاتورة وتابع طلبك', ...GOLD) : '') + RATE + '<p style="margin:18px 0 0;font-size:14px;line-height:1.9;color:' + DIM + ';' + F + '">عندك سؤال؟ كلمنا على واتساب <span dir="ltr">01032330331</span>.</p>', 'استلمنا طلبك رقم ' + esc(no) + '، والفاتورة مرفقة.');
  const lkey = (/\/([a-z0-9]{8})$/.exec(link) || [])[1] || ''; let known = false, sentB = false, em2 = '';
  if (lkey && orders.NO.test(no)) for (let i = 0; i < 3 && !known; i++) { if (i) await new Promise(r => setTimeout(r, 1800)); known = await orders.knows(no, lkey).catch(() => false); }
  if (known) { sentB = await orders.mailed(no).catch(() => false); em2 = ((await orders.row(no, 12000).catch(() => null)) || {}).email || ''; }
  if (sentB) return res.end('{"owner":true,"customer":true,"again":true}'); if (!known && tooMany(ip + '#u', 3)) return fail(429, 'busy'); // not in the book: only the owner hears of it
  const out = { owner: false, customer: false }; let cust = 0;
  // the customer's copy leaves first: Gmail allows about 100 mails a day, and the last one must not go to Ahmed's copy (2026-12-28)
  const jobs = [];
  if (known && em2.toLowerCase() === email.toLowerCase() && /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(email) && email.toLowerCase() !== owner.toLowerCase()) cust = jobs.push(send(email, 'فاتورة طلبك من سولفيتا الهندسية ' + no, mailCust, file, b.pdf).then(() => { out.customer = true; }));
  if (cust) await new Promise(ok => setTimeout(ok, 900));
  jobs.push(...own.map(to => send(to, 'طلب جديد: ' + name + ' - ' + total.toLocaleString('en-US') + ' ج.م - ' + no, mailOwner, file, b.pdf, true).then(() => { out.owner = true; })));
  await Promise.all(jobs.map(p => p.catch(e => { out.err = clip(e.message, 160); })));
  const at = new Date().toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' });
  if (known) await orders.mark(no, (out.owner && out.customer ? 'الفاتورة اتبعتت للاتنين' : out.owner ? (cust ? 'الفاتورة وصلت لك بس' : 'الفاتورة اتبعتت لك') : out.customer ? 'الفاتورة اتبعتت للعميل بس' : 'الإيميل فشل') + ' ' + at + (out.err ? ' (' + clip(out.err, 60) + ')' : '')).catch(e => console.error('mark', e.message));
  res.statusCode = out.owner || out.customer ? 200 : 502; res.end(JSON.stringify(out));
};
