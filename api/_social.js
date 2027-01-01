// «النشر على السوشيال» (Ahmed, 2027-01-01): photos and films he drops in one Drive folder go to his own pages with the company's logo, only after he writes «نعم» in the sheet.
// Private sheet, tab «النشر» (sheetId 90). The workflow `social` (tools/social.js) fetches the file, puts the logo on it and gives a public link; this file alone talks to Buffer.
// Key: «إعدادات خاصة» B10, never in chat or repo, never sent to the workflow. A row goes out once: its hidden column K says what was already sent.
const TAB = 'النشر', FOLDER = '15J04izzZzmSr0n3O6qWg3w6M1LmFov-t', API = 'https://api.buffer.com', MEDIA = 'https://raw.githubusercontent.com/ahmedsaidselim20/-solvitaengineering/';
const NET = [['facebook', 3, 'فيسبوك'], ['instagram', 4, 'انستجرام'], ['tiktok', 5, 'تيك توك']];
const S = v => String(v == null ? '' : v).trim(), yes = v => /^(نعم|ايوه|أيوه|yes|y|true|1|✓)$/i.test(S(v)), no = v => /^(لا|no|false|0)$/i.test(S(v));
const idOf = u => (/(?:\/d\/|[?&]id=)([\w-]{20,})/.exec(S(u)) || [])[1] || '';
const clip = (v, n) => S(v).replace(/[\u0000-\u0008\u000b-\u001f\u007f]+/g, ' ').slice(0, n);
const when = () => new Date().toLocaleString('en-GB', { timeZone: 'Africa/Cairo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).replace(',', '');
const state = v => { try { const s = JSON.parse(S(v) || '{}'); return s && typeof s === 'object' ? s : {}; } catch (e) { return {}; } };
module.exports = (orders, listFolder) => {
  const rng = r => '/values/' + encodeURIComponent(TAB + '!' + r);
  const rows = async () => ((await orders.api(rng('A2:K500'))).values || []).map((r, i) => ({ n: i + 2, name: S(r[0]), file: idOf(r[1]), text: clip(r[2], 2000), net: NET.filter(x => yes(r[x[1]])).map(x => x[0]), logo: !no(r[6]), go: yes(r[7]), st: state(r[10]), any: r.some(v => S(v)) }));
  const put = data => orders.api('/values:batchUpdate', { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data: data.map(d => ({ range: TAB + '!' + d[0], values: [[d[1]]] })) }) });
  const mark = (n, say, st) => put([['I' + n, say]].concat(st ? [['K' + n, JSON.stringify(st)]] : []));
  async function call(query, variables) {
    const k = S((((await orders.api('/values/' + encodeURIComponent('إعدادات خاصة!B10'))).values || [])[0] || [])[0]); if (!/^[\x21-\x7e]{20,600}$/.test(k)) throw new Error('nokey');
    const r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + k }, body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(45000) }), j = await r.json().catch(() => ({}));
    if (!r.ok || (j.errors && j.errors.length)) { const e = new Error('buffer ' + r.status); e.say = clip(((j.errors || [])[0] || {}).message, 160).split(k).join(''); throw e; } return j.data;
  }
  // his own pages at Buffer. With several pages of one kind only the one named Solvita is ever used: his other company's page must never get these posts
  async function channels() {
    const a = await call('query { account { organizations { id } } }'), out = {};
    for (const o of a.account.organizations) { const c = await call('query C($o: OrganizationId!) { channels(input: { organizationId: $o }) { id name displayName service isDisconnected isLocked } }', { o: o.id });
      NET.forEach(([s]) => { const l = c.channels.filter(x => x.service === s && !x.isDisconnected && !x.isLocked), own = l.filter(x => /solvita|سولفيتا/i.test(S(x.name) + ' ' + S(x.displayName))); if (own[0] && !out[s]) out[s] = own[0].id; }); }
    return out;
  }
  // new files of the folder become rows; rows with «نعم» that did not go out yet are handed to the workflow
  async function next() {
    let l = await rows(); const have = new Set(l.map(r => r.file)), fresh = (await listFolder(FOLDER)).filter(x => !x.folder && !have.has(x.id) && /\.(mp4|mov|m4v|webm|3gp|mkv|avi|jpe?g|png|webp|heic)$/i.test(x.name)).slice(0, 40);
    if (fresh.length) { const at = l.reduce((m, r) => r.any ? r.n : m, 1) + 1; await orders.api(rng('A' + at + ':K' + (at + fresh.length - 1)) + '?valueInputOption=RAW', { method: 'PUT', body: JSON.stringify({ values: fresh.map(x => [clip(x.name, 120), 'https://drive.google.com/file/d/' + x.id + '/view', '', 'نعم', 'لا', 'لا', 'نعم', '', 'مستني كلامك وكلمة «نعم» في «انشر»', '', '{}']) }) }); }
    const jobs = []; for (const r of l) { if (!r.go || !r.any || r.st.done || r.st.stop || jobs.length > 2) continue;
      if (!r.file) { await mark(r.n, 'لينك الملف مش مظبوط'); continue; } if (!r.net.length) { await mark(r.n, 'اختار مكان النشر: فيسبوك أو انستجرام أو تيك توك'); continue; }
      if (r.st.busy && Date.now() - r.st.busy < 2400000) continue; await mark(r.n, 'بيتجهز', Object.assign(r.st, { busy: Date.now() })); jobs.push({ row: r.n, file: r.file, logo: r.logo, clean: r.net.includes('tiktok') }); }
    return { jobs, added: fresh.length };
  }
  async function find(b) { const r = (await rows()).find(x => x.n === (b.row | 0)); return r && r.file && r.file === b.file ? r : null; }
  const good = u => typeof u === 'string' && u.startsWith(MEDIA) && /^[0-9a-f]{40}\/[0-9a-f]{20}\.(mp4|jpg)$/.test(u.slice(MEDIA.length));
  async function post(b) {
    const r = await find(b); if (!r || !r.go || r.st.done || r.st.stop || !good(b.url) || (b.clean && !good(b.clean))) return { skip: 1 };
    const ch = await channels(), sent = r.st.sent || {}, bad = [], ok = [], st = { busy: Date.now(), sent }, vid = /mp4$/.test(b.url);
    for (const [s, , ar] of NET) { if (!r.net.includes(s)) continue; if (sent[s]) { ok.push(ar); continue; } if (!ch[s]) { bad.push(ar + ': الحساب مش مربوط في Buffer'); continue; }
      const url = s === 'tiktok' ? b.clean || b.url : b.url, input = { channelId: ch[s], text: r.text, schedulingType: 'automatic', mode: 'shareNow', needsApproval: false, assets: [vid ? { video: { url } } : { image: { url } }], metadata: s === 'facebook' ? { facebook: { type: vid && b.tall ? 'reel' : 'post' } } : s === 'instagram' ? { instagram: { type: vid ? 'reel' : 'post', shouldShareToFeed: true } } : undefined };
      if (b.draft) { input.saveToDraft = true; input.mode = 'addToQueue'; }
      // written down BEFORE it is sent: if the answer is lost, the row stops and he looks at Buffer, it is never sent twice
      sent[s] = 'sending'; await mark(r.n, 'بينزل على ' + ar, st); let d = null, lost = false;
      try { d = (await call('mutation P($i: CreatePostInput!) { createPost(input: $i) { __typename ... on PostActionSuccess { post { id } } ... on MutationError { message } } }', { i: input })).createPost; } catch (e) { if (!e.say) lost = true; d = { message: e.say || '' }; }
      if (d && d.post) { sent[s] = d.post.id; ok.push(ar); } else if (lost) bad.push(ar + ': ماوصلناش رد، بص في Buffer قبل ما تعيد'); else { delete sent[s]; bad.push(ar + ': ' + (clip(d && d.message, 160) || 'اترفض')); } }
    const all = !bad.length; await mark(r.n, (ok.length ? (b.draft ? 'مسودة في Buffer: ' : 'نزل على ') + ok.join(' و') + ' ' + when() : '') + (bad.length ? (ok.length ? ' | ' : '') + bad.join(' | ') : ''), b.draft ? { draft: 1, stop: 1 } : Object.assign({ sent }, all ? { done: 1 } : { stop: 1 }));
    return { ok: ok.length, bad: bad.length };
  }
  async function failed(b) { const r = await find(b), why = { big: 'الملف كبير جدًا، صغّره وارفعه تاني', open: 'الملف مش بيتفتح. اتأكد إن الفولدر «أي حد معاه اللينك»', media: 'الملف مش صورة ولا فيديو سليم' }[b.why] || 'حصلت مشكلة، هنجرّب تاني'; if (r && !r.st.done) await mark(r.n, why, { sent: r.st.sent, stop: b.why && why.indexOf('هنجرّب') < 0 ? 1 : undefined }); return {}; }
  return { next, post, failed, channels, check: async () => { const c = await channels(); return { pages: Object.keys(c) }; } };
};
module.exports.idOf = idOf;
