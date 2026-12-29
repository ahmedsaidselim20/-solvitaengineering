// Oxford-style dictionary entry for the English app (/english): /api/dict?w=<english word>
// Asks Google Gemini (GEMINI_API_KEY, the same key the site already uses) for a JSON entry: the base word (lemma),
// IPA, all verb forms, plural / comparative forms, the word family (noun, verb, adjective, adverb...), meanings with
// Egyptian-Arabic translations and short examples. The entry for a word never changes, so the CDN keeps it for a year:
// each word costs one Gemini call, ever. Runs on this site only: no Claude needed.
const MODELS = [[process.env.GEMINI_MODEL, null], ['gemini-3.5-flash-lite', 'minimal'], ['gemini-3.6-flash', 'minimal'], ['gemini-3.8-flash', 'low']].filter(m => m[0]);

async function ask(key, prompt) {
  let last = '';
  for (const [m, think] of MODELS) {
    for (const t of [think, null]) {
      const gen = { temperature: 0.1, maxOutputTokens: 1800, responseMimeType: 'application/json' };
      if (t) gen.thinkingConfig = { thinkingLevel: t };
      const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 20000);
      try {
        const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + m + ':generateContent', { method: 'POST', signal: ac.signal, headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: gen }) });
        clearTimeout(timer);
        if (!r.ok) { const b = await r.text(); last = r.status + ' ' + b.slice(0, 200); if (r.status === 429) continue; if (r.status === 400 && t && /thinking/i.test(b)) continue; break; }
        const j = await r.json(), s = ((((j.candidates || [])[0] || {}).content || {}).parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
        if (s) return s;
      } catch (e) { clearTimeout(timer); last = String(e.name || e); break; }
    }
  }
  throw new Error(last || 'no model');
}

const S = (x, n) => String(x == null ? '' : x).replace(/[<>]/g, '').trim().slice(0, n || 200);

module.exports = async (req, res) => {
  const net = require('./_net.js'); if (net.many('dict' + net.ipOf(req), 60)) { res.setHeader('Cache-Control', 'no-store'); res.status(429).json({ error: 'busy' }); return; }
  const w = String((req.query && req.query.w) || '').trim().toLowerCase().replace(/[^a-z' -]/g, '').slice(0, 40);
  if (!w) { res.status(400).json({ error: 'w' }); return; }
  const key = process.env.GEMINI_API_KEY;
  if (!key) { res.status(503).json({ error: 'not_configured' }); return; }
  const prompt = [
    'You are an English learner\'s dictionary like the Oxford Learner\'s Dictionary, for an Egyptian learner (level A2-B1).',
    'Word: "' + w + '". If it is an inflected form (went, built, houses, better, making), give the entry of its base word (lemma) and say so.',
    'Reply with JSON only, exactly this shape (leave a field empty or [] when it does not apply):',
    '{"word": base word, (ipa_us/ipa_uk are for the base word) "from": "" or a note in Egyptian Arabic like "ماضي الفعل go" when the input was an inflected form,',
    ' "ipa_us": "/.../", "ipa_uk": "/.../", "pos": ["verb","noun",...],',
    ' "verb": {"base":"","third":"(he/she/it form)","past":"","pp":"(past participle)","ing":"","irregular":true|false},',
    ' "noun": {"singular":"","plural":""}, "adj": {"comparative":"","superlative":""},',
    ' "family": [{"word":"","pos":"noun|verb|adjective|adverb|...","ar":"short Egyptian Arabic meaning"}] (the word family: up to 10 real, common derived words, like Oxford\'s word family box; include the base word itself first),',
    ' "senses": [{"pos":"","ar":"Egyptian Arabic meaning","en":"short simple English definition","ex":"short natural example sentence","ex_ar":"its Egyptian Arabic translation"}] (2 to 5 most common senses),',
    ' "phrases": [{"en":"common collocation or phrasal verb","ar":""}] (up to 5)}',
    'Use correct, standard English. Arabic must be natural Egyptian Arabic (عامية مصرية) for meanings and examples.'
  ].join('\n');
  try {
    const o = JSON.parse((await ask(key, prompt)).replace(/^```json|```$/g, ''));
    const v = o.verb || {}, n = o.noun || {}, a = o.adj || {};
    const out = {
      word: S(o.word, 40) || w, from: S(o.from, 80), ipa_us: S(o.ipa_us, 40), ipa_uk: S(o.ipa_uk, 40),
      pos: (o.pos || []).map(x => S(x, 20)).slice(0, 6),
      verb: v.base ? { base: S(v.base, 40), third: S(v.third, 40), past: S(v.past, 40), pp: S(v.pp, 40), ing: S(v.ing, 40), irregular: !!v.irregular } : null,
      noun: n.plural ? { singular: S(n.singular, 40), plural: S(n.plural, 40) } : null,
      adj: a.comparative ? { comparative: S(a.comparative, 40), superlative: S(a.superlative, 40) } : null,
      family: (o.family || []).slice(0, 10).map(f => ({ word: S(f.word, 40), pos: S(f.pos, 20), ar: S(f.ar, 60) })).filter(f => f.word),
      senses: (o.senses || []).slice(0, 5).map(s => ({ pos: S(s.pos, 20), ar: S(s.ar, 80), en: S(s.en, 160), ex: S(s.ex, 160), ex_ar: S(s.ex_ar, 160) })),
      phrases: (o.phrases || []).slice(0, 5).map(p => ({ en: S(p.en, 60), ar: S(p.ar, 80) })).filter(p => p.en),
      engine: 'Gemini'
    };
    res.setHeader('Cache-Control', 'public, s-maxage=31536000, max-age=604800');
    res.status(200).json(out);
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'unavailable', detail: String(e.message || e).slice(0, 200) });
  }
};
