// One-time repair: writes the services tab back (clean layout, formatting, guide column) when its header row is empty.
// It never overwrites a services tab that already has content.
const crypto = require('crypto');
const SHEET = '1X4tybgTtOdA-kGg8yx6ZNBifGWAkURikYz5AVCo8aAk', GID = 1338966166, TAB = 'services';
async function token(sa) {
  const now = Math.floor(Date.now() / 1000), b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = b64({ alg: 'RS256', typ: 'JWT' }), body = b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/spreadsheets', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3000 });
  const sig = crypto.createSign('RSA-SHA256').update(head + '.' + body).sign(sa.private_key).toString('base64url');
  const j = await (await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + head + '.' + body + '.' + sig })).json();
  if (!j.access_token) throw new Error('auth'); return j.access_token;
}
const H = ['الكود', 'الخدمة بالعربي', 'الخدمة بالإنجليزي', 'السعر', 'الوحدة', 'الوحدة بالإنجليزي', 'الصورة', 'فيديو', 'الوصف بالعربي', 'الوصف بالإنجليزي', 'يظهر', '', '📌 طريقة الاستخدام'];
const D = [
  ['wiring', 'تأسيس الكهرباء', 'Electrical first fix', '', 'النقطة', 'point', 'https://drive.google.com/file/d/16PpteD2wGcaTEiWocTWe_3YoDiPzxOnR/view', '', 'تكسير وتركيب مواسير وعلب وسحب أسلاك حسب الرسومات، لشقق وفيلل ومحلات.', 'Chasing, conduits, boxes and wire pulling to drawings, for flats, villas and shops.', 'نعم'],
  ['finish', 'تشطيب الكهرباء', 'Electrical finishing', '', 'النقطة', 'point', 'https://drive.google.com/file/d/11qfmU2dMMf3vUt9qrcJ9RVjN31kkLAvJ/view', '', 'تركيب المفاتيح والبرايز والإضاءة وتوصيل اللوحة وتجربة كل دائرة.', 'Fitting switches, sockets and lights, connecting the board and testing every circuit.', 'نعم'],
  ['panel', 'تجميع وتركيب اللوحات', 'Distribution boards', '', 'اللوحة', 'board', 'svc-panel', '', 'تجميع لوحات DB وSMDB وMDB وترقيم الدوائر وتسليمها باختبار.', 'Building DB, SMDB and MDB boards, labelling circuits and testing on handover.', 'نعم'],
  ['light', 'تركيب الإضاءة والنجف والتراك', 'Lighting, chandeliers & track', '', 'القطعة', 'piece', 'svc-light', '', 'تركيب نجف ودلايات وسبوتات وتراك ماجنتك وشرايط LED في الجبس.', 'Installing chandeliers, pendants, spots, magnetic track and LED strips in gypsum.', 'نعم'],
  ['cctv', 'تركيب كاميرات المراقبة', 'CCTV installation', '', 'الكاميرا', 'camera', 'https://drive.google.com/file/d/1yMw5kTr8pz_zefRir96BIaPov49JA_49/view', '', 'توزيع الكاميرات وتمديد الكابلات وضبط جهاز التسجيل والمشاهدة من الموبايل.', 'Camera layout, cabling, recorder setup and phone viewing.', 'نعم'],
  ['low', 'تأسيس التيار الخفيف', 'Low-current first fix', '', 'النقطة', 'point', 'https://drive.google.com/file/d/18GRLy-15HfXGmouNN7OLUS2S14KwT8rY/view', '', 'نقاط نت وتليفون ودش وداتا وكاميرات، مع تنظيم الراك.', 'Data, phone, TV and camera points, with a tidy rack.', 'نعم'],
  ['fire', 'تركيب الإنذار والحريق', 'Alarm & fire installation', '', 'النقطة', 'point', 'svc-fire', '', 'كواشف دخان وحرارة ولوحات إنذار وسارينات حسب الكود.', 'Smoke and heat detectors, panels and sounders to code.', 'نعم'],
  ['smart', 'تركيب وبرمجة المنزل الذكي', 'Smart home setup', '', 'المشروع', 'project', 'svc-smart', 'https://www.facebook.com/share/v/19oWDVYfRx/', 'مفاتيح ذكية وستائر وأقفال ومشاهد جاهزة، وتحكم كامل في البيت من الموبايل.', 'Smart switches, curtains, locks and scenes, with full control of the home from your phone.', 'نعم'],
  ['earth', 'عمل الأرضي ومانعات الصواعق', 'Earthing & lightning protection', '', 'النظام', 'system', 'svc-earth', '', 'بئر أرضي وقياس المقاومة وتركيب مانعة الصواعق وتوصيلها.', 'Earth pit, resistance testing and lightning rod installation.', 'نعم'],
  ['maint', 'الصيانة وعقود الصيانة', 'Maintenance & contracts', '', 'الزيارة', 'visit', 'svc-maint', '', 'كشف أعطال وصيانة دورية للكهرباء والكاميرات والأنظمة.', 'Fault finding and scheduled maintenance for power, CCTV and systems.', 'نعم']
];
const G = ['كل سطر = خدمة في صفحة المصنعيات بالموقع.', '«السعر»: بالجنيه. لو فاضي يظهر «السعر بعد المعاينة».', '«الوحدة»: النقطة / القطعة / المتر / الزيارة / المشروع.', '«الصورة»: لينك صورة من درايف (اختياري).', '«فيديو»: لينك فيسبوك أو يوتيوب، يظهر زرار «شاهد الفيديو».', '«يظهر»: نعم = يظهر، لا = مخفي.', 'خدمة جديدة: اكتبها في أول سطر فاضي.', '', '⚠️ متغيرش أسماء العناوين في الصف الأول.'];
const rgb = h => ({ red: parseInt(h.slice(1, 3), 16) / 255, green: parseInt(h.slice(3, 5), 16) / 255, blue: parseInt(h.slice(5, 7), 16) / 255 });
const range = (r0, r1, c0, c1) => ({ sheetId: GID, startRowIndex: r0, endRowIndex: r1, startColumnIndex: c0, endColumnIndex: c1 });
const fmt = (rg, f, fields) => ({ repeatCell: { range: rg, cell: { userEnteredFormat: f }, fields: 'userEnteredFormat(' + fields + ')' } });
const width = (c, px) => ({ updateDimensionProperties: { range: { sheetId: GID, dimension: 'COLUMNS', startIndex: c, endIndex: c + 1 }, properties: { pixelSize: px }, fields: 'pixelSize' } });

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
  try {
    const tok = await token(JSON.parse(process.env.GOOGLE_SA_JSON));
    const api = (p, o) => fetch('https://sheets.googleapis.com/v4/spreadsheets/' + SHEET + p, Object.assign({ headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' } }, o)).then(async r => { const j = await r.json(); if (!r.ok) throw new Error(JSON.stringify(j).slice(0, 300)); return j; });
    const cur = await api('/values/' + encodeURIComponent(TAB + '!A1:K3'));
    if ((cur.values || []).some(r => r.some(Boolean))) return res.end(JSON.stringify({ skipped: 'services already has content' }));
    const rows = [H].concat(Array.from({ length: 12 }, (_, i) => (D[i] || Array(11).fill('')).concat(['', G[i] || ''])));
    await api('/values/' + encodeURIComponent(TAB + '!A1:M13') + '?valueInputOption=RAW', { method: 'PUT', body: JSON.stringify({ values: rows }) });
    const body = { textFormat: { fontFamily: 'Arial', fontSize: 10, bold: false, italic: false, foregroundColor: rgb('#1a1a1a') }, backgroundColor: rgb('#ffffff'), horizontalAlignment: 'RIGHT', verticalAlignment: 'MIDDLE', wrapStrategy: 'CLIP' };
    const reqs = [
      fmt(range(1, 40, 0, 11), body, 'textFormat,backgroundColor,horizontalAlignment,verticalAlignment,wrapStrategy'),
      fmt(range(1, 1 + D.length, 0, 1), { textFormat: { fontFamily: 'Arial', fontSize: 10, bold: true } }, 'textFormat'),
      fmt(range(1, 1 + D.length, 3, 4), { backgroundColor: rgb('#fff4cc'), horizontalAlignment: 'CENTER' }, 'backgroundColor,horizontalAlignment'),
      fmt(range(0, 1, 0, 11), { textFormat: { fontFamily: 'Arial', fontSize: 11, bold: true, foregroundColor: rgb('#ffffff') }, backgroundColor: rgb('#0b2545'), horizontalAlignment: 'CENTER', verticalAlignment: 'MIDDLE', wrapStrategy: 'CLIP' }, 'textFormat,backgroundColor,horizontalAlignment,verticalAlignment,wrapStrategy'),
      fmt(range(0, 40, 11, 12), { backgroundColor: rgb('#ffffff') }, 'backgroundColor'),
      fmt(range(0, 1, 12, 13), { textFormat: { fontFamily: 'Arial', fontSize: 11, bold: true, foregroundColor: rgb('#000000') }, backgroundColor: rgb('#f4b400'), horizontalAlignment: 'RIGHT', verticalAlignment: 'MIDDLE' }, 'textFormat,backgroundColor,horizontalAlignment,verticalAlignment'),
      fmt(range(1, 1 + G.length, 12, 13), { textFormat: { fontFamily: 'Arial', fontSize: 10, foregroundColor: rgb('#5a4500') }, backgroundColor: rgb('#fff4cc'), horizontalAlignment: 'RIGHT', wrapStrategy: 'CLIP' }, 'textFormat,backgroundColor,horizontalAlignment,wrapStrategy'),
      { updateDimensionProperties: { range: { sheetId: GID, dimension: 'ROWS', startIndex: 0, endIndex: 1 }, properties: { pixelSize: 36 }, fields: 'pixelSize' } },
      { updateDimensionProperties: { range: { sheetId: GID, dimension: 'ROWS', startIndex: 1, endIndex: 40 }, properties: { pixelSize: 24 }, fields: 'pixelSize' } }
    ].concat([[0, 90], [1, 210], [2, 200], [3, 80], [4, 80], [5, 100], [6, 170], [7, 200], [8, 330], [9, 330], [10, 60], [11, 24], [12, 380]].map(x => width(x[0], x[1])));
    await api(':batchUpdate', { method: 'POST', body: JSON.stringify({ requests: reqs }) });
    res.end(JSON.stringify({ ok: true, rows: D.length }));
  } catch (e) { res.statusCode = 502; res.end(JSON.stringify({ error: String(e.message || e).slice(0, 300) })); }
};
