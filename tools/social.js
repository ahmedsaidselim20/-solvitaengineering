// Run by the workflow `social` (GitHub's machine, free): fetches the files Ahmed marked «نعم» in the tab «النشر», puts the logo on them, and asks the shop's server to post them.
// The Buffer key never comes here: the server alone holds it. Logs are public, so no names, texts or links are printed.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process');
const SITE = 'https://www.solvitaengineering.com', RAW = 'https://raw.githubusercontent.com/ahmedsaidselim20/-solvitaengineering/', DIR = path.resolve(process.env.MEDIA_DIR || '../media'), TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'so-'));
const wait = ms => new Promise(r => setTimeout(r, ms)), run = (c, a, o) => execFileSync(c, a, Object.assign({ encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] }, o)).trim();
async function ask(op, more) {
  const t = await (await fetch(process.env.ACTIONS_ID_TOKEN_REQUEST_URL + '&audience=solvita-social', { headers: { authorization: 'Bearer ' + process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN } })).json();
  const r = await fetch(SITE + '/api/invoice', { method: 'POST', headers: { 'content-type': 'application/json', origin: SITE }, body: JSON.stringify(Object.assign({ kind: 'social', op, token: t.value }, more)), signal: AbortSignal.timeout(70000) }), j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('site ' + r.status + ' ' + (j.error || '')); return j;
}
const bad = why => Object.assign(new Error(why), { why });
async function fetchFile(id) {
  const r = await fetch('https://drive.usercontent.google.com/download?id=' + encodeURIComponent(id) + '&export=download&confirm=t', { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(300000) });
  if (!r.ok || /text\/html/.test(r.headers.get('content-type') || '')) throw bad('open'); if (+r.headers.get('content-length') > 600e6) throw bad('big');
  const f = path.join(TMP, 'in'); fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); return f;
}
function look(f) { let j; try { j = JSON.parse(run('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height,nb_frames:stream_side_data=rotation:format=duration,format_name', '-of', 'json', f])); } catch (e) { throw bad('media'); }
  const v = (j.streams || []).find(s => s.codec_type === 'video'); if (!v || !v.width) throw bad('media'); const q = Math.abs(((v.side_data_list || []).find(x => x.rotation != null) || {}).rotation || 0) % 180 === 90, sec = +(j.format || {}).duration || 0;
  return { w: q ? v.height : v.width, h: q ? v.width : v.height, video: sec > 0.5 && !/image2|png_pipe|webp|jpeg_pipe/.test((j.format || {}).format_name || ''), sec, sound: (j.streams || []).some(s => s.codec_type === 'audio') }; }
// the logo on the top right and the line with the number and address near the foot, sized to the picture
function make(f, m, logo) {
  const k = 1080 / Math.min(m.w, m.h) > 1 && m.video ? Math.min(1.9, 1080 / Math.min(m.w, m.h)) : Math.min(1, 1920 / Math.max(m.w, m.h)), W = Math.round(m.w * k / 2) * 2, H = Math.round(m.h * k / 2) * 2, u = Math.min(W, H * 1.2), name = crypto.randomBytes(10).toString('hex') + (m.video ? '.mp4' : '.jpg'), out = path.join(DIR, name);
  // the logo's own margin (shadow) is part of its picture; a film ends with a card of 2.2 seconds: logo, name, number, address
  const A = Math.round(u * 0.41), C = Math.round(u * 0.74), E = 2.2, r = W / H, end = r > 1.2 ? 'wide' : r < 0.84 ? 'tall' : 'square', film = m.video && logo, P = n => path.join(__dirname, 'social', n);
  const fc = '[0:v]scale=' + W + ':' + H + ':flags=lanczos,setsar=1' + (m.video ? ',fps=30' : '') + (film ? ',tpad=stop_mode=clone:stop_duration=' + (E + 0.5) : '') + '[v]' + (logo ? ';[1:v]scale=' + A + ':-1[a];[2:v]scale=' + C + ':-1[c];[v][a]overlay=W-w-' + Math.round(W * 0.015) + ':' + Math.round(H * 0.045) + '[x];[x][c]overlay=(W-w)/2:H-h-' + Math.round(H * (r < 0.84 ? 0.1 : 0.04)) + (film ? '[y];[3:v]scale=' + W + ':' + H + ':force_original_aspect_ratio=increase,crop=' + W + ':' + H + ',setsar=1,fps=30,format=yuva420p,fade=in:st=' + Math.max(0, m.sec - 0.15).toFixed(2) + ':d=0.5:alpha=1[e];[y][e]overlay=0:0:shortest=0' : '') + ',format=yuv420p[o]' : ';[v]format=yuv420p[o]') + (film && m.sound ? ';[0:a]apad[s]' : '');
  const inp = ['-v', 'error', '-y', '-i', f].concat(logo ? ['-i', P('logo.png'), '-i', P('line.png')] : [], film ? ['-loop', '1', '-framerate', '30', '-i', P('end-' + end + '.jpg')] : []), long = m.sec + (film ? E : 0), rate = long ? Math.min(6000, Math.floor(85e6 * 8 / long / 1000) - 128) : 6000; if (rate < 500) throw bad('big');
  try { execFileSync('ffmpeg', inp.concat(['-filter_complex', fc, '-map', '[o]'], m.video ? (m.sound ? ['-map', film ? '[s]' : '0:a', '-c:a', 'aac', '-b:a', '128k'] : []).concat(['-t', long.toFixed(2), '-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-maxrate', rate + 'k', '-bufsize', rate * 2 + 'k', '-movflags', '+faststart']) : ['-frames:v', '1', '-q:v', '2'], [out]), { stdio: 'ignore' }); } catch (e) { throw bad('media'); }
  return name;
}
// the branch «media» holds only the last files, in one commit; it does not deploy
function push() {
  const g = (...a) => run('git', a, { cwd: DIR }), l = fs.readdirSync(DIR).filter(f => /\.(mp4|jpg)$/.test(f)).map(f => [f, fs.statSync(path.join(DIR, f)).mtimeMs]).sort((a, b) => b[1] - a[1]); l.slice(8).forEach(x => fs.unlinkSync(path.join(DIR, x[0])));
  g('add', '-A'); const tree = g('write-tree'), c = g('commit-tree', tree, '-m', 'Files on their way to the pages'); g('push', '-qf', 'origin', c + ':refs/heads/media'); return c;
}
async function round(draft) {
  const n = await ask('next'); console.log('new files', n.added, 'to post', n.jobs.length);
  for (const j of n.jobs) {
    try {
      const f = await fetchFile(j.file), m = look(f), a = make(f, m, j.logo), b = j.clean && j.logo ? make(f, m, false) : '', c = push(); await wait(4000);
      const r = await ask('post', { row: j.row, file: j.file, url: RAW + c + '/' + a, clean: b ? RAW + c + '/' + b : '', tall: m.h > m.w, draft: !!draft }); console.log('posted', r.ok || 0, 'refused', r.bad || 0, r.skip ? 'skipped' : '');
    } catch (e) { console.log('failed', e.why || e.message); await ask('failed', { row: j.row, file: j.file, why: e.why || '' }).catch(() => {}); }
  }
}
module.exports = { look, make };
if (require.main === module) (async () => {
  const draft = process.env.DRAFT === 'yes'; if (draft || process.env.ONCE === 'yes') { console.log('pages', (await ask('check')).pages.join(' ')); return round(draft); }
  for (let i = 0; i < 10; i++) { await round(false); if (i < 9) await wait(300000); } // GitHub starts timers late, so each run looks again every five minutes for most of an hour
})().catch(e => { console.error(e.message); process.exit(1); });
