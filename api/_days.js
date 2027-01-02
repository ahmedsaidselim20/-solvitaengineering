// «اليوميات» (#days, Ahmed 2027-01-02): workers, attendance, advances and pay. Called only from bossDo() in invoice.js, after his sign-in is checked.
// The book is the sheet of his older program «منظومة الأعمال» (same tabs, same columns, same sums), so both show the same numbers. Nothing is ever erased: a removed row gets a date in «محذوف (السلة)».
const orders = require('./_orders.js'), crypto = require('crypto'), zlib = require('zlib');
const BOOK = process.env.DAYS_SHEET || '1FAfyTf13axd-R_uylzGyN1xId1To1nhTvIJ9TCrgPlY', LOG = 'سجل التعديلات', SET = 'الإعدادات', PICS = 'صور العمالة', SLIPS = 'كشوف الحساب', CARDS = 'صور البطاقات', KEYS = 'لينكات الحضور';
const META = { created: 'تاريخ الإضافة', updated: 'آخر تعديل', deleted: 'محذوف (السلة)' };
const T = {
  projects: ['المشروعات', { id: 'الكود', name: 'اسم المشروع / الشركة', client: 'العميل / المالك', phone: 'تليفون العميل', location: 'الموقع والعنوان', contractValue: 'قيمة العقد', startDate: 'تاريخ البدء', status: 'حالة المشروع', kind: 'نوع التعاقد', parent: 'تبع شركة', partner: 'الشريك', share: 'نسبة الشريك %', partnerPhone: 'تليفون الشريك' }],
  workers: ['العمالة', { id: 'الكود', name: 'الاسم', trade: 'المهنة / التخصص', wage: 'اليومية الأساسية', status: 'حالة العمل', phone: 'رقم الهاتف', startDate: 'تاريخ بدء العمل' }],
  attendance: ['اليوميات', { id: 'الكود', date: 'التاريخ', projectId: 'كود المشروع', projectName: 'المشروع', workerId: 'كود العامل', workerName: 'العامل', wage: 'اليومية', factor: 'نسبة الحضور', otHours: 'ساعات الإضافي', otPay: 'أجر الإضافي', transport: 'الانتقالات', deductions: 'الخصومات', total: 'مستحق اليوم', notes: 'بيان الأعمال والملاحظات' }],
  payments: ['السلف والمدفوعات', { id: 'الكود', date: 'التاريخ', workerId: 'كود العامل', workerName: 'العامل', type: 'نوع المعاملة', amount: 'المبلغ', method: 'طريقة الصرف', notes: 'ملاحظات' }],
  claims: ['التحصيلات', { id: 'الكود', date: 'التاريخ', projectId: 'كود المشروع', projectName: 'المشروع', title: 'بيان الدفعة / رقم المستخلص', approved: 'القيمة المعتمدة', collected: 'المحصل', method: 'طريقة التحويل / المرجع', status: 'حالة السداد', paidDate: 'تاريخ الصرف الفعلي' }],
  items: ['بنود العملاء', { id: 'الكود', projectId: 'كود المشروع', projectName: 'المشروع', name: 'البند', unit: 'الوحدة', price: 'السعر', plan: 'الكمية المطلوبة' }],
  done: ['الشغل المنفذ', { id: 'الكود', date: 'التاريخ', projectId: 'كود المشروع', projectName: 'المشروع', itemId: 'كود البند', itemName: 'البند', unit: 'الوحدة', qty: 'الكمية', price: 'السعر', total: 'الإجمالي' }],
  part: ['حساب الشركاء', { id: 'الكود', date: 'التاريخ', projectId: 'كود المشروع', projectName: 'المشروع', partner: 'الشريك', type: 'نوع الحركة', amount: 'المبلغ', method: 'طريقة الدفع', notes: 'ملاحظات' }],
  punch: ['الحضور والانصراف', { id: 'الكود', date: 'التاريخ', workerId: 'كود العامل', workerName: 'العامل', projectId: 'كود المشروع', projectName: 'المشروع', tin: 'وقت الحضور', tout: 'وقت الانصراف' }],
  rates: ['تقييم الفنيين', { id: 'الكود', date: 'الأسبوع من', workerId: 'كود العامل', workerName: 'العامل', level: 'التقييم', text: 'الكلام' }],
  mats: ['الماتيريال', { id: 'الكود', date: 'التاريخ', projectId: 'كود المشروع', projectName: 'المشروع', name: 'الصنف / البيان', cat: 'التصنيف', qty: 'الكمية', unit: 'الوحدة', price: 'سعر الوحدة', total: 'الإجمالي', method: 'طريقة الصرف', seller: 'المستلم / المورد', ok: 'الاعتماد', notes: 'ملاحظات' }]
};
const NUM = ['wage', 'factor', 'otHours', 'otPay', 'transport', 'deductions', 'total', 'amount', 'contractValue', 'approved', 'collected', 'qty', 'price', 'plan', 'share'], PT = ['', 'استلمت منه', 'رجّعتله', 'هو استلم من الشركة', 'هو صرف بنفسه'], LEV = ['', 'محتاج تتحسن', 'كويس', 'كويس جدًا', 'ممتاز'], UNITS = ['متر', 'متر مربع', 'عدد', 'نقطة', 'مقطوعية'];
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
    B[k] = { at, width: head.length, rows: v[i].slice(1).map((r, n) => { const o = { _n: n + 2, _r: r }; Object.keys(at).forEach(c => { const x = r[at[c]]; o[c] = NUM.includes(c) ? (x === '' || x == null ? '' : num(x)) : c === 'date' || c === 'startDate' || c === 'paidDate' ? date(x) : String(x == null ? '' : x).trim(); }); return o; }).filter(o => o.id) };
  });
  B.claims.rows.forEach(r => { if (!r.date && r.collected > 0) r.date = OLD; }); // an opening balance of the older program has no day: it counts as received, before everything
  const s = {}; v[names.length].forEach(r => { if (r[2]) s[r[2]] = r[1]; }); B.set = { hours: num(s.hoursPerDay) || 8, mult: num(s.otMultiplier) || 1, week: s.weekStart === '' || s.weekStart == null ? 5 : num(s.weekStart) }; return B;
}
const TR = 'طريحة: ', isT = a => String(a.notes || '').startsWith(TR.trim()), what = a => String(a.notes || '').slice(TR.length - 1).trim(); // a job for a fixed amount instead of a day's wage: wage = its amount, factor 1 (so the older program adds it up right), the name after the word in the note
// a building belongs to a company (another row of the same tab); what is written in the other tabs carries both names
const short = n => String(n).replace(/^شركة\s+/, ''), full = (B, p) => { const q = p.parent && B.projects.rows.find(x => x.id === p.parent && !x.deleted); return q && !p.name.includes(short(q.name)) ? short(q.name) + ' - ' + p.name : p.name; }, fam = (B, p) => [p.id].concat(live(B.projects.rows).filter(x => x.parent === p.id).map(x => x.id));
const OLD = '2000-01-01';
const live = l => l.filter(r => !r.deleted);
// what the page gets: short rows, no national ids or card photos
const give = B => ({ today: day(), week: B.set.week, hours: B.set.hours, mult: B.set.mult,
  projects: live(B.projects.rows).map(p => ({ id: p.id, n: p.name, off: /منتهي/.test(p.status), c: p.client, ph: p.phone, l: p.location, v: p.contractValue || 0, k: /مصنعي/.test(p.kind) ? 1 : 0, pa: p.parent, sp: p.partner, sq: p.share || 0, sr: p.partnerPhone })), part: live(B.part.rows).filter(a => a.date).map(a => ({ id: a.id, d: a.date, p: a.projectId, t: PT.indexOf(a.type), a: a.amount || 0, h: a.method, m: a.notes })), workers: live(B.workers.rows).map(w => ({ id: w.id, n: w.name, t: w.trade, w: w.wage || 0, s: w.status, p: w.phone })),
  att: live(B.attendance.rows).filter(a => a.date).map(a => ({ d: a.date, p: a.projectId, w: a.workerId, g: a.wage || 0, f: isT(a) ? 0 : a.factor || 0, k: isT(a) ? 1 : 0, o: a.otHours || 0, tr: a.transport || 0, x: a.deductions || 0, t: a.total || 0, m: isT(a) ? what(a) : a.notes, c: a.created })),
  pay: live(B.payments.rows).filter(a => a.date).map(a => ({ id: a.id, d: a.date, w: a.workerId, n: a.workerName, a: a.amount || 0, c: a.created, k: /سلف/.test(a.type) ? 'adv' : 'pay', h: a.method, m: a.notes })),
  got: live(B.claims.rows).filter(a => a.date && a.collected > 0).map(a => ({ id: a.id, d: a.date, p: a.projectId, a: a.collected, m: a.title, h: a.method })),
  items: live(B.items.rows).map(a => ({ id: a.id, p: a.projectId, n: a.name, u: a.unit, g: a.price || 0, z: a.plan || 0 })),
  punch: live(B.punch.rows).filter(a => a.date).map(a => ({ id: a.id, d: a.date, w: a.workerId, p: a.projectId, i: a.tin, o: a.tout })), rates: live(B.rates.rows).filter(a => a.date).map(a => ({ w: a.workerId, d: a.date, l: LEV.indexOf(a.level), m: a.text })),
  log: live(B.done.rows).filter(a => a.date && !a.itemId).map(a => ({ d: a.date, p: a.projectId, m: a.itemName, c: a.qty === '' ? null : a.qty })),
  done: live(B.done.rows).filter(a => a.date && a.itemId).map(a => ({ d: a.date, p: a.projectId, i: a.itemId, n: a.itemName, u: a.unit, q: a.qty || 0, g: a.price || 0, t: a.total || 0 })),
  mats: live(B.mats.rows).filter(a => a.date).map(a => ({ id: a.id, d: a.date, p: a.projectId, n: a.name, q: a.qty || 0, a: a.total || 0, s: a.seller, h: a.method })) });
async function save(b) {
  const ops = Array.isArray(b.ops) ? b.ops.slice(0, 80) : []; if (!ops.length) return { code: 400, err: 'bad' };
  const B = await book(), at = now(), touched = new Map(), fresh = [], log = [], bad = [];
  const find = (k, id) => B[k].rows.find(r => r.id === id), name = (k, id) => (find(k, id) || {}).name || '', f = n => num(n).toLocaleString('en-US');
  const bare = o => { const x = {}; Object.keys(o).forEach(k => { if (k[0] !== '_') x[k] = o[k]; }); return JSON.stringify(x); };
  const sum = (k, r) => k === 'attendance' ? [r.date, r.workerName, r.projectName, 'حضور ' + (r.factor || 0), f(r.total) + ' ج'].join(' · ') : k === 'payments' ? [r.date, r.workerName, r.type, f(r.amount) + ' ج'].join(' · ') : k === 'claims' ? [r.date, r.projectName, r.title, 'محصل ' + f(r.collected) + ' ج'].join(' · ') : k === 'part' ? [r.date, r.partner, r.projectName, r.type, f(r.amount) + ' ج'].join(' · ') : k === 'punch' ? [r.date, r.workerName, r.projectName, 'حضر ' + r.tin].join(' · ') : k === 'rates' ? [r.date, r.workerName, r.level].join(' · ') : k === 'done' ? [r.date, r.projectName, r.itemName, f(r.qty) + ' ' + r.unit, f(r.total) + ' ج'].join(' · ') : k === 'mats' ? [r.date, r.projectName, r.name, f(r.total) + ' ج'].join(' · ') : k === 'items' ? [r.projectName, r.name, f(r.price) + ' ج / ' + r.unit].join(' · ') : r.name;
  const put = (k, r, v, what) => { const old = r ? bare(r) : ''; if (!r) { r = { _new: 1, _r: [], created: at, deleted: '' }; B[k].rows.push(r); fresh.push([k, r]); } Object.assign(r, v, { updated: at }); if (!r._new) touched.set(r, k); log.push([at, what || (old ? 'تعديل' : 'إضافة'), T[k][0], r.id, sum(k, r) + ' (من صفحة اليوميات)', old, bare(r)]); return r; };
  const newId = p => p + '-' + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 46656).toString(36).toUpperCase().padStart(3, '0');
  ops.forEach((o, i) => {
    o = o || {}; const no = why => bad.push({ i, why });
    if (o.do === 'att') { // one worker on one site on one day
      const d = okDate(o.d), w = find('workers', o.w), p = find('projects', o.p), fa = Number(o.f); if (!d || !w || !p || !FAC.includes(fa)) return no('bad');
      const same = B.attendance.rows.filter(r => r.date === d && r.workerId === w.id && r.projectId === p.id), r = same.find(x => !x.deleted) || same.find(x => x._new);
      if (!fa) { live(same).forEach(x => put('attendance', x, { deleted: at }, 'نقل للسلة')); return; }
      const tk = o.k == null ? null : amt(o.k, 1000000); if (o.k != null && !tk) return no('bad');
      const wage = tk || (r && !r.deleted && !isT(r) ? r.wage || 0 : w.wage || 0), h = tk ? 0 : o.o == null ? (r && !r.deleted && r.otHours) || 0 : amt(o.o, 24), tr = o.tr == null ? (r && !r.deleted && r.transport) || 0 : amt(o.tr, 100000), x = o.x == null ? (r && !r.deleted && r.deductions) || 0 : amt(o.x, 100000); if (h == null || tr == null || x == null) return no('bad');
      const ot = h ? r2(h * wage / B.set.hours * B.set.mult) : 0;
      put('attendance', r, { id: (r && r.id) || newId('A'), date: d, projectId: p.id, projectName: full(B, p), workerId: w.id, workerName: w.name, wage, factor: fa, otHours: h || '', otPay: ot, transport: tr || '', deductions: x || '', total: r2(wage * fa + ot + tr - x), notes: tk ? TR + txt(o.m, 280) : o.m == null ? (r && r.notes) || '' : txt(o.m, 300), deleted: '' });
    } else if (o.do === 'pay') { // the page names the row, so a repeated press or a lost answer never records the money twice
      const d = okDate(o.d), w = find('workers', o.w), a = amt(o.a, 1000000); if (!/^M-[A-Z0-9]{8,24}$/.test(o.id || '') || !d || !w || !a || !WAYS.includes(o.h)) return no('bad'); if (find('payments', o.id)) return;
      put('payments', null, { id: o.id, date: d, workerId: w.id, workerName: w.name, type: TYPES[o.k === 'pay' ? 1 : 0], amount: a, method: o.h, notes: txt(o.m, 300) });
    } else if (o.do === 'rate') { // his word about a man's week, one row per man and week; level 0 takes it off
      const d = okDate(o.d), w = find('workers', o.w), l = Number(o.l); if (!d || !w || !(l === 0 || LEV[l])) return no('bad');
      const same = B.rates.rows.filter(r => r.date === d && r.workerId === w.id), r = same.find(x => !x.deleted) || same.find(x => x._new); if (!l) { live(same).forEach(x => put('rates', x, { deleted: at }, 'نقل للسلة')); return; }
      put('rates', r, { id: (r && r.id) || newId('R'), date: d, workerId: w.id, workerName: w.name, level: LEV[l], text: txt(o.m, 400), deleted: '' });
    } else if (o.do === 'unpunch') { const r = find('punch', o.id); if (!r) return no('none'); if (!r.deleted) put('punch', r, { deleted: at }, 'نقل للسلة'); }
    else if (o.do === 'unpay') { const r = find('payments', o.id); if (!r) return no('none'); if (!r.deleted) put('payments', r, { deleted: at }, 'نقل للسلة'); }
    else if (o.do === 'worker') {
      const n = txt(o.n, 60), a = amt(o.g, 100000), r = find('workers', o.id); if (!/^W[A-Z0-9-]{3,26}$/.test(o.id || '') || !n || a == null || !STS.includes(o.s)) return no('bad');
      if (B.workers.rows.some(x => !x.deleted && x.id !== o.id && x.name === n)) return no('same');
      put('workers', r, Object.assign({ id: o.id, name: n, wage: a, trade: txt(o.t, 60), phone: txt(o.ph, 20), status: o.s }, r ? {} : { startDate: day() }));
    } else if (o.do === 'project') { // a site and its client
      const n = txt(o.n, 80), v = amt(o.v || 0, 1e9), r = find('projects', o.id); if (!/^P[A-Z0-9-]{3,26}$/.test(o.id || '') || !n || v == null) return no('bad'); const par = o.par == null ? (r && r.parent) || '' : String(o.par), q1 = par && find('projects', par), sq = o.sq == null ? null : amt(o.sq || 0, 100); if (par && (!q1 || q1.deleted || q1.parent || par === o.id || B.projects.rows.some(x => !x.deleted && x.parent === o.id)) || (o.sq != null && sq == null)) return no('bad');
      if (B.projects.rows.some(x => !x.deleted && x.id !== o.id && x.name === n && (x.parent || '') === par)) return no('same');
      put('projects', r, Object.assign({ id: o.id, name: n, client: txt(o.c, 80), phone: txt(o.ph, 20), location: txt(o.l, 160), contractValue: v || '', status: o.off ? 'منتهي' : r && !/منتهي/.test(r.status) ? r.status : 'نشط', kind: o.k ? 'مصنعيات فقط' : o.k === 0 && (!r || /مصنعي/.test(r.kind)) ? 'توريد وتركيب' : (r && r.kind) || '', parent: par }, o.sp == null ? {} : { partner: txt(o.sp, 60), share: sq || '', partnerPhone: txt(o.sr, 20) }, r ? {} : { startDate: day() }));
    } else if (o.do === 'got') { // money received from a client
      const d = okDate(o.d), p = find('projects', o.p), a = amt(o.a, 1e9); if (!/^C-[A-Z0-9]{8,24}$/.test(o.id || '') || !d || !p || !a || !WAYS.includes(o.h)) return no('bad'); if (find('claims', o.id)) return;
      put('claims', null, { id: o.id, date: d, projectId: p.id, projectName: full(B, p), title: txt(o.m, 120) || 'دفعة من العميل', approved: a, collected: a, method: o.h, status: 'محصل بالكامل', paidDate: d });
    } else if (o.do === 'ungot') { const r = find('claims', o.id); if (!r) return no('none'); if (!r.deleted) put('claims', r, { deleted: at }, 'نقل للسلة'); }
    else if (o.do === 'part') { // money between him and his partner on a site, and what the partner took or paid by himself
      const d = okDate(o.d), p = find('projects', o.p), a = amt(o.a, 1e9), y = PT[Number(o.t) || 0]; if (!/^S-[A-Z0-9]{8,24}$/.test(o.id || '') || !d || !p || !a || !y || !WAYS.includes(o.h)) return no('bad'); if (find('part', o.id)) return;
      const t = (p.parent && find('projects', p.parent)) || p; put('part', null, { id: o.id, date: d, projectId: p.id, projectName: full(B, p), partner: t.partner || '', type: y, amount: a, method: o.h, notes: txt(o.m, 200) });
    } else if (o.do === 'unpart') { const r = find('part', o.id); if (!r) return no('none'); if (!r.deleted) put('part', r, { deleted: at }, 'نقل للسلة'); }
    else if (o.do === 'item') { // a client's price per metre; work already written keeps its price unless he asks (re)
      const p = find('projects', o.p), n = txt(o.n, 80), a = amt(o.g, 1e7), r = find('items', o.id); if (!/^I-[A-Z0-9]{8,24}$/.test(o.id || '') || !p || !n || !a || !UNITS.includes(o.u) || (r && r.projectId !== p.id)) return no('bad');
      if (B.items.rows.some(x => !x.deleted && x.id !== o.id && x.projectId === p.id && x.name === n)) return no('same');
      const z = o.z == null ? (r && r.plan) || '' : amt(o.z, 1e7); if (z == null) return no('bad');
      put('items', r, { id: o.id, projectId: p.id, projectName: full(B, p), name: n, unit: o.u, price: a, plan: z || '' });
      if (o.re) live(B.done.rows).filter(x => x.itemId === o.id).forEach(x => put('done', x, { itemName: n, unit: o.u, price: a, total: r2(x.qty * a) }));
    } else if (o.do === 'unitem') { const r = find('items', o.id); if (!r) return no('none'); if (!r.deleted) put('items', r, { deleted: at }, 'نقل للسلة'); }
    else if (o.do === 'work') { // what was finished of one item on one day; sent again = the same row
      const d = okDate(o.d), p = find('projects', o.p), i1 = find('items', o.i), n = amt(o.q, 1e6); if (!d || !p || !i1 || (i1.projectId !== p.id && i1.projectId !== p.parent) || n == null) return no('bad');
      const same = B.done.rows.filter(r => r.date === d && r.itemId === i1.id && r.projectId === p.id), r = same.find(x => !x.deleted) || same.find(x => x._new);
      if (!n) { live(same).forEach(x => put('done', x, { deleted: at }, 'نقل للسلة')); return; }
      const g = r && !r.deleted ? r.price || 0 : i1.price || 0; put('done', r, { id: (r && r.id) || newId('D'), date: d, projectId: p.id, projectName: full(B, p), itemId: i1.id, itemName: i1.name, unit: i1.unit, qty: n, price: g, total: r2(n * g), deleted: '' });
    } else if (o.do === 'log') { // in his own words: what was done on this site that day, and how far the job is (%); kept with the finished work, without an item
      const d = okDate(o.d), p = find('projects', o.p), m = String(o.m == null ? '' : o.m).replace(/\r/g, '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, ' ').trim().slice(0, 800), c = o.c == null || o.c === '' ? '' : amt(o.c, 100); if (!d || !p || c == null) return no('bad');
      const same = B.done.rows.filter(r => r.date === d && r.projectId === p.id && !r.itemId), r = same.find(x => !x.deleted) || same.find(x => x._new); if (!m && c === '') { live(same).forEach(x => put('done', x, { deleted: at }, 'نقل للسلة')); return; }
      put('done', r, { id: (r && r.id) || newId('N'), date: d, projectId: p.id, projectName: full(B, p), itemId: '', itemName: m, unit: c === '' ? '' : '%', qty: c, price: '', total: '', deleted: '' });
    } else if (o.do === 'mat') { // goods bought, charged to a site, or to Solvita itself (no site)
      const d = okDate(o.d), p = o.p ? find('projects', o.p) : { id: '', name: 'عام' }, n = txt(o.n, 120), a = amt(o.a, 1e8), c = amt(o.q || 1, 1e6); if (!/^X-[A-Z0-9]{8,24}$/.test(o.id || '') || !d || !p || !n || !a || !c || !WAYS.includes(o.h)) return no('bad'); if (find('mats', o.id)) return;
      put('mats', null, { id: o.id, date: d, projectId: p.id, projectName: full(B, p), name: n, cat: 'أخرى', qty: c, unit: 'عدد', price: r2(a / c), total: a, method: o.h, seller: txt(o.s, 80), ok: 'معتمد', notes: '' });
    } else if (o.do === 'unmat') { const r = find('mats', o.id); if (!r) return no('none'); if (!r.deleted) put('mats', r, { deleted: at }, 'نقل للسلة'); }
    else if (o.do === 'del') { // only what nothing hangs on: with days or money recorded he is stopped / the site is closed instead, or the sums would lose their owner
      const k = o.k === 'worker' ? 'workers' : o.k === 'project' ? 'projects' : '', r = k && find(k, o.id), c = k === 'workers' ? 'workerId' : 'projectId'; if (!r) return no('none'); if (['attendance', 'payments', 'claims', 'done', 'mats', 'part'].some(t => B[t].rows.some(x => !x.deleted && x[c] === r.id)) || (k === 'projects' && B.projects.rows.some(x => !x.deleted && x.parent === r.id))) return no('used'); if (!r.deleted) put(k, r, { deleted: at }, 'نقل للسلة');
    }
    else no('bad');
  });
  const line = (k, r) => { const a = r._r.slice(); while (a.length < B[k].width) a.push(''); Object.keys(B[k].at).forEach(c => { if (r[c] !== undefined) a[B[k].at[c]] = r[c]; }); return a.map(x => x == null ? '' : x); };
  if (touched.size) await api('/values:batchUpdate', { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data: [...touched].map(([r, k]) => ({ range: q(T[k][0], 'A' + r._n + ':' + L(B[k].width - 1) + r._n), values: [line(k, r)] })) }) });
  for (const k of Object.keys(T)) { const l = fresh.filter(x => x[0] === k).map(x => line(k, x[1])); if (l.length) await api('/values/' + encodeURIComponent(q(T[k][0], 'A1')) + ':append?valueInputOption=RAW&insertDataOption=OVERWRITE', { method: 'POST', body: JSON.stringify({ values: l }) }); }
  if (log.length) await api('/values/' + encodeURIComponent(q(LOG, 'A1')) + ':append?valueInputOption=RAW', { method: 'POST', body: JSON.stringify({ values: log }) }).catch(e => console.error('days log', e.message));
  return Object.assign({ bad }, give(B));
}
// a site's report for a period: what was done day by day, how far it is, money received. What the client may see only: never wages, goods or profit. `send` = frozen in «كشوف الحساب» with a secret key, like a worker's account
async function report(b) {
  const B = await book(), p = B.projects.rows.find(x => x.id === b.p), a = date(b.a), z = okDate(b.b); if (!p || p.deleted || !a || !z || a > z) return { code: 400, err: 'bad' };
  const ids = fam(B, p), kids = ids.slice(1).map(k => B.projects.rows.find(x => x.id === k)), bn = k => { const x = kids.find(y => y.id === k); return x ? txt(x.name, 40) + ': ' : ''; };
  const mine = l => live(l).filter(x => ids.includes(x.projectId) && x.date && x.date <= z), inn = x => x.date >= a, s = (l, k) => r2(l.reduce((t, x) => t + (x[k] || 0), 0)), by = (x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : 0;
  const all = mine(B.done.rows).sort(by), W = all.filter(x => x.itemId), N = all.filter(x => !x.itemId), G = mine(B.claims.rows).filter(x => x.collected > 0).concat(mine(B.part.rows).filter(x => x.type === PT[3]).map(x => ({ projectId: x.projectId, date: x.date, collected: x.amount, method: x.method, title: 'استلمها ' + (x.partner || 'الشريك') }))).sort(by), its = live(B.items.rows).filter(x => ids.includes(x.projectId)).map(x => x.id); W.forEach(x => { if (!its.includes(x.itemId)) its.push(x.itemId); });
  const pc = N.filter(x => x.qty !== '' && x.projectId === p.id), d = { rep: 1, n: txt(full(B, p), 80), c: txt(p.client, 80), l: txt(p.location, 120), a: a < '2001' ? [...all, ...G].map(x => x.date).filter(x => x > OLD).sort()[0] || z : a, b: z, at: now().slice(0, 16), v: p.contractValue || s(kids, 'contractValue') || 0, bl: kids.map(k => { const w = W.filter(x => x.projectId === k.id), c = N.filter(x => x.projectId === k.id && x.qty !== ''); return [txt(k.name, 60), s(w.filter(inn), 'total'), s(w, 'total'), s(G.filter(x => x.projectId === k.id), 'collected'), c.length ? c[c.length - 1].qty : null, k.contractValue || 0]; }), work: s(W, 'total'), workP: s(W.filter(inn), 'total'), got: s(G, 'collected'), gotP: s(G.filter(inn), 'collected'), pct: pc.length ? pc[pc.length - 1].qty : null,
    items: its.map(id => { const i = B.items.rows.find(x => x.id === id) || {}, l = W.filter(x => x.itemId === id), t = l[l.length - 1] || {}; return [i.name || t.itemName || '', i.unit || t.unit || '', i.plan || 0, s(l.filter(inn), 'qty'), s(l, 'qty'), i.price || t.price || 0, s(l, 'total')]; }),
    days: [...new Set(all.filter(inn).map(x => x.date))].map(k => [k, W.filter(x => x.date === k).map(x => [bn(x.projectId) + x.itemName, x.unit, x.qty || 0, x.total || 0, x.price || 0]), N.filter(x => x.date === k && x.itemName).map(x => bn(x.projectId) + x.itemName).join('\n'), (pc.find(x => x.date === k) || { qty: null }).qty]), pa: 1, pay: G.map(x => [x.date, x.collected, txt(x.method, 20), txt(bn(x.projectId) + x.title, 100), inn(x) ? 1 : 0]) }; // pa: every payment from the first one, with its day (Ahmed, 2027-01-02)
  if (!b.send) return { data: d };
  const key = newKey(); await api('/values/' + encodeURIComponent(q(SLIPS, 'A1')) + ':append?valueInputOption=RAW', { method: 'POST', body: JSON.stringify({ values: [[key, p.id, a, z, now(), pack(d)]] }) }); return { key, data: d };
}
// one cell holds 50,000 letters: years of work are squeezed first
const pack = d => { const s = JSON.stringify(d); if (s.length < 45000) return s; const g = 'gz:' + zlib.gzipSync(s).toString('base64'); if (g.length > 49000) throw new Error('slip size'); return g; }, unpack = s => JSON.parse(/^gz:/.test(s) ? zlib.gunzipSync(Buffer.from(s.slice(3), 'base64')).toString() : s);
// the partner's statement: what came from him and from the company, what was spent (days as sums, no man's name or wage), what stands between the two
async function partner(b) {
  const B = await book(), p = B.projects.rows.find(x => x.id === b.p), a = date(b.a), z = okDate(b.b); if (!p || p.deleted || !p.partner || !a || !z || a > z) return { code: 400, err: 'bad' };
  const ids = fam(B, p), kids = ids.slice(1).map(k => B.projects.rows.find(x => x.id === k)), bn = k => { const x = kids.find(y => y.id === k); return x ? txt(x.name, 40) : ''; }, by = (x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : 0, s = (l, k) => r2(l.reduce((t, x) => t + (x[k] || 0), 0)), inn = x => x.date >= a;
  const mine = l => live(l).filter(x => ids.includes(x.projectId) && x.date && x.date <= z).sort(by), A = mine(B.attendance.rows), M = mine(B.mats.rows), G0 = mine(B.claims.rows).filter(x => x.collected > 0), G = G0.filter(x => x.date > OLD), S = mine(B.part.rows), D1 = mine(B.done.rows).filter(x => x.itemId), ty = (l, t) => s(l.filter(x => x.type === PT[t]), 'amount');
  const tot = f => ({ c: s(G.filter(f), 'collected'), cp: ty(S.filter(f), 3), i: ty(S.filter(f), 1), o: ty(S.filter(f), 2), x: ty(S.filter(f), 4), l: s(A.filter(f), 'total'), m: s(M.filter(f), 'total') }), all = [...A, ...M, ...G, ...S];
  const days = {}; A.filter(inn).forEach(x => { const k = days[x.date] = days[x.date] || { t: 0, w: new Set(), b: new Set() }; k.t += x.total || 0; k.w.add(x.workerId); if (bn(x.projectId)) k.b.add(bn(x.projectId)); });
  const d = { part: 1, old: s(G0.filter(x => x.date === OLD), 'collected'), n: txt(full(B, p), 80), sp: txt(p.partner, 60), sq: p.share || 0, a: a < '2001' ? all.map(x => x.date).sort()[0] || z : a, b: z, at: now().slice(0, 16), v: p.contractValue || s(kids, 'contractValue') || 0, tot: tot(() => true), per: tot(inn),
    s: S.filter(inn).map(x => [x.date, PT.indexOf(x.type), x.amount || 0, txt(x.method, 20), txt([bn(x.projectId), x.notes].filter(Boolean).join('، '), 100)]), g: G.filter(inn).map(x => [x.date, x.collected, txt(x.method, 20), txt([bn(x.projectId), x.title].filter(Boolean).join('، '), 100)]),
    bl: kids.map(k => { const o = x => x.projectId === k.id; return [txt(k.name, 60), s(D1.filter(o), 'total'), s(A.filter(o), 'total'), s(M.filter(o), 'total'), s(G.filter(o), 'collected')]; }), days: Object.keys(days).sort().map(k => [k, r2(days[k].t), days[k].w.size, [...days[k].b].join('، ')]), m: M.filter(inn).map(x => [x.date, txt([bn(x.projectId), x.name].filter(Boolean).join('، '), 100), x.total || 0, x.qty || 0, txt(x.seller, 60)]) };
  if (!b.send) return { data: d };
  const key = newKey(); await api('/values/' + encodeURIComponent(q(SLIPS, 'A1')) + ':append?valueInputOption=RAW', { method: 'POST', body: JSON.stringify({ values: [[key, p.id + ':S', a, z, now(), pack(d)]] }) }); return { key, data: d };
}
const newKey = () => Array.from(crypto.randomBytes(24), x => 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]).join('');
const col = async (t, a) => (await api('/values/' + encodeURIComponent(q(t, a)))).values || [], IMG = /^data:image\/jpeg;base64,[A-Za-z0-9+\/]{200,}={0,2}$/;
async function pics() { const o = {}; (await col(PICS, 'A2:B500')).forEach(r => { if (r[0] && IMG.test(r[1] || '')) o[r[0]] = r[1]; }); return { pics: o }; }
async function pic(b) { // his photo, 320 px, kept as text in the private sheet only
  const w = String(b.w || ''), im = String(b.img || ''); if (!/^W[A-Z0-9-]{3,26}$/.test(w) || (im && (im.length > 48000 || !IMG.test(im)))) return { code: 400, err: 'bad' };
  const i = (await col(PICS, 'A2:A500')).findIndex(r => r[0] === w), v = [[w, im, now()]];
  if (i >= 0) await api('/values/' + encodeURIComponent(q(PICS, 'A' + (i + 2) + ':C' + (i + 2))) + '?valueInputOption=RAW', { method: 'PUT', body: JSON.stringify({ values: v }) }); else if (im) await api('/values/' + encodeURIComponent(q(PICS, 'A1')) + ':append?valueInputOption=RAW', { method: 'POST', body: JSON.stringify({ values: v }) }); return { ok: true };
}
// a worker's account for a period, frozen as it was sent; he opens it with a secret key (kashf.html#<key>) for 120 days. No phone and nobody else's numbers in it.
async function slip(b) {
  const B = await book(), w = B.workers.rows.find(x => x.id === b.w), a = date(b.a), z = okDate(b.b); if (!w || !a || !z || a > z) return { code: 400, err: 'bad' };
  const at = live(B.attendance.rows).filter(x => x.workerId === w.id && x.date), py = live(B.payments.rows).filter(x => x.workerId === w.id && x.date), s = (l, k) => r2(l.reduce((t, x) => t + (x[k] || 0), 0)), inn = x => x.date >= a && x.date <= z, old = x => x.date < a, by = (x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : 0, A = at.filter(inn).sort(by), P = py.filter(inn).sort(by), adv = P.filter(x => /سلف/.test(x.type));
  const lg = {}; live(B.done.rows).forEach(x => { if (!x.itemId && x.itemName) lg[x.date + x.projectId] = x.itemName; }); // what the site did that day, when he has no note of his own
  const d = { n: txt(w.name.replace(/\s*[0-9a-f]{8}-[0-9a-f-]{20,}$/, ''), 60), t: txt(w.trade, 40), a: a < '2001' ? [...A, ...P].map(x => x.date).sort()[0] || z : a, b: z, since: [...at].sort(by).map(x => x.date)[0] || '', old: r2(s(at.filter(old), 'total') - s(py.filter(old), 'amount')), rate: live(B.rates.rows).filter(x => x.workerId === w.id && x.date && x.date <= z && Date.parse(x.date) >= Date.parse(a) - 6 * 864e5 && (Date.parse(z) - Date.parse(a) > 7 * 864e5 || x.date >= a)).sort(by).slice(-12).map(x => [x.date, LEV.indexOf(x.level), x.text]), f: s(A.filter(x => !isT(x)), 'factor'), tr: A.filter(isT).length, work: s(A, 'total'), adv: s(adv, 'amount'), at: now().slice(0, 16),
    days: A.map(x => [x.date, txt(x.projectName, 40) + (isT(x) && what(x) ? '، ' + txt(what(x), 40) : ''), isT(x) ? 0 : x.factor || 0, x.otHours || 0, x.transport || 0, x.deductions || 0, x.total || 0, isT(x) ? '' : txt(x.notes || lg[x.date + x.projectId], 160), x.wage || 0, x.otPay || 0]), pay: P.map(x => [x.date, /سلف/.test(x.type) ? 1 : 0, x.amount || 0, txt(x.method, 20), txt(x.notes, 80)]) }; d.paid = r2(s(P, 'amount') - d.adv); d.net = r2(d.old + d.work - d.adv - d.paid);
  const key = newKey(); await api('/values/' + encodeURIComponent(q(SLIPS, 'A1')) + ':append?valueInputOption=RAW', { method: 'POST', body: JSON.stringify({ values: [[key, w.id, a, z, now(), pack(d)]] }) }); return { key, data: d };
}
async function open(key) {
  if (!/^[a-z2-9]{24}$/.test(key)) return null; const i = (await col(SLIPS, 'A2:A20000')).findIndex(r => r[0] === key); if (i < 0) return null;
  const r = (await col(SLIPS, 'A' + (i + 2) + ':F' + (i + 2)))[0] || []; if (Date.now() - Date.parse(String(r[4]).replace(' ', 'T') + 'Z') > 120 * 864e5) return null; return Object.assign(unpack(r[5]), { pic: (await pics().catch(() => ({ pics: {} }))).pics[r[1]] || '' });
}
// the account as a real PDF file (/k/<key>.pdf), made on his device; text in pieces of 45,000 letters from column G. Only the newest one of each worker is kept
const KEY = /^[a-z2-9]{24}$/, CUT = 45000, cutUp = (s, n) => Array.from({ length: n }, (_, i) => s.slice(i * CUT, (i + 1) * CUT));
const putRange = (t, a, v) => api('/values/' + encodeURIComponent(q(t, a)) + '?valueInputOption=RAW', { method: 'PUT', body: JSON.stringify({ values: v }) });
async function slipPdf(b) {
  const f = String(b.pdf || ''); if (!KEY.test(b.key || '') || f.length > CUT * 20 || !/^JVBER[A-Za-z0-9+\/]+={0,2}$/.test(f)) return { code: 400, err: 'bad' };
  const l = await col(SLIPS, 'A2:B20000'), i = l.findIndex(r => r[0] === b.key); if (i < 0) return { code: 404, err: 'none' };
  const has = (await col(SLIPS, 'G2:G20000')), old = l.map((r, n) => n).filter(n => n !== i && l[n][1] === l[i][1] && (has[n] || [])[0]);
  await putRange(SLIPS, 'G' + (i + 2) + ':Z' + (i + 2), [cutUp(f, 20)]); for (const n of old.slice(0, 5)) await putRange(SLIPS, 'G' + (n + 2) + ':Z' + (n + 2), [Array(20).fill('')]); return { ok: true };
}
async function openPdf(key) {
  if (!KEY.test(key)) return null; const i = (await col(SLIPS, 'A2:A20000')).findIndex(r => r[0] === key); if (i < 0) return null;
  const r = (await col(SLIPS, 'E' + (i + 2) + ':Z' + (i + 2)))[0] || []; if (Date.now() - Date.parse(String(r[0]).replace(' ', 'T') + 'Z') > 120 * 864e5) return null; const f = r.slice(2).join(''); return f ? Buffer.from(f, 'base64') : null;
}
// identity card photos, front and back, of a worker or a client: private sheet only, sent only when he opens that person, never in load()
const WHO = /^[WP][A-Z0-9-]{3,26}$/;
async function card(b) {
  const id = String(b.id || ''), im = String(b.img || ''); if (!WHO.test(id) || !/^[fb]$/.test(b.side || '') || (im && (im.length > CUT * 4 || !IMG.test(im)))) return { code: 400, err: 'bad' };
  const k = id + ':' + b.side, i = (await col(CARDS, 'A2:A2000')).findIndex(r => r[0] === k), v = [[k, now()].concat(cutUp(im, 4))];
  if (i >= 0) await putRange(CARDS, 'A' + (i + 2) + ':F' + (i + 2), v); else if (im) await api('/values/' + encodeURIComponent(q(CARDS, 'A1')) + ':append?valueInputOption=RAW', { method: 'POST', body: JSON.stringify({ values: v }) }); return { ok: true };
}
async function cards(b) {
  const id = String(b.id || ''), o = { f: '', b: '' }; if (!WHO.test(id)) return { code: 400, err: 'bad' }; const l = await col(CARDS, 'A2:A2000');
  for (const s of ['f', 'b']) { const i = l.findIndex(r => r[0] === id + ':' + s); if (i >= 0) { const m = ((await col(CARDS, 'C' + (i + 2) + ':F' + (i + 2)))[0] || []).join(''); if (IMG.test(m)) o[s] = m; } } return o;
}
// a man's own link (/h/<key>): he writes when he came and when he left, and sees nothing else. It never counts a day by itself: the owner confirms it on his screen
async function hkey(b) {
  const B = await book(), w = B.workers.rows.find(x => x.id === b.w && !x.deleted); if (!w) return { code: 400, err: 'bad' };
  const l = await col(KEYS, 'A2:B300'), i = l.findIndex(r => r[1] === w.id); if (i >= 0 && KEY.test(l[i][0]) && !b.fresh) return { key: l[i][0] };
  const key = newKey(), v = [key, w.id, w.name, now()]; if (i >= 0) await putRange(KEYS, 'A' + (i + 2) + ':D' + (i + 2), [v]); else await api('/values/' + encodeURIComponent(q(KEYS, 'A1')) + ':append?valueInputOption=RAW', { method: 'POST', body: JSON.stringify({ values: [v] }) }); return { key };
}
async function punch(b) {
  if (!KEY.test(b.key || '')) return null; const l = (await col(KEYS, 'A2:B300')).find(r => r[0] === b.key); if (!l) return null;
  const B = await book(), w = B.workers.rows.find(x => x.id === l[1] && !x.deleted); if (!w) return null; if (/متوقف/.test(w.status)) return { off: 1 };
  const t = now(), d = t.slice(0, 10), hm = t.slice(11, 16), rows = live(B.punch.rows).filter(x => x.workerId === w.id), age = x => (Date.parse(t.replace(' ', 'T') + 'Z') - Date.parse(x.date + 'T' + x.tin + ':00Z')) / 36e5, by = (x, y) => x.date + x.tin < y.date + y.tin ? 1 : -1;
  const sites = live(B.projects.rows).filter(p => !/منتهي|متوقف/.test(p.status) && fam(B, p).length === 1), line = r => { const a = r._r.slice(); while (a.length < B.punch.width) a.push(''); Object.keys(B.punch.at).forEach(c => { if (r[c] !== undefined) a[B.punch.at[c]] = r[c]; }); return a; };
  let r = rows.filter(x => x.date === d || (!x.tout && age(x) < 18)).sort(by)[0]; // a night shift leaves after midnight
  if (b.do === 'in' && !r) {
    const p = sites.find(x => x.id === b.p); if (!p) return { code: 400 }; r = { _r: [], id: 'H-' + Date.now().toString(36).toUpperCase() + crypto.randomBytes(2).toString('hex').toUpperCase(), date: d, workerId: w.id, workerName: w.name, projectId: p.id, projectName: full(B, p), tin: hm, tout: '', created: t, updated: t, deleted: '' };
    await api('/values/' + encodeURIComponent(q(T.punch[0], 'A1')) + ':append?valueInputOption=RAW&insertDataOption=OVERWRITE', { method: 'POST', body: JSON.stringify({ values: [line(r)] }) });
  } else if (b.do === 'out' && r && !r.tout) { Object.assign(r, { tout: hm, updated: t }); await putRange(T.punch[0], 'A' + r._n + ':' + L(B.punch.width - 1) + r._n, [line(r)]); }
  const last = rows.sort(by)[0] || live(B.attendance.rows).filter(x => x.workerId === w.id).sort((x, y) => x.date < y.date ? 1 : -1)[0];
  return { n: txt(w.name.replace(/\s*[0-9a-f]{8}-[0-9a-f-]{20,}$/, ''), 60), d, now: hm, i: r ? r.tin : '', o: r ? r.tout : '', at: r ? r.projectName : '', p: last ? last.projectId : '', sites: r ? [] : sites.map(p => ({ id: p.id, n: txt(full(B, p), 60) })) };
}
const DO = { hkey, load: async () => give(await book()), save, pics, pic, slip, slippdf: slipPdf, report, partner, card, cards };
module.exports = { punch, open, openPdf, date, run: async b => { try { return Object.prototype.hasOwnProperty.call(DO, b.do) ? await DO[b.do](b) : { code: 400, err: 'bad' }; } catch (e) { if (e.message === 'columns') return { code: 502, err: 'columns' }; if (/^days (403|404)/.test(e.message)) return { code: 502, err: 'share' }; throw e; } } };
