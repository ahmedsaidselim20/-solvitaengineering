// Test of api/_days.js with a made-up book (no real names): node tools/days-test.js
const assert = require('assert'), o = require('../api/_orders.js'); o.token = async () => 'x'; o.WAIT = 1;
const M = ['تاريخ الإضافة', 'آخر تعديل', 'محذوف (السلة)'], S = {
  'المشروعات': [['الكود', 'اسم المشروع / الشركة', 'العميل / المالك', 'حالة المشروع', ...M], ['P001', 'موقع أ', 'س', 'نشط'], ['P002', 'موقع ب', '', 'نشط']],
  'العمالة': [['الكود', 'الاسم', 'المهنة / التخصص', 'اليومية الأساسية', 'حالة العمل', 'رقم الهاتف', 'الرقم القومي', 'تاريخ بدء العمل', ...M], ['W001', 'حسن', 'فني', 800, 'نشط', '', 'سري', '2026-01-01'], ['W002', 'كريم', 'مساعد', '400', 'إجازة', '']],
  'اليوميات': [['الكود', 'التاريخ', 'كود المشروع', 'المشروع', 'كود العامل', 'العامل', 'اليومية', 'نسبة الحضور', 'ساعات الإضافي', 'أجر الإضافي', 'الانتقالات', 'الخصومات', 'مستحق اليوم', 'بيان الأعمال والملاحظات', ...M], ['A1', '2026-11-11', 'P001', 'موقع أ', 'W001', 'حسن', 700, 1, '', 0, '', '', 700, 'x', 'c', 'u', ''], ['A2', '2026-11-12', 'P001', 'موقع أ', 'W001', 'حسن', 700, 1, '', 0, '', '', 700, '', 'c', 'u', '2026-12-06']],
  'السلف والمدفوعات': [['الكود', 'التاريخ', 'كود العامل', 'العامل', 'نوع المعاملة', 'المبلغ', 'طريقة الصرف', 'كود المشروع', 'المشروع', 'ملاحظات', ...M]], 'الإعدادات': [['a', 'b', 'c'], ['', '8', 'hoursPerDay'], ['', '5', 'weekStart']], 'سجل التعديلات': [['t']]
};
const tab = r => /^'(.+)'!/.exec(r)[1];
global.fetch = async (u, opt) => { u = decodeURIComponent(u); let j = {}; if (/values:batchGet/.test(u)) j = { valueRanges: [...u.matchAll(/ranges=('[^']+'![A-Z0-9:]+)/g)].map(m => ({ values: S[tab(m[1])].map(r => r.slice()) })) }; else if (/values:batchUpdate/.test(u)) JSON.parse(opt.body).data.forEach(d => { S[tab(d.range)][+/!A(\d+)/.exec(d.range)[1] - 1] = d.values[0]; }); else S[tab(/values\/(.+?):append/.exec(u)[1])].push(...JSON.parse(opt.body).values); return { ok: true, status: 200, json: async () => j }; };
(async () => {
  const D = require('../api/_days.js'), sv = (...ops) => D.run({ do: 'save', ops }), A = S['اليوميات'], P = S['السلف والمدفوعات']; let r = await D.run({ do: 'load' });
  assert(r.att.length === 1 && r.workers[1].w === 400 && !JSON.stringify(r).includes('سري'));
  r = await sv({ do: 'att', d: '2026-11-11', w: 'W001', p: 'P001', f: 1.5, o: 2, tr: 50, x: 25 }); assert.equal(r.att[0].t, 700 * 1.5 + 175 + 25); assert.equal(A.length, 3); assert.equal(A[1][13], 'x'); // keeps the wage of that day and the note
  r = await sv({ do: 'att', d: '2026-11-13', w: 'W001', p: 'P001', f: 1 }, { do: 'att', d: '2026-11-13', w: 'W001', p: 'P002', f: 0.5 }, { do: 'att', d: '2026-11-13', w: 'W001', p: 'P001', f: 2 }); assert.equal(A.length, 5); assert.equal(r.att.filter(x => x.d === '2026-11-13').reduce((s, x) => s + x.t, 0), 2000);
  r = await sv({ do: 'att', d: '2026-11-13', w: 'W001', p: 'P001', f: 0 }); assert.equal(r.att.length, 2); assert(A[3][16]); r = await sv({ do: 'att', d: '2026-11-13', w: 'W001', p: 'P001', f: 1 }); assert.equal(r.att.length, 3); assert.equal(A.length, 6);
  const m = { do: 'pay', id: 'M-ABCDEFGH1', d: '2026-11-13', w: 'W002', a: 300, k: 'adv', h: 'نقداً كاش' }; await sv(m); r = await sv(m); assert.equal(P.length, 2); assert.equal(r.pay[0].k, 'adv'); r = await sv({ do: 'unpay', id: m.id }); assert.equal(r.pay.length, 0); r = await sv(m); assert.equal(r.pay.length, 0);
  r = await sv({ do: 'att', d: '2999-01-01', w: 'W001', p: 'P001', f: 1 }, { do: 'att', d: '2026-02-31', w: 'W001', p: 'P001', f: 1 }, { ...m, id: 'M-ABCDEFGH2', a: -5 }, { do: 'att', d: '2026-11-13', w: 'nope', p: 'P001', f: 1 }, { do: 'x' }); assert.equal(r.bad.length, 5); assert.equal(A.length, 6);
  r = await sv({ do: 'worker', id: 'W-TEST12345', n: 'سامح', g: 500, s: 'نشط', t: '', ph: '' }); assert.equal(r.workers.length, 3); r = await sv({ do: 'worker', id: 'W-TEST99999', n: 'سامح', g: 500, s: 'نشط' }); assert.equal(r.bad[0].why, 'same'); r = await sv({ do: 'worker', id: 'W001', n: 'حسن', g: 900, s: 'نشط' }); assert.equal(S['العمالة'][1][6], 'سري'); assert.equal(r.att[0].g, 700);
  A[0][7] = 'غير'; assert.equal((await D.run({ do: 'load' })).err, 'columns'); console.log('OK days');
})().catch(e => { console.error(e); process.exit(1); });
