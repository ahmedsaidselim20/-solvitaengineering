// The assistant's answers without Google: a made-up Gemini stream, cut into small pieces, goes through the real api/ai.js.
process.env.GEMINI_API_KEY = 'x'; delete process.env.GEMINI_MODEL;
const ai = require('../api/ai.js'), assert = require('assert');
function gem(text, o = {}) {
  const enc = new TextEncoder(), lines = []; for (let i = 0; i < text.length; i += 7) lines.push('data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text: text.slice(i, i + 7) }] } }] }) + '\r\n\r\n');
  const b = enc.encode(lines.join('')); let i = 0;
  return { ok: !o.status, status: o.status || 200, text: async () => o.body || '', body: new ReadableStream({ pull(c) { if (i >= b.length) return c.close(); c.enqueue(b.slice(i, i += 31)); } }) };
}
let calls; async function run(plan, body) {
  calls = []; global.fetch = async (u, x) => { calls.push([u.split('/models/')[1].split(':')[0], JSON.parse(x.body).generationConfig]); return plan[Math.min(calls.length, plan.length) - 1]; };
  let out = ''; const res = { statusCode: 200, setHeader() {}, write(x) { out += x; }, end(x) { if (x) out += x; } };
  await ai({ method: 'POST', url: '/api/ai', headers: { origin: 'https://www.solvitaengineering.com', 'x-forwarded-for': String(Math.random()) }, body: Object.assign({ messages: [{ role: 'user', content: 'x' }], notified: true, leadSent: true }, body) }, res);
  const l = out.trim().split('\n').map(x => JSON.parse(x)); return { live: l.filter(x => x.t).map(x => x.t).join(''), end: l[l.length - 1] };
}
(async () => {
  const reply = 'منوّر يا أحمد 🏠\nده **"قفل"** بـ 7,200 \\ تمام؟', A = JSON.stringify({ products: ['a', 'b'], more: ['c'], cart: [{ id: 'a', qty: 4 }], orders: [], links: ['cart'], reply, chips: ['x'], services: [], summary: 's', lead: true, missing: '', name: 'منى' });
  let r = await run([gem(A)], {}); assert.equal(r.live, reply); assert.equal(r.end.reply, reply); assert.deepEqual(r.end.products, ['a', 'b']); assert.deepEqual(r.end.cart, [{ id: 'a', qty: 4 }]); assert.equal(r.end.name, 'منى'); assert(calls[0][1].responseSchema);
  r = await run([gem(JSON.stringify(JSON.parse(A), null, 2))], {}); assert.equal(r.live, reply);
  r = await run([gem(A.replace(/[^\x00-\x7f]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')))], {}); assert.equal(r.end.reply, reply); assert.equal(r.live, reply);
  r = await run([gem(A.slice(0, A.indexOf('تمام')))], {}); assert.deepEqual(r.end.products, ['a', 'b']); assert(r.end.reply.startsWith('منوّر يا أحمد')); // broke off: lists stay
  r = await run([gem('', { status: 400, body: 'schema' }), gem('', { status: 400, body: 'schema' }), gem('أهلا\n@@@{"products":["z"]}')], {}); assert.equal(r.end.reply, 'أهلا'); assert.deepEqual(r.end.products, ['z']); assert(!calls[2][1].responseSchema);
  r = await run([gem('1. نقطة\n@@@{"products":["z"],"chips":["c"]}')], { owner: true }); assert.equal(r.end.reply, '1. نقطة'); assert.equal(r.live.trim(), '1. نقطة'); assert(!calls[0][1].responseSchema);
  r = await run([gem(JSON.stringify({ products: [], reply: 'القفل بـ 7200 بدل 8200، وتخفيضات مميزة على كل منتجاتنا. تحبه؟' }))], {}); assert.equal(r.end.reply, 'القفل بـ 7200 بدل 8200. تحبه؟');
  console.log('OK ai');
})().catch(e => { console.error(e); process.exit(1); });
