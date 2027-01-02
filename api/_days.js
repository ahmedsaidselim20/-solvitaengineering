// «اليوميات» (#days, Ahmed 2027-01-02): workers, attendance, advances and pay. Called only from bossDo() in invoice.js, after his sign-in is checked.
// The book is the sheet of his older program «منظومة الأعمال» (same tabs, same columns, same sums), so both show the same numbers. Nothing is ever erased: a removed row gets a date in «محذوف (السلة)».
const orders = require('./_orders.js');
const BOOK = process.env.DAYS_SHEET || '1FAfyTf13axd-R_uylzGyN1xId1To1nhTvIJ9TCrgPlY', LOG = 'سجل التعديلات', SET = 'الإعدادات';
const META = { created: 'تاريخ الإضافة', updated: 'آخر تعديل', deleted: 'محذوف (السلة)' };
const T = {
  projects: ['المشروعات', { id: 'الكود', name: 'اسم المشروع / الشركة', status: 'حالة المشروع' }],
  workers: ['العمالة', { id: 'الكود', name: 'الاسم', trade: 'المهنة / التخصص', wage: 'اليومية الأساسية', status: 'حالة العمل', phone: 'رقم الهاتف', startDate: 'تاريخ بدء العمل' }],
  attendance: ['اليوميات', { id: 'الكود', date: 'التاريخ', projectId: 'كود المشروع', projectName: 'المشروع', workerId: 'كود العامل', workerName: 'العامل', wage: 'اليومية', factor: 'نسبة الحضور', otHours: 'ساعات الإضافي', otPay: 'أجر الإضافي', transport: 'الانتقالات', deductions: 'الخصومات', total: 'مستحق اليوم', notes: 'بيان الأعمال والملاحظات' }],
  payments: ['السلف والمدفوعات', { id: 'الكود', date: 'التاريخ', workerId: 'كود العامل', workerName: 'العامل', type: 'نوع المعاملة', amount: 'المبلغ', method: 'طريقة الصرف', notes: 'ملاحظات' }]
};
const NUM = ['wage', 'factor', 'otHours', 'otPay', 'transport', 'deductions', 'total', 'amount'];
const FAC = [0, 0.5, 1, 1.5, 2], TYPES = ['سلفة مؤقتة', 'دفعة قبض أسبوعي'], WAYS = ['نقداً كاش', 'إنستاباي', 'فودافون كاش', 'تحويل بنكي'], STS = ['نشط', 'إجازة', 'متوقف'];
const txt = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n), r2 = n => Math.round(n * 100) / 100;
const num = v => { const n = typeof v === 'number' ? v : parseFloat(String(orders.west(v == null ? '' : v)).replace(/[^\d.\-]/g, '')); return isFinite(n) ? n : 0; };
const amt = (v, max) => { const n = r2(num(v)); return n >= 0 && n <= max ? n : null; };
const now = () => new Date().toLocaleString('sv-SE', { timeZone: 'Africa/Cairo' }).slice(0, 19), day = () => now().slice(0, 10);
const date = v => { const s = String(v == null ? '' : v).trim(); let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s); if (!m) { const x = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/.exec(s); if (x) m = [0, x[3], x[2], x[1]]; } return m ? m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2) : ''; };
const okDate = v => { const d = date(v); return /^20\d\d-\d\d-\d\d$/.test(d) && !isNaN(Date.parse(d)) && new Date(d + 'T12:00:00Z').toISOString().slice(0, 10) === d && d <= day() ? d : ''; };
async function api(path, opt, n = 0) {
  const r = await fetch('https://sheets.googleapis.com/v4/spreadsheets/' + BOOK + path, Object.assign({ headers: { authorization: 'Bearer ' + await orders.token(), 'content-type': 'application/json' } }, opt)), j = await r.json().catch(() => ({}));
  if (n < 3 && (r.status === 429 || (r.status >= 500 && !opt))) { await new Promise(ok => setTimeout(ok, orders.WAIT * 2 ** n)); return api(path, opt, n + 1); }
  if (!r.ok) throw new Error('days ' + r.status + ' ' + ((j.error || {}).status || '')); return j;
}
const q = (t, a) => "'" + t + "'!" + a, L = i => i < 26 ? String.fromCharCode(65 + i) : 'A' + String.fromCharCode(39 + i);
// every tab once: rows as objects by column NAME; a renamed column stops the page instead of writing in the wrong place
async function book() {
  const names = Object.keys(T), v = (await api('/values:batchGet?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING&' + names.map(k => q(T[k][0], 'A1:Z20000')).concat(q(SET, 'A1:C80')).map(x => 'ranges=' + encodeURIComponent(x)).join('&'))).valueRanges.map(x => x.values || []), B = {};
  names.forEach((k, i) => {
    const head = (v[i][0] || []).map(h => String(h).trim()), cols = Object.assign({}, T[k][1], META), at = {};
    Object.keys(cols).forEach(c => { at[c] = head.indexOf(cols[c]); if (at[c] < 0) throw new Error('columns'); });
    B[k] = { at, width: head.length, rows: v[i].slice(1).map((r, n) => { const o = { _n: n + 2, _r: r }; Object.keys(at).forEach(c => { const x = r[at[c]]; o[c] = NUM.includes(c) ? (x === '' || x == null ? '' : num(x)) : c === 'date' || c === 'startDate' ? date(x) : String(x == null ? '' : x).trim(); }); return o; }).filter(o => o.id) };
  });
  const s = {}; v[names.length].forEach(r => { if (r[2]) s[r[2]] = r[1]; }); B.set = { hours: num(s.hoursPerDay) || 8, mult: num(s.otMultiplier) || 1, week: s.weekStart === '' || s.weekStart == null ? 5 : num(s.weekStart) }; return B;
}
const live = l => l.filter(r => !r.deleted);
// what the page gets: short rows, no national ids or card photos
const give = B => ({ today: day(), week: B.set.week, hours: B.set.hours, mult: B.set.mult,
  projects: live(B.projects.rows).map(p => ({ id: p.id, n: p.name, off: /منتهي/.test(p.status) })), workers: live(B.workers.rows).map(w => ({ id: w.id, n: w.name, t: w.trade, w: w.wage || 0, s: w.status, p: w.phone })),
  att: live(B.attendance.rows).filter(a => a.date).map(a => ({ d: a.date, p: a.projectId, w: a.workerId, g: a.wage || 0, f: a.factor || 0, o: a.otHours || 0, tr: a.transport || 0, x: a.deductions || 0, t: a.total || 0, m: a.notes })),
  pay: live(B.payments.rows).filter(a => a.date).map(a => ({ id: a.id, d: a.date, w: a.workerId, n: a.workerName, a: a.amount || 0, k: /سلف/.test(a.type) ? 'adv' : 'pay', h: a.method, m: a.notes })) });
async function save(b) {
  const ops = Array.isArray(b.ops) ? b.ops.slice(0, 80) : []; if (!ops.length) return { code: 400, err: 'bad' };
  const B = await book(), at = now(), touched = new Map(), fresh = [], log = [], bad = [];
  const find = (k, id) => B[k].rows.find(r => r.id === id), name = (k, id) => (find(k, id) || {}).name || '', f = n => num(n).toLocaleString('en-US');
  const bare = o => { const x = {}; Object.keys(o).forEach(k => { if (k[0] !== '_') x[k] = o[k]; }); return JSON.stringify(x); };
  const sum = (k, r) => k === 'attendance' ? [r.date, r.workerName, r.projectName, 'حضور ' + (r.factor || 0), f(r.total) + ' ج'].join(' · ') : k === 'payments' ? [r.date, r.workerName, r.type, f(r.amount) + ' ج'].join(' · ') : r.name;
  const put = (k, r, v, what) => { const old = r ? bare(r) : ''; if (!r) { r = { _new: 1, _r: [], created: at, deleted: '' }; B[k].rows.push(r); fresh.push([k, r]); } Object.assign(r, v, { updated: at }); if (!r._new) touched.set(r, k); log.push([at, what || (old ? 'تعديل' : 'إضافة'), T[k][0], r.id, sum(k, r) + ' (من صفحة اليوميات)', old, bare(r)]); return r; };
  const newId = p => p + '-' + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 46656).toString(36).toUpperCase().padStart(3, '0');
  ops.forEach((o, i) => {
    o = o || {}; const no = why => bad.push({ i, why });
    if (o.do === 'att') { // one worker on one site on one day
      const d = okDate(o.d), w = find('workers', o.w), p = find('projects', o.p), fa = Number(o.f); if (!d || !w || !p || !FAC.includes(fa)) return no('bad');
      const same = B.attendance.rows.filter(r => r.date === d && r.workerId === w.id && r.projectId === p.id), r = same.find(x => !x.deleted) || same.find(x => x._new);
      if (!fa) { live(same).forEach(x => put('attendance', x, { deleted: at }, 'نقل للسلة')); return; }
      const wage = r && !r.deleted ? r.wage || 0 : w.wage || 0, h = o.o == null ? (r && !r.deleted && r.otHours) || 0 : amt(o.o, 24), tr = o.tr == null ? (r && !r.deleted && r.transport) || 0 : amt(o.tr, 100000), x = o.x == null ? (r && !r.deleted && r.deductions) || 0 : amt(o.x, 100000); if (h == null || tr == null || x == null) return no('bad');
      const ot = h ? r2(h * wage / B.set.hours * B.set.mult) : 0;
      put('attendance', r, { id: (r && r.id) || newId('A'), date: d, projectId: p.id, projectName: p.name, workerId: w.id, workerName: w.name, wage, factor: fa, otHours: h || '', otPay: ot, transport: tr || '', deductions: x || '', total: r2(wage * fa + ot + tr - x), notes: o.m == null ? (r && r.notes) || '' : txt(o.m, 300), deleted: '' });
    } else if (o.do === 'pay') { // the page names the row, so a repeated press or a lost answer never records the money twice
      const d = okDate(o.d), w = find('workers', o.w), a = amt(o.a, 1000000); if (!/^M-[A-Z0-9]{8,24}$/.test(o.id || '') || !d || !w || !a || !WAYS.includes(o.h)) return no('bad'); if (find('payments', o.id)) return;
      put('payments', null, { id: o.id, date: d, workerId: w.id, workerName: w.name, type: TYPES[o.k === 'pay' ? 1 : 0], amount: a, method: o.h, notes: txt(o.m, 300) });
    } else if (o.do === 'unpay') { const r = find('payments', o.id); if (!r) return no('none'); if (!r.deleted) put('payments', r, { deleted: at }, 'نقل للسلة'); }
    else if (o.do === 'worker') {
      const n = txt(o.n, 60), a = amt(o.g, 100000), r = find('workers', o.id); if (!/^W[A-Z0-9-]{3,26}$/.test(o.id || '') || !n || a == null || !STS.includes(o.s)) return no('bad');
      if (B.workers.rows.some(x => !x.deleted && x.id !== o.id && x.name === n)) return no('same');
      put('workers', r, Object.assign({ id: o.id, name: n, wage: a, trade: txt(o.t, 60), phone: txt(o.ph, 20), status: o.s }, r ? {} : { startDate: day() }));
    } else if (o.do === 'project') { const n = txt(o.n, 80); if (!/^P-[A-Z0-9]{6,24}$/.test(o.id || '') || !n || find('projects', o.id)) return n ? undefined : no('bad'); if (B.projects.rows.some(x => !x.deleted && x.name === n)) return no('same'); put('projects', null, { id: o.id, name: n, status: 'نشط' }); }
    else no('bad');
  });
  const line = (k, r) => { const a = r._r.slice(); while (a.length < B[k].width) a.push(''); Object.keys(B[k].at).forEach(c => { if (r[c] !== undefined) a[B[k].at[c]] = r[c]; }); return a.map(x => x == null ? '' : x); };
  if (touched.size) await api('/values:batchUpdate', { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data: [...touched].map(([r, k]) => ({ range: q(T[k][0], 'A' + r._n + ':' + L(B[k].width - 1) + r._n), values: [line(k, r)] })) }) });
  for (const k of Object.keys(T)) { const l = fresh.filter(x => x[0] === k).map(x => line(k, x[1])); if (l.length) await api('/values/' + encodeURIComponent(q(T[k][0], 'A1')) + ':append?valueInputOption=RAW&insertDataOption=OVERWRITE', { method: 'POST', body: JSON.stringify({ values: l }) }); }
  if (log.length) await api('/values/' + encodeURIComponent(q(LOG, 'A1')) + ':append?valueInputOption=RAW', { method: 'POST', body: JSON.stringify({ values: log }) }).catch(e => console.error('days log', e.message));
  return Object.assign({ bad }, give(B));
}
module.exports = { run: async b => { try { return b.do === 'load' ? give(await book()) : b.do === 'save' ? await save(b) : { code: 400, err: 'bad' }; } catch (e) { if (e.message === 'columns') return { code: 502, err: 'columns' }; if (/^days (403|404)/.test(e.message)) return { code: 502, err: 'share' }; throw e; } }, date };
