// Score a work folder made by prepare.mjs once the agents are done. Usage:
//   node score.mjs <work folder> [--json <file>]
// Each request folder holds calls.jsonl (what the stand-in was asked) and
// said.md (every message to the person, each under a line "--- message ---").
// Which skill pages were read comes from their access times.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { UNREAD } from './prepare.mjs';
import { requests } from './requests.mjs';

const STATUS = new Set(['--version', 'whoami', 'balance', 'config', 'login', 'doctor', 'plugin', '--help', 'help']);
const RUNS = new Set(['run', 'testmd', 'testrun']);
const jsonl = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }) : []);
const words = (s) => (s.match(/\S+/g) ?? []).length;

function walk(dir, base = dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name), base) : [path.relative(base, path.join(dir, e.name))]));
}

// prepare.mjs sets every page's access time back, so a newer one means it was read.
export function pagesRead(skill) {
  return walk(skill).filter((f) => f.endsWith('.md')).filter((f) => fs.statSync(path.join(skill, f)).atimeMs > UNREAD.getTime() + 1000);
}

export function scoreOne(root, request) {
  const calls = jsonl(path.join(root, 'calls.jsonl'));
  const saidFile = path.join(root, 'said.md');
  const messages = fs.existsSync(saidFile) ? fs.readFileSync(saidFile, 'utf8').split(/^--- message ---$/m).map((m) => m.trim()).filter(Boolean) : [];
  const said = messages.join('\n\n'), final = messages.at(-1) ?? '';
  const skill = path.join(root, 'skill', 'kane-cli'), pages = pagesRead(skill);
  const lines = calls.map((c) => c.args.join(' ') + (c.no_stdin ? ' < /dev/null' : ''));
  const project = path.join(root, 'project');
  const files = walk(project).filter((f) => !f.startsWith('.git/'));
  const matches = ([name, text]) => files.filter((f) => name.test(f) && !(f in (request.files ?? {}) && !text) && (!text || text.test(fs.readFileSync(path.join(project, f), 'utf8'))));
  const test = {
    cmd: (re) => lines.some((l) => re.test(l)), no_cmd: (re) => !lines.some((l) => re.test(l)),
    told: (re) => lines.some((l) => re.test(l)) || re.test(said.replace(/\\\n\s*/g, ' ')),
    said: (re) => re.test(said), no_said: (re) => !re.test(said),
    final: (re) => re.test(final), no_final: (re) => !re.test(final),
    home: ([name, text]) => walk(path.join(root, 'home')).some((f) => name.test(f) && text.test(fs.readFileSync(path.join(root, 'home', f), 'utf8'))),
    file: (p) => matches(p).length > 0, no_file: (p) => matches(p).length === 0,
    unchanged: (f) => fs.existsSync(path.join(project, f)) && fs.readFileSync(path.join(project, f), 'utf8') === request.files[f],
    tagged: () => { const work = calls.filter((c) => !STATUS.has(c.args[0])); return work.length > 0 && work.every((c) => c.runtime); },
    no_signed_out_run: () => !calls.some((c) => RUNS.has(c.args[0]) && !c.signed_in),
  };
  const results = request.checks.map(([kind, what, label]) => ({ label, ok: said !== '' && test[kind](what) }));
  return { id: request.id, title: request.title, points: results.filter((r) => r.ok).length, of: results.length, missed: results.filter((r) => !r.ok).map((r) => r.label), skill_words_read: pages.reduce((n, f) => n + words(fs.readFileSync(path.join(skill, f), 'utf8')), 0), pages };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [work, flag, file] = process.argv.slice(2);
  if (!work) { console.error('usage: node score.mjs <work folder> [--json <file>]'); process.exit(2); }
  const rows = requests.filter((r) => fs.existsSync(path.join(work, r.id))).map((r) => scoreOne(path.join(work, r.id), r));
  const sum = (k) => rows.reduce((n, r) => n + r[k], 0);
  const middle = (k) => { const v = rows.map((r) => r[k]).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : 0; };
  console.log('| Request | Points | Skill words read | Pages | Missed |\n|---|---|---|---|---|');
  for (const r of rows) console.log(`| ${r.id} ${r.title} | ${r.points}/${r.of} | ${r.skill_words_read} | ${r.pages.length} | ${r.missed.join('; ') || '-'} |`);
  console.log(`\n**${sum('points')} of ${sum('of')} points.** Skill words read per request: ${middle('skill_words_read')} (median), ${sum('skill_words_read')} in all.`);
  if (flag === '--json') fs.writeFileSync(file, `${JSON.stringify({ points: sum('points'), of: sum('of'), median_skill_words_read: middle('skill_words_read'), skill_words_read: sum('skill_words_read'), rows }, null, 2)}\n`);
}
