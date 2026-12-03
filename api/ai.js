// Solvita's shop assistant. The page sends the chat so far plus a compact copy of the catalogue,
// this function asks Google Gemini (key in the Vercel environment variable GEMINI_API_KEY) and returns
// { reply, products, services, chips, summary, lead }.
// Optional: CALLMEBOT_PHONE + CALLMEBOT_KEY send the owner a WhatsApp note when a chat starts and when a
// customer's need is clear (free CallMeBot service, set up once from the owner's phone).
const MODELS = [process.env.GEMINI_MODEL, 'gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'].filter(Boolean);
const HITS = new Map();

function tooMany(ip) {
  const now = Date.now(), h = (HITS.get(ip) || []).filter(t => now - t < 60 * 60 * 1000);
  h.push(now); HITS.set(ip, h);
  return h.filter(t => now - t < 60 * 1000).length > 12 || h.length > 120;
}
function clip(s, n) { return String(s == null ? '' : s).slice(0, n); }

function systemPrompt(lang, catalog, services, company) {
  const ar = lang !== 'en';
  return [
    'You are the online sales and support assistant of Solvita Engineering (سولفيتا الهندسية), an Egyptian company that supplies and installs electrical, lighting, low-current (CCTV, data, alarm, access, sound, smart home) and rough-in materials, and does the installation work (المصنعيات) with its own technicians.',
    ar ? 'Answer in friendly, polite Egyptian Arabic (عامية مصرية مهذبة), short: 2 to 5 lines. If the customer writes in English, answer in English.'
       : 'Answer in clear, friendly English, short: 2 to 5 lines. If the customer writes in Arabic, answer in Egyptian Arabic.',
    'Your job: understand what the customer needs, ask one or two short questions when needed (type of place, size or number of rooms/points/cameras, indoor or outdoor, budget), then recommend the right items from the catalogue and the matching installation service, and suggest sensible complementary items (for example cameras -> recorder, hard disk, cable, power supply and installation; lighting track -> rail, spots, installation). Be honest: never push things they do not need, never invent products, prices, stock, discounts, delivery times or guarantees.',
    'Use ONLY products and services listed below, referenced by their id. Prices are in Egyptian pounds (EGP). A price of 0 means "price on request". If something is not in the list, say the team will quote it on WhatsApp.',
    'When the need is clear, invite the customer to continue with the engineer on WhatsApp or to book a site survey (معاينة). Payment: ' + clip(company.pay, 200) + '. Phone/WhatsApp: ' + clip(company.phone, 40) + '.',
    'Do not ask for passwords, card numbers or national ID. You may ask for the customer\'s name and area to help the engineer, but it is optional.',
    'Reply ONLY with a JSON object: {"reply": string, "products": [up to 4 product ids], "services": [up to 2 service ids], "chips": [up to 3 short suggested replies the customer might tap, in the customer\'s language], "summary": string (one or two lines for the engineer describing the customer\'s need, in Arabic), "lead": boolean (true when the need is clear enough for the engineer to follow up)}.',
    'Catalogue (id | name | category | price | unit | in stock):',
    catalog,
    'Installation services (id | name | price or 0 if after survey | unit):',
    services
  ].join('\n');
}

async function gemini(key, sys, contents) {
  let last = null;
  for (const m of MODELS) {
    try {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(m) + ':generateContent', {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents, generationConfig: { temperature: 0.6, maxOutputTokens: 900, responseMimeType: 'application/json' } })
      });
      if (!r.ok) { last = r.status + ' ' + (await r.text()).slice(0, 200); if (r.status === 400 || r.status === 401 || r.status === 403) break; continue; }
      const j = await r.json(), txt = (((j.candidates || [])[0] || {}).content || {}).parts;
      const s = (txt || []).map(p => p.text || '').join('');
      if (s) return s;
      last = 'empty';
    } catch (e) { last = String(e); }
  }
  throw new Error(last || 'no model');
}

function parse(s) {
  try { return JSON.parse(s); } catch (e) {}
  const m = String(s).match(/\{[\s\S]*\}/); if (m) { try { return JSON.parse(m[0]); } catch (e) {} }
  return { reply: String(s).slice(0, 1200) };
}

async function notify(text) {
  const phone = process.env.CALLMEBOT_PHONE, key = process.env.CALLMEBOT_KEY;
  if (!phone || !key) return false;
  try {
    const u = 'https://api.callmebot.com/whatsapp.php?phone=' + encodeURIComponent(phone) + '&apikey=' + encodeURIComponent(key) + '&text=' + encodeURIComponent(clip(text, 900));
    const r = await fetch(u); return r.ok;
  } catch (e) { return false; }
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') { res.statusCode = 405; return res.end('{"error":"method"}'); }
  const key = process.env.GEMINI_API_KEY;
  if (!key) { res.statusCode = 503; return res.end('{"error":"not_configured"}'); }
  const origin = String(req.headers.origin || '');
  if (origin && !/^https:\/\/(solvitaengineering\.vercel\.app|[a-z0-9-]+-ahmedsaidselim20s-projects\.vercel\.app)$/i.test(origin) && !/^http:\/\/localhost(:\d+)?$/.test(origin)) { res.statusCode = 403; return res.end('{"error":"origin"}'); }
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  if (tooMany(ip)) { res.statusCode = 429; return res.end('{"error":"busy"}'); }
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
  if (!b || !Array.isArray(b.messages) || !b.messages.length) { res.statusCode = 400; return res.end('{"error":"bad"}'); }
  const msgs = b.messages.slice(-14).map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: clip(m.content, 900) }] })).filter(m => m.parts[0].text);
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') { res.statusCode = 400; return res.end('{"error":"bad"}'); }
  const sys = systemPrompt(b.lang === 'en' ? 'en' : 'ar', clip(b.catalog, 16000), clip(b.services, 3000), b.company || {});
  try {
    const out = parse(await gemini(key, sys, msgs));
    const ans = {
      reply: clip(out.reply, 1500),
      products: (Array.isArray(out.products) ? out.products : []).map(x => clip(x, 60)).slice(0, 4),
      services: (Array.isArray(out.services) ? out.services : []).map(x => clip(x, 60)).slice(0, 2),
      chips: (Array.isArray(out.chips) ? out.chips : []).map(x => clip(x, 60)).filter(Boolean).slice(0, 3),
      summary: clip(out.summary, 400), lead: !!out.lead
    };
    // WhatsApp heads-up for the owner: once when a chat starts, once when the need is clear
    const first = msgs.filter(m => m.role === 'user').length === 1;
    if (first && !b.notified) ans.notified = await notify('🟢 عميل جديد بيتكلم مع مساعد موقع سولفيتا:\n' + clip(msgs[msgs.length - 1].parts[0].text, 300));
    if (ans.lead && !b.leadSent) ans.leadSent = await notify('⭐ عميل احتياجه واضح:\n' + ans.summary + (ans.products.length ? '\nمنتجات مقترحة: ' + ans.products.join('، ') : '') + (b.contact ? '\nبيانات العميل: ' + clip(b.contact, 120) : ''));
    res.end(JSON.stringify(ans));
  } catch (e) {
    res.statusCode = 502; res.end(JSON.stringify({ error: 'ai', detail: clip(e.message, 200) }));
  }
};
