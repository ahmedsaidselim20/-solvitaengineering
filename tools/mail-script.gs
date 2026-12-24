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

var SAY = {
  'اتأكد': ['طلبك اتأكد', 'راجعنا طلبك وأكدناه، وهنبدأ نجهزه.'],
  'بيتجهز': ['طلبك بيتجهز', 'بنجهز الأصناف دلوقتي، وهنبلغك أول ما تخرج للتوصيل.'],
  'خرج للتوصيل': ['طلبك خرج للتوصيل', 'طلبك في الطريق. خلي تليفونك قريب منك.'],
  'اتسلّم': ['طلبك اتسلّم', 'شكرًا لثقتك في سولفيتا الهندسية. لو محتاج أي حاجة إحنا معاك.'],
  'اتلغى': ['طلبك اتلغى', 'الطلب ده اتلغى. لو فيه أي استفسار كلمنا على واتساب.']
};
function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'onStatus') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('onStatus').forSpreadsheet(SpreadsheetApp.getActive()).onEdit().create();
}
function onStatus(e) {
  var r = e.range, s = r.getSheet(), row = r.getRow();
  if (s.getName() !== 'الطلبات' || r.getColumn() !== 3 || r.getNumRows() > 1 || r.getNumColumns() > 1 || row < 2) return;
  var no = s.getRange(row, 1).getValue(), st = r.getValue();
  if (!SAY[st] || !/^SOL-/.test(no)) return;
  Utilities.sleep(20000);
  var lock = LockService.getDocumentLock(); lock.waitLock(30000);
  try {
    var ids = s.getRange(1, 1, s.getLastRow(), 1).getValues(), at = 0;
    for (var i = 1; i < ids.length; i++) if (ids[i][0] === no) at = i + 1;
    if (!at) return;
    var v = s.getRange(at, 1, 1, 18).getValues()[0], to = String(v[13]).trim();
    if (v[2] !== st || String(v[17]).indexOf(st + ' ') === 0 || !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(to)) return;
    var k = /\/([a-z0-9]{6}|[a-z0-9]{8})$/.exec(v[14]), link = k ? 'https://www.solvitaengineering.com/o/' + (k[1].length === 6 ? no.slice(4) + '-' : '') + k[1] : 'https://www.solvitaengineering.com';
    var name = String(v[3]).replace(/[<>&]/g, '');
    var html = '<div dir="rtl" style="background:#eef1f6;padding:22px 10px;font-family:Tahoma,Arial,sans-serif"><div style="max-width:520px;margin:auto;background:#fff"><div style="background:#0b1b33;border-bottom:4px solid #e5ae33;padding:18px 24px;color:#fff;font-size:18px;font-weight:bold">سولفيتا الهندسية</div><div style="padding:26px 24px;color:#14213a;font-size:15px;line-height:1.9"><h2 style="margin:0 0 10px;font-size:21px">' + SAY[st][0] + '</h2>أهلاً ' + name + '،<br>' + SAY[st][1] + '<br><br>رقم الطلب: <b dir="ltr">' + no + '</b><br><br><a href="' + link + '" style="display:block;background:#e5ae33;color:#1a1204;text-align:center;padding:14px;border-radius:12px;text-decoration:none;font-weight:bold">تابع طلبك</a><a href="https://wa.me/201032330331" style="display:block;background:#1f9d57;color:#fff;text-align:center;padding:14px;border-radius:12px;text-decoration:none;font-weight:bold;margin-top:12px">كلمنا على واتساب</a></div></div></div>';
    MailApp.sendEmail({ to: to, subject: SAY[st][0] + ' ' + no, body: SAY[st][1] + ' ' + link, htmlBody: html, name: 'سولفيتا الهندسية', replyTo: 'solvitaengineering@gmail.com' });
    s.getRange(at, 18).setValue(st + ' ' + Utilities.formatDate(new Date(), 'Africa/Cairo', 'dd/MM HH:mm'));
  } finally { lock.releaseLock(); }
}
