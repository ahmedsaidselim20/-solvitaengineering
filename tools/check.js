// The check before a change goes live: `node tools/check.js`. Also run by .github/workflows/check.yml on every push and pull request. Reads files only, changes nothing.
const fs = require('fs'), path = require('path'), vm = require('vm'), { execFileSync } = require('child_process');
const R = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(R, f), 'utf8'), bad = [], need = (ok, t) => { if (!ok) bad.push(t); };
const files = execFileSync('git', ['ls-files', '-z'], { cwd: R, encoding: 'utf8', maxBuffer: 1e8 }).split('\0').filter(Boolean), text = files.filter(f => /\.(js|html|json|md|yml|css|gs|txt|xml)$/.test(f) && fs.existsSync(path.join(R, f)));
// 1. nothing missing
['index.html', 'version.json', 'sw.js', 'boq.js', 'days.js', 'slip.js', 'kashf.html', 'prods.js', 'back.js', 'terms.html', 'refund-policy.html', 'privacy.html', 'delete-account.html', '.well-known/assetlinks.json', 'vercel.json', 'favicon.ico', 'p/manifest.js', 'sheet-backup.json', 'AGENTS.md', 'CLAUDE.md', 'README.md',
  'api/invoice.js', 'api/_orders.js', 'api/_data.js', 'api/_seo.js', 'api/_xpay.js', 'api/_bosta.js', 'api/_market.js', 'api/_prods.js', 'api/_boq.js', 'api/_days.js', 'api/_guard.js', 'api/_net.js', 'tools/guard.js', '.github/workflows/guard.yml', '.github/workflows/backup.yml'].forEach(f => need(fs.existsSync(path.join(R, f)), 'ملف ناقص: ' + f));
if (bad.length) { console.log(bad.join('\n')); process.exit(1); }
const html = read('index.html');
// 2. the code reads: no half merge, no broken script, no shortened file
text.forEach(f => { if (/^(<<<<<<<|>>>>>>>) /m.test(read(f))) bad.push('دمج ناقص في ' + f); });
files.filter(f => /\.js$/.test(f) && !/^(api\/_cut|lib)\//.test(f)).forEach(f => { try { new vm.Script('(function(){' + read(f).replace(/^#!.*/, '') + '\n})', { filename: f }); } catch (e) { bad.push('خطأ في كود ' + f + ': ' + e.message); } });
[...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)].forEach((m, i) => { if (/json/.test(m[1])) { try { JSON.parse(m[2]); } catch (e) { bad.push('بيانات بايظة في index.html، رقم ' + i); } } else try { new vm.Script(m[2]); } catch (e) { bad.push('خطأ في كود index.html: ' + e.message); } });
text.filter(f => /\.json$/.test(f)).forEach(f => { try { JSON.parse(read(f)); } catch (e) { bad.push('ملف بايظ: ' + f); } });
need(html.length > 9e5, 'index.html أقصر من الطبيعي (' + html.length + ' حرف): غالبًا حد بعته ناقص');
// 3. one build number everywhere
const b = (/var BUILD = '([^']+)'/.exec(html) || [])[1]; need(b && html.includes('&b=' + b + '"') && JSON.parse(read('version.json')).v === b && read('sw.js').includes('solvita-' + b), 'رقم الإصدار مش واحد في الأماكن الأربعة');
// 4. what must stay: pages, screens, sheet columns, rules, contacts
[['--navy:#0C1D3A', 'الكحلي'], ['--amber:#f2c14e', 'الدهبي']].forEach(x => need(html.toLowerCase().includes(x[0].toLowerCase()), 'اللون ' + x[1] + ' مش موجود'));
["'fix'", "'desk'", "'boq'", "'days'", "'products'", "'invoice'", "'visitors'", "'account'", "'calc'", "'cams'", "'projects'"].forEach(h => need(html.includes('h === ' + h), 'صفحة اتشالت: ' + h));
['الكود', 'القسم', 'الاسم بالعربي', 'السعر', 'متوفر', 'الصورة', 'يظهر', 'النوع'].forEach(c => need(html.includes("'" + c + "'"), 'عمود الشيت مش مقروء: ' + c));
['function card(', 'function ivPages(', 'function ordText(', 'function pcut(', 'function noPh(', 'function mxHome(', 'function vFix(', 'function smtCard(', 'function payPad(', 'function isAdmin('].forEach(f => need(html.includes(f), 'جزء اتشال من الموقع: ' + f));
[['01032330331', 'رقم الشركة'], ['msvalidate.01', 'توثيق Bing'], ['terms.html', 'رابط الشروط'], ['refund-policy.html', 'رابط الاسترجاع']].forEach(x => need(html.includes(x[0]) || (x[0] === '01032330331' && /1032330331/.test(html)), x[1] + ' اتشال'));
need(/BOSS\.includes\(who\)/.test(read('api/invoice.js')) && /BOSS\.includes\(who\)/.test(read('api/_prods.js')), 'حماية صفحات صاحب الموقع اتشالت'); need(/needPay/.test(read('api/_orders.js')), 'قاعدة «الدفع قبل التجهيز» اتشالت');
['X-Frame-Options', 'Content-Security-Policy', '/data.json', '/ph/:id.webp'].forEach(x => need(read('vercel.json').includes(x), 'vercel.json ناقص: ' + x));
// 4b. the pages for Google and the WhatsApp feed are made from index.html's own functions: build them once from the last copy of the sheet (on 2026-12-31 two new names took them all down)
try { const q = require('../api/_seo.js'), w = JSON.parse(read('sheet-backup.json')), d = q.build(w.products, w.categories, w.services); need(d.products.length > 1000 && (q.waFeed(d).match(/\n/g) || []).length > 20 && (q.sitemap(d).match(/<loc>/g) || []).length > 1000, 'صفحات جوجل وملف الواتساب طالعين ناقصين (api/_seo.js)'); }
catch (e) { bad.push('صفحات جوجل وملف الواتساب هتقع: ' + e.message + '. لو دالة أو متغير جديد في index.html، ضيف اسمه في NAMES في api/_seo.js'); }
// 5. no secret in a public place
const SEC = [/-----BEGIN (RSA |EC )?PRIVATE KEY-----\s*\\?n?[A-Za-z0-9+/]{40}/, /\bsk_(live|test)_[A-Za-z0-9]{10,}/, /\bgh[pousr]_[A-Za-z0-9]{30,}/, /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{12,}/, /\bxkeysib-[a-f0-9]{30,}/]; text.forEach(f => { const t = read(f); if (SEC.some(x => x.test(t))) bad.push('فيه مفتاح سري مكتوب في ' + f + '. امسحه وغيّر المفتاح فورًا'); });
if (bad.length) { console.log(bad.join('\n')); process.exit(1); } console.log('OK ' + b);
