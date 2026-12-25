/** @OnlyCurrentDoc */
function doGet() { return ContentService.createTextOutput('solvita-mail'); }
function doPost(e) {
  var out = { ok: false };
  try {
    var d = JSON.parse(e.postData.contents);
    var key = SpreadsheetApp.getActive().getSheetByName('إعدادات خاصة').getRange('B3').getValue();
    if (!key || d.key !== key) throw new Error('key');
    var pdf = Utilities.newBlob(Utilities.base64Decode(d.pdf), 'application/pdf', d.name);
    MailApp.sendEmail({ to: d.to, subject: d.subject, body: 'الفاتورة مرفقة.', htmlBody: d.html, name: 'سولفيتا الهندسية', replyTo: 'solvitaengineering@gmail.com', attachments: [pdf] });
    out.ok = true;
  } catch (err) { out.error = err.message; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
function test() {
  SpreadsheetApp.getActive().getName();
  MailApp.sendEmail('solvitaengineering@gmail.com', 'تجربة إيميل سولفيتا', 'الإيميل شغال.');
}

// Runs by itself when Ahmed changes «الحالة» (column C) or «المدفوع» (column S). The site writes the mail, so its look changes there and this code stays as it is.
var SITE = 'https://www.solvitaengineering.com/api/invoice';
function ask(o) {
  o.kind = 'news'; o.key = SpreadsheetApp.getActive().getSheetByName('إعدادات خاصة').getRange('B3').getValue();
  var r = UrlFetchApp.fetch(SITE, { method: 'post', contentType: 'application/json', payload: JSON.stringify(o), muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('site ' + r.getResponseCode()); return JSON.parse(r.getContentText());
}
function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'onStatus') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('onStatus').forSpreadsheet(SpreadsheetApp.getActive()).onEdit().create();
  var ok = false; try { ok = ask({ ping: 1 }).ok === true && MailApp.getRemainingDailyQuota() > 0; } catch (e) {}
  SpreadsheetApp.getActive().getSheetByName('إعدادات خاصة').getRange('A5:B5').setValues([['رسايل الحالة والدفع', (ok ? 'شغالة' : 'فيها مشكلة') + ' ' + now()]]);
  if (!ok) throw new Error('الموقع ماردش. جرّب تاني بعد دقيقة.');
}
function now() { return Utilities.formatDate(new Date(), 'Africa/Cairo', 'dd/MM HH:mm'); }
function onStatus(e) {
  var r = e.range, s = r.getSheet(), c1 = r.getColumn(), c2 = c1 + r.getNumColumns() - 1, top = r.getRow(), n = r.getNumRows();
  var st = c1 <= 3 && c2 >= 3, pd = c1 <= 19 && c2 >= 19; if (s.getName() !== 'الطلبات' || (!st && !pd) || n > 20) return;
  var nos = s.getRange(top, 1, n, 1).getValues().map(function (x) { return x[0]; }).filter(function (x) { return /^SOL-/.test(x); }); if (!nos.length) return;
  Utilities.sleep(8000); // a few seconds to fix a wrong tap before anything is sent
  var lock = LockService.getDocumentLock(); lock.waitLock(120000);
  try { nos.forEach(function (no) { if (st) tell(s, no, 'st'); if (pd) tell(s, no, 'paid'); }); } finally { lock.releaseLock(); }
}
function tell(s, no, what) {
  var ids = s.getRange(1, 1, s.getLastRow(), 1).getValues(), at = 0; for (var i = 1; i < ids.length; i++) if (ids[i][0] === no) at = i + 1; if (!at) return;
  var v = s.getRange(at, 1, 1, 19).getValues()[0], val = what === 'st' ? String(v[2]).trim() : Number(v[18]) || 0;
  var P = PropertiesService.getDocumentProperties(), k = what + ':' + no, last = P.getProperty(k); if (String(val) === last) return;
  if (val === 'جديد' || !val) { if (last) P.setProperty(k, String(val)); return; }
  var log = what === 'st' ? val : 'دفع ' + val;
  try {
    var m = ask({ no: no, what: what, val: val, prev: what === 'paid' ? Number(last) || 0 : 0 });
    if (m.skip === 'noemail') log += ': مفيش إيميل، استخدم «بلّغه واتساب»';
    else if (m.skip) return;
    else { if (!m.sent) MailApp.sendEmail({ to: m.to, subject: m.subject, body: m.text, htmlBody: m.html, name: 'سولفيتا الهندسية', replyTo: 'solvitaengineering@gmail.com' }); log += ': الرسالة اتبعتت'; }
    P.setProperty(k, String(val));
  } catch (err) { log += ': الإيميل فشل'; }
  s.getRange(at, 18).setValue(log + ' ' + now());
}
