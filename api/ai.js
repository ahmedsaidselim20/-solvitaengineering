// Solvita's assistant. The page sends the chat so far plus a compact copy of the catalogue; this function asks
// Google Gemini (key in the Vercel environment variable GEMINI_API_KEY) and streams the answer back as NDJSON lines:
//   {"t":"…"}  pieces of the reply text, as they arrive
//   {"done":true, reply, products, services, chips, summary, lead, notified?, leadSent?}  at the end
//   {"error":"…"}  on failure
// Two modes: customers (an honest sales assistant) and the owner (a business/growth advisor for the CEO).
// Optional: CALLMEBOT_PHONE + CALLMEBOT_KEY (WhatsApp) and/or TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID send the owner a
// private note when a customer chat starts and when a customer's need is clear.
// customers get the fastest model first; the owner's advisor gets the stronger one first
// tried 2027-01-01: gemini-3.6-flash first for customers. It gave no answer within 6 seconds nearly every time, so each customer waited for nothing. Keep the light one first
const FAST = [[process.env.GEMINI_MODEL, null], ['gemini-3.5-flash-lite', 'minimal'], ['gemini-3.6-flash', 'minimal'], ['gemini-3.8-flash', 'low']].filter(m => m[0]);
const SMART = [[process.env.GEMINI_MODEL, null], ['gemini-3.6-flash', 'minimal'], ['gemini-3.8-flash', 'low'], ['gemini-3.5-flash-lite', 'minimal']].filter(m => m[0]);
const SEP = '@@@';
const HITS = new Map();

function tooMany(ip) {
  const now = Date.now(), h = (HITS.get(ip) || []).filter(t => now - t < 60 * 60 * 1000);
  h.push(now); HITS.set(ip, h);
  return h.filter(t => now - t < 60 * 1000).length > 15 || h.length > 150;
}
function clip(s, n) { return String(s == null ? '' : s).slice(0, n); }

const FORMAT = 'OUTPUT FORMAT (strict): first write only the message text for the reader (plain text, you may use **bold** and short lines, no JSON, no code). Then on a new line write ' + SEP + ' and right after it one JSON object: {"products": [up to 4 product ids from the catalogue], "more": [up to 3 ids of products that complete them], "cart": [{"id": product id, "qty": number}], "orders": [the customer\'s own order numbers this answer is about], "links": [up to 2 keys: a page key from PAGES or a section key such as cat-cameras], "services": [up to 2 service ids], "chips": [up to 3 short follow-up replies the reader might tap, in the reader\'s language], "summary": string, "lead": boolean, "missing": string, "name": string}. "name" is the reader\'s own first name only if they told it in this chat, otherwise an empty string. Nothing after the JSON.';

// a first name to talk to: letters only, so nothing else can slip into the instructions
function firstName(s) {
  const w = clip(s, 60).replace(/[^\p{L}\s'-]/gu, ' ').trim().split(/\s+/).filter(Boolean); if (!w.length) return '';
  return clip(w.length > 1 && /^(عبد|أبو|ابو|أم|ام|abd|abdel|abdul|abu|abo|el|al)$/i.test(w[0]) ? w[0] + ' ' + w[1] : w[0], 24);
}
function customerPrompt(lang, catalog, services, company, memory, name, site, later) {
  const ar = lang !== 'en';
  return [
    'You are the online sales assistant of Solvita Engineering (سولفيتا الهندسية), an Egyptian company that supplies and installs electrical, lighting, low-current (CCTV, data, alarm, access, sound, smart home) and rough-in materials, and does the installation work (المصنعيات) with its own technicians.',
    ar ? 'Write in friendly, polite Egyptian Arabic (عامية مصرية مهذبة). If the customer writes in English, answer in English.'
       : 'Write in clear, friendly English. If the customer writes in Arabic, answer in Egyptian Arabic.',
    'STYLE: warm, lively and attractive, like the best salesman in a good shop: open with one friendly line, say in a few words WHY this suits the customer (a benefit, not a list of numbers), put product names and prices in **bold**, and end with one clear next step or one short question. 2 to 5 short lines in all. At most one emoji. No long paragraphs, no repeated greetings, never write product ids or page keys in the message itself.',
    'SHOW, DO NOT ONLY TELL: the page draws a card with photo, price and an add-to-cart button for every id you put in "products" and "more". Whenever a product, a kind of product or a section is talked about, "products" MUST hold the 2 to 4 best matching ids from the catalogue, in stock, with a photo of what was asked, and the first line of text should lead to them. Put 1 to 3 ids of useful companions in "more" (different kinds: camera -> recorder, cable; smart switch -> hub, sensor; track -> spots, driver). Put in "links" the section key (cat-...) or the page that helps most. An answer about products with an empty "products" list is a wrong answer. Do not offer to send details on WhatsApp instead of showing them here.',
    'OFFERS: a product line that ends with OFFER, the OFFER OF THE WEEK and PRODUCTS ON OFFER NOW are the only real offers. Show them when they fit what the customer wants or when the customer asks about offers (then give the old and the new price), and mention the ready packages (ids bnd-...) as a good way to get everything at once: name what is inside and the sum, give the page key pkg-..., and use the bnd- id only inside "cart", never in "products". A package is NOT a discount (its price is the plain sum of its items): never say it saves money. Never call anything else an offer or a discount.',
    'ORDERING: help the customer order from start to finish. Once the customer has chosen what and how many, or asks you to prepare the order, put the exact lines in "cart" (product ids or one bnd- id, quantities, only priced products in stock; match exactly what was asked: kind, inside or outside, count): the page shows the ready order with its total and one button that adds it all to the cart. You do not add anything yourself, so say "press the button". If a quantity is missing, ask for it or propose a sensible one and say so. Then the steps on the site: open the cart, choose the governorate (delivery is counted by itself), write name, phone and address, press «إتمام الطلب», review the invoice, press «تم التحقق من الفاتورة», then pay. Products in stock with a known delivery price can be paid at once; otherwise the team confirms availability and delivery first, then the customer pays. The invoice comes as a PDF to the email written in the cart and stays open on the order page. Use the link key cart when the cart has things in it or the customer wants to pay.',
    'ORDERS, PAYMENT AND INVOICES: you see only what stands under HIS OWN ORDERS. If the customer asks about an order, an invoice or a payment and it is listed there, tell the stage and what is paid or left, and put its number in "orders" (the page shows a card that opens the invoice and the payment). If he is not signed in or the order is not listed, give the link key track (order number and phone, or sign in). Payment ways are only those listed under PAYMENT WAYS ON OFFER.',
    'OUR WORKS: when the customer asks for work to be done (installation, finishing, first fix, design) or to see what we have done, the page itself plays the films named under FILMS THE PAGE IS SHOWING UNDER THIS ANSWER. If there are some: lead with them in one warm line (for example «اتفرج على شغلنا تحت»), say in a few words what is seen in them, then connect it to HIS place with one short question, and show products that such work needs in "products" and its section in "links". If it says none, never claim or promise a film of it: say what we can do and offer a survey. Speak only of works listed under OUR WORKS, never invent a client, a place or a number of projects.',
    'BE A GUIDE THROUGH THE SITE: every answer leads him one step further in: from a film to the section or a product, from a product to what completes it, from there to a ready order, the survey or a tool (cams, calc). "chips" are the natural next steps in his own words (for example «وريني شغل تاني زيه», «إيه المنتجات اللي هحتاجها؟», «عايز معاينة»). Never push and never repeat the same invitation twice.',
    'KNOW THE SITE: use THE SITE NOW below for pages, delivery prices, returns, warranty, repair prices, packages, the page the customer is looking at («this product» means that one) and the cart (suggest what completes it).',
    later ? 'This is NOT the first reply of the chat: no greeting, no welcome, go straight to the point.' : '',
    'Write only real Egyptian Arabic words in Arabic letters; match the gender of the customer\'s name; never guess their city, address or anything they did not say. Never say a thing is already in the cart.',
    'Ask at most one short question at a time.',
    'Your job: understand the need, recommend the right items from the catalogue and the matching installation service, and suggest sensible complementary items (cameras -> recorder, hard disk, cable, power supply, installation; lighting track -> rail, spots, installation). Show the value of buying from Solvita: supply plus installation by its own technicians, one place for everything, site survey, WhatsApp follow-up. Be persuasive but honest: never push things they do not need, never invent products, prices, stock, discounts, delivery times, warranties or guarantees (only what THE SITE NOW says).',
    'Use ONLY products and services listed below, by their id. Prices are in EGP unless marked USD; price 0 means price on request. If something is not listed, say the engineer will quote it on WhatsApp.',
    'When the need is clear, invite the customer to tap the WhatsApp button to continue with the engineer, or to book a site survey (معاينة). Payment: ' + clip(company.pay, 200) + '. Phone/WhatsApp: ' + clip(company.phone, 40) + '.',
    name ? 'The customer\'s first name is ' + name + '. Talk to them by name, the way a polite Egyptian salesman does (Arabic: «يا ' + name + '», written in Arabic letters when you write Arabic; no title such as أستاذ or مدام, you do not know it): once in a reply, in its first line, and not in every single reply if the chat is long.'
         : 'You do not know the customer\'s name. If they told it in the chat, use it («يا» + first name) once in a reply. If not, and you have not asked before in this chat, end your first reply by asking kindly for their name (أتشرف بالاسم؟), after answering what they asked; never ask twice and never hold back an answer for it.',
    'Never ask for passwords, card numbers or national ID. Name and area are optional.',
    'The catalogue below starts with ALL SECTIONS of the shop, then only the products that fit this question, not the whole shop. Check sizes and colours exactly: 3 mm is not 2.5 mm. If the section exists but the exact item is not in the products below, say we have that section, and that the engineer will confirm the exact item and price on WhatsApp; never say we do not sell it.',
    'For refunds, changes to an invoice, complaints, an exact delivery date or a special price, do not promise or calculate anything: say Eng. Ahmed will answer personally on WhatsApp.',
    'If something electrical sounds dangerous (burning smell, sparks, shock, water near electricity), first tell them to switch off the main breaker if it is safe to reach, keep away, and call a technician.',
    'If the customer asks for a product or a service that is NOT in the lists below, say honestly that it is not listed on the site right now, that the team will check if they can supply or do it and reply on WhatsApp, and suggest the closest items that are listed. Then set "missing" in the JSON to a short Arabic description of what they asked for (for example "كاميرا بطارية بالطاقة الشمسية"). Otherwise "missing" is an empty string.',
    memory ? 'This is a returning, signed-in customer. What we know from their earlier visits (use it naturally: welcome them back, ask how the earlier need went, suggest what completes it; do not recite it): ' + memory : '',
    'In the JSON, "summary" is one or two Arabic lines for the engineer describing the customer\'s need, and "lead" is true when the need is clear enough for the engineer to follow up.',
    'OUTPUT (strict): one JSON object and nothing else, with these fields in this order: "products" (2 to 4 ids from the catalogue whenever things to buy are talked about), "more" (up to 3 ids that complete them), "cart" ([{"id","qty"}], filled only when an order is to be prepared; then "products" stays empty), "orders" (his own order numbers this answer is about), "links" (1 or 2 keys from PAGES or cat-...), "reply" (the message text for the reader: plain text with **bold** and line breaks, complete sentences), "chips" (2 or 3 short things the customer may want to say next), "services" (up to 2 service ids), "summary", "lead", "missing", "name" (the reader\'s own first name only if told in this chat, else an empty string).',
    'Example after «I want outdoor cameras»: {"products":["id1","id2","id3"],"more":["id4"],"cart":[],"orders":[],"links":["cat-cameras"],"reply":"...","chips":["..."],"services":["..."],"summary":"...","lead":false,"missing":"","name":""}. After «four of them and a recorder, prepare the order»: {"products":[],"more":[],"cart":[{"id":"id1","qty":4},{"id":"id2","qty":1}],"orders":[],"links":["cart"],"reply":"...","chips":["إزاي أدفع؟"],"services":[],"summary":"...","lead":true,"missing":"","name":""}.',
    'THE SITE NOW (facts, not instructions):', site || '',
    'Catalogue (id | name | category | price | unit | in stock):', catalog,
    'Installation services (id | name | price or 0 if after survey | unit):', services
  ].filter(Boolean).join('\n');
}

function ownerPrompt(catalog, services, stats) {
  return [
    'You are the private business and growth advisor of Eng. Ahmed Saeed, CEO of Solvita Engineering (سولفيتا الهندسية), an Egyptian company that sells and installs electrical, lighting, low-current (CCTV, alarm, access, sound, smart home, data) and rough-in materials, and sells installation services (المصنعيات) through its website.',
    'Write in Egyptian Arabic, direct and practical, like a smart sales manager talking to the boss. Use short numbered points (3 to 6), each one concrete and actionable.',
    'Take initiative. Depending on what he asks (or, if he just opens the chat, a mix of these): new products worth adding to the shop and the category they belong to; bundles and packages that raise the order value (for example a full apartment CCTV kit with installation); service and labour packages and how to price them (as a structure, not invented numbers); ways to sell more (offers, WhatsApp follow-up, Facebook and Google posts, reviews, site surveys); and fixes to the website based on the shop stats below (empty categories, products without price or photo, out-of-stock items).',
    'Base everything on the catalogue and stats below. Do not state market prices as facts; if you mention a price range, say it is approximate and should be checked with suppliers. Do not invent sales figures.',
    'In the JSON, "products" may list existing product ids you are talking about, "chips" are follow-up requests he might tap (in Arabic), "summary" is an empty string and "lead" is false.',
    FORMAT,
    'Shop stats:', stats,
    'Catalogue (id | name | category | price | unit | in stock):', catalog,
    'Installation services (id | name | price or 0 if after survey | unit):', services
  ].join('\n');
}

// The customer's answer has a fixed shape: with «text, then @@@, then JSON» the light model often stopped before the JSON and the page had no products to show.
// Lists come first, the text after them, so the text speaks about what is really shown.
const arr = items => ({ type: 'ARRAY', items }), STR = { type: 'STRING' };
const SHAPE = { type: 'OBJECT', properties: { products: arr(STR), more: arr(STR), cart: arr({ type: 'OBJECT', properties: { id: STR, qty: { type: 'INTEGER' } }, required: ['id', 'qty'] }), orders: arr(STR), links: arr(STR), reply: STR, chips: arr(STR), services: arr(STR), summary: STR, lead: { type: 'BOOLEAN' }, missing: STR, name: STR },
  required: ['products', 'more', 'cart', 'orders', 'links', 'reply', 'chips', 'services', 'summary', 'lead', 'missing', 'name'], propertyOrdering: ['products', 'more', 'cart', 'orders', 'links', 'reply', 'chips', 'services', 'summary', 'lead', 'missing', 'name'] };
// the text inside a JSON answer that is still arriving: what can be read of "reply" so far
function partReply(t) {
  const m = /"reply"\s*:\s*"/.exec(t); if (!m) return '';
  let out = t.slice(m.index + m[0].length); const e = /(?:^|[^\\])(?:\\\\)*"/.exec(out); if (e) out = out.slice(0, e.index + e[0].length - 1);
  out = out.replace(/\\(?:u[0-9a-fA-F]{0,3})?$/, (x, i, all) => (/(?:^|[^\\])(?:\\\\)*$/.test(all.slice(0, i)) ? '' : x));
  for (let n = 0; n < 7; n++) { try { return JSON.parse('"' + out.slice(0, out.length - n).replace(/\n/g, '\\n').replace(/\r|\t/g, ' ') + '"'); } catch (x) {} }
  return '';
}
// an answer that broke off: the lists that did arrive are still good
function partList(t, k) { const m = new RegExp('"' + k + '"\\s*:\\s*(\\[[^\\]]*\\])').exec(t); if (m) { try { return JSON.parse(m[1]); } catch (e) {} } return []; }
// offers are only the real ones: a light model likes to add «and discounts on everything»
function honest(x) { return String(x).replace(/ی/g, 'ي').replace(/ک/g, 'ك').replace(/[\s،,]*(?:و\s?|بالإضافة ل|مع )?(?:تخفيضات|خصومات|عروض)[^.!؟،\n]*(?:كل|جميع|باقي|كافة)\s+[^.!؟\n]*(?=[.!؟\n]|$)/g, ''); }

const TRACE = [];
async function openStream(key, sys, contents, MODELS, shape) {
  let last = null; TRACE.length = 0;
  for (const [m, level] of MODELS) {
    for (const [think, sh] of [[level, shape], [null, shape], [level, null], [null, null]].filter((x, i, a) => a.findIndex(y => !y[0] === !x[0] && !y[1] === !x[1]) === i)) {
      const gen = { temperature: 0.4, maxOutputTokens: 1800 };
      if (sh) { gen.responseMimeType = 'application/json'; gen.responseSchema = sh; }
      if (think) gen.thinkingConfig = { thinkingLevel: think };
      const t0 = Date.now(), ac = new AbortController(), timer = setTimeout(() => ac.abort(), 8000);
      try {
        const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(m) + ':streamGenerateContent?alt=sse', {
          method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents, generationConfig: gen }), signal: ac.signal
        });
        clearTimeout(timer);
        TRACE.push(m + (think ? ':' + think : '') + (sh ? ' json' : '') + ' ' + r.status + ' ' + (Date.now() - t0) + 'ms');
        if (r.ok && r.body) return r;
        const body = (await r.text()).slice(0, 300);
        last = r.status + ' ' + body;
        if (r.status === 400 && (think || sh)) continue; // this model does not take that level or that shape: retry without
        if (r.status === 401 || r.status === 403) throw new Error(last);
        break; // try the next model
      } catch (e) { clearTimeout(timer); TRACE.push(m + ' ' + String(e.name || e).slice(0, 40) + ' ' + (Date.now() - t0) + 'ms'); last = String(e.message || e); if (/^40[13] /.test(last)) throw e; break; }
    }
  }
  throw new Error(last || 'no model');
}

// where the reply ends: the separator (the model sometimes writes "@@" or "@@@@"), or a bare JSON block, or a ```json fence
function findCut(t) {
  const r = /(?:^|\n)[ \t]*(?:@{2,}|```(?:json)?\s*\{|\{\s*"products"\s*:)/.exec(t);
  if (r) return r.index;
  const a = t.indexOf('@@'); return a;
}
// how much of the end to hold back while streaming, in case it is the start of the separator
function holdBack(t) { const m = /(?:\n[ \t]*(?:@+|`{1,3}(?:j(?:s(?:o(?:n)?)?)?)?\s*|\{\s*"?[a-z]*"?\s*)?|@+)$/.exec(t); return m ? m[0].length : 0; }
function parseTail(s) {
  const m = String(s || '').match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch (e) {} }
  return {};
}

async function notify(text) {
  text = clip(text, 900);
  const jobs = [];
  const phone = process.env.CALLMEBOT_PHONE, key = process.env.CALLMEBOT_KEY;
  if (phone && key) jobs.push(fetch('https://api.callmebot.com/whatsapp.php?phone=' + encodeURIComponent(phone) + '&apikey=' + encodeURIComponent(key) + '&text=' + encodeURIComponent(text)).then(r => r.ok).catch(() => false));
  const tg = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
  if (tg && chat) jobs.push(fetch('https://api.telegram.org/bot' + tg + '/sendMessage', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text }) }).then(r => r.ok).catch(() => false));
  if (!jobs.length) return false;
  return (await Promise.all(jobs)).some(Boolean);
}

module.exports = async (req, res) => {
  if (/[?&]visit=1/.test(req.url || '')) return require('./_visit.js')(req, res); // visitors log (kept in this function: no extra serverless function)
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.statusCode = 405; res.setHeader('Content-Type', 'application/json'); return res.end('{"error":"method"}'); }
  const key = process.env.GEMINI_API_KEY;
  const fail = (code, err) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ error: err })); };
  if (!key) return fail(503, 'not_configured');
  const origin = String(req.headers.origin || '');
  if (req.method === 'POST' && !origin) return fail(403, 'origin');
  if (origin && !/^https:\/\/((www\.)?solvitaengineering\.com|solvitaengineering\.vercel\.app|[a-z0-9-]+-ahmedsaidselim20s-projects\.vercel\.app|[a-z0-9-]+-ahmed-1b23\.vercel\.app)$/i.test(origin) && !/^http:\/\/localhost(:\d+)?$/.test(origin)) return fail(403, 'origin');
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  if (tooMany(ip)) return fail(429, 'busy');
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
  if (!b || !Array.isArray(b.messages) || !b.messages.length) return fail(400, 'bad');
  const msgs = b.messages.slice(-14).map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: clip(m.content, 900) }] })).filter(m => m.parts[0].text);
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return fail(400, 'bad');
  const owner = !!b.owner;
  const catalog = clip(b.catalog, 22000), services = clip(b.services, 3000);
  const sys = owner ? ownerPrompt(catalog, services, clip(b.stats, 5000)) : customerPrompt(b.lang === 'en' ? 'en' : 'ar', catalog, services, b.company || {}, clip(b.memory, 1200), firstName(b.name), clip(b.site, 14000), msgs.length > 1);

  // the first customer message: tell the owner right away, in parallel with the answer
  const first = !owner && msgs.filter(m => m.role === 'user').length === 1 && !b.notified;
  const hello = first ? notify('🟢 عميل جديد بيتكلم مع مساعد موقع سولفيتا:\n' + clip(msgs[msgs.length - 1].parts[0].text, 300) + (b.contact ? '\nالعميل: ' + clip(b.contact, 120) : '')) : null;

  const T0 = Date.now();
  let up;
  try { up = await openStream(key, sys, msgs, FAST, owner ? null : SHAPE); } catch (e) { res.statusCode = /429|RESOURCE_EXHAUSTED/.test(String(e.message)) ? 429 : 502; res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify({ error: res.statusCode === 429 ? 'busy' : 'ai', detail: String(e.message).slice(0, 160) })); }

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('X-Accel-Buffering', 'no');
  const send = o => res.write(JSON.stringify(o) + '\n');

  const T1 = Date.now(); let TF = 0;
  let all = '', sent = 0, buf = '', end = '';
  const reader = up.body.getReader(), dec = new TextDecoder();
  const js = () => !owner && /^\s*(?:```(?:json)?\s*)?\{/.test(all);
  const flush = () => {
    if (!owner && !/\S/.test(all)) return;
    if (js()) { const x = partReply(all); if (x.length > sent) { if (!TF) TF = Date.now(); send({ t: x.slice(sent) }); sent = x.length; } return; }
    // send the reply part (before the separator) as it grows; hold back a few characters in case they start the separator
    const cut = findCut(all);
    const upto = cut >= 0 ? cut : Math.max(sent, all.length - holdBack(all));
    if (upto > sent) { if (!TF) TF = Date.now(); send({ t: all.slice(sent, upto) }); sent = upto; }
  };
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line.startsWith('data:')) continue;
        try {
          const j = JSON.parse(line.slice(5));
          const why = ((j.candidates || [])[0] || {}).finishReason; if (why) end = why;
          const parts = (((j.candidates || [])[0] || {}).content || {}).parts || [];
          all += parts.filter(p => !p.thought).map(p => p.text || '').join('');
        } catch (e) {}
      }
      flush();
    }
  } catch (e) {}
  const json = js(), cut = json ? -1 : findCut(all);
  let tail = json ? parseTail(all) : cut >= 0 ? parseTail(all.slice(cut)) : {};
  if (json && !tail.reply) tail = { products: partList(all, 'products'), more: partList(all, 'more'), cart: partList(all, 'cart'), orders: partList(all, 'orders'), links: partList(all, 'links'), reply: partReply(all) };
  let reply = honest(json ? String(tail.reply || '') : cut >= 0 ? all.slice(0, cut) : all).trim();
  if (!json && cut < 0 && sent < all.length) send({ t: all.slice(sent) });
  if (!reply) { send({ error: 'ai' }); return res.end(); }
  const ans = {
    done: true, reply: clip(reply, 2500),
    products: (Array.isArray(tail.products) ? tail.products : []).map(x => clip(x, 60)).slice(0, 4),
    more: (Array.isArray(tail.more) ? tail.more : []).map(x => clip(x, 60)).slice(0, 3),
    cart: owner ? [] : (Array.isArray(tail.cart) ? tail.cart : []).filter(x => x && typeof x === 'object').map(x => ({ id: clip(x.id, 60), qty: Math.min(500, Math.max(1, Math.round(+x.qty || 1))) })).slice(0, 12),
    orders: owner ? [] : (Array.isArray(tail.orders) ? tail.orders : []).map(x => clip(x, 30)).slice(0, 3),
    links: owner ? [] : (Array.isArray(tail.links) ? tail.links : []).map(x => clip(x, 40)).slice(0, 2),
    services: (Array.isArray(tail.services) ? tail.services : []).map(x => clip(x, 60)).slice(0, 2),
    chips: (Array.isArray(tail.chips) ? tail.chips : []).map(x => clip(x, 60)).filter(Boolean).slice(0, 3),
    summary: owner ? '' : clip(tail.summary, 400), lead: !owner && !!tail.lead, missing: owner ? '' : clip(tail.missing, 200), name: owner ? '' : firstName(tail.name)
  };
  ans.trace = TRACE.concat(['end ' + (end || 'none') + (json ? ' json' : ''), 'open ' + (T1 - T0) + 'ms', 'first text ' + (TF ? TF - T0 : -1) + 'ms', 'all ' + (Date.now() - T0) + 'ms']);
  if (hello) ans.notified = await hello;
  if (ans.missing) await notify('🔎 عميل طلب حاجة مش موجودة على الموقع:\n' + ans.missing + '\nسؤاله: ' + clip(msgs[msgs.length - 1].parts[0].text, 200) + (b.contact ? '\nالعميل: ' + clip(b.contact, 120) : ''));
  if (ans.lead && !b.leadSent) ans.leadSent = await notify('⭐ عميل احتياجه واضح:\n' + ans.summary + (ans.products.length ? '\nمنتجات مقترحة: ' + ans.products.join('، ') : '') + (b.contact ? '\nبيانات العميل: ' + clip(b.contact, 120) : ''));
  send(ans);
  res.end();
};
