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
