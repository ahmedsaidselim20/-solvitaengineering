// Takes the site back to an earlier version as a NEW commit with a new build number (history is kept, phones pick it up by themselves). Used by guard.js and by the «restore» workflow:
//   node tools/back.js            → the last approved version (tag ok-…) that differs from what is live now
//   node tools/back.js ok-i715358 → that one
// Photos (p/), the notes, the tools, the workflows and the saved sheet copy are left as they are; the sheets are never touched.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), ROOT = path.join(__dirname, '..');
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1e8 }).trim(), KEEP = /^"?(p\/|\.github\/|tools\/|api\/_guard\.js|sheet-backup\.json|(CLAUDE|AGENTS|GEMINI|README)\.md)/;
const diff = v => git('-c', 'core.quotepath=off', 'diff', '--no-renames', '--name-only', v, 'HEAD').split('\n').filter(f => f && !KEEP.test(f)), build = () => /i(\d+)/.exec(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8'))[0];
function back(good, why, who) {
  const cur = build(), next = 'i' + (+cur.slice(1) + 1), files = diff(good), has = new Set(git('ls-tree', '-r', '--name-only', '-z', good).split('\0')); if (!files.length) throw new Error('same');
  files.forEach(f => { f = f.replace(/^"|"$/g, ''); if (has.has(f)) git('checkout', good, '--', f); else git('rm', '-q', '--', f); });
  const old = build(); for (const f of ['index.html', 'version.json', 'sw.js']) { const p = path.join(ROOT, f); fs.writeFileSync(p, fs.readFileSync(p, 'utf8').split(old).join(next)); }
  git('config', 'user.name', who); git('config', 'user.email', 'guard@users.noreply.github.com'); git('add', '-A', '--', '.', ':!.guard', ':!node_modules', ':!package-lock.json'); git('commit', '-qm', why + ' (' + good.slice(0, 11) + '), ' + cur + ' taken off'); git('pull', '-q', '--rebase'); git('push', '-q'); return next;
}
module.exports = { back, diff };
if (require.main === module) {
  const want = (process.argv[2] || '').trim(), tags = git('tag', '-l', 'ok-i*').split('\n').filter(Boolean).sort((a, b) => +b.slice(4) - +a.slice(4));
  if (want && !tags.includes(want)) { console.log('النسخة دي مش موجودة. الموجود: ' + tags.slice(0, 20).join(', ')); process.exit(1); }
  const v = want || tags.find(t => diff(t).length); if (!v) { console.log('مفيش نسخة أقدم مختلفة عن الموجودة دلوقتي.'); process.exit(1); }
  console.log('رجعنا لنسخة ' + v + '، رقمها الجديد ' + back(v, 'Restore: back to an approved version', 'solvita-restore') + '. هتظهر على الموقع خلال دقيقتين.');
}
