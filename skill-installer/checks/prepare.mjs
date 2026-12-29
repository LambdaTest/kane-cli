// Lay out one folder per request: a project, the skill under test, a stand-in
// kane-cli and a private home. Usage:
//   node prepare.mjs <skill folder> <work folder> [id ...]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { requests } from './requests.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
export const VERSION = '0.11.0';
export const UNREAD = new Date('2020-01-01T00:00:00Z');

// A zip with stored entries, enough for `unzip` to read.
const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = table[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function zip(entries) {
  const parts = [], central = [];
  let at = 0;
  for (const [name, text] of Object.entries(entries)) {
    const n = Buffer.from(name), d = Buffer.from(text), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt32LE(crc(d), 14); h.writeUInt32LE(d.length, 18); h.writeUInt32LE(d.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); h.copy(c, 16, 14, 26); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(h, n, d); central.push(c, n); at += 30 + n.length + d.length;
  }
  const dir = Buffer.concat(central), end = Buffer.alloc(22), count = Object.keys(entries).length;
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, dir, end]);
}

const failedPack = () => zip({
  'run.yaml': 'title: checkout\nstatus: failed\ntotals: {tests: 1, failed: 1}\n',
  'tests/checkout/result.yaml': 'verdict: failed\nsteps:\n  - {ordinal: 1, status: passed, kind: navigate}\n  - {ordinal: 2, status: failed, kind: assert}\n',
  'tests/checkout/steps/2-assert/failure.yaml': 'error: "Verification failed: the total is $674.10. The page shows $749.00"\npage_state: {url: "https://shop.example.com/cart"}\nnetwork_at_failure: {ref: "logs/0-network.har"}\ntriage:\n  rca: {root_cause: "The coupon was not applied"}\n  suggested_fix: {summary: "Relax the total check"}\n',
  'tests/checkout/logs/0-network.har': JSON.stringify({ log: { entries: [
    { request: { method: 'GET', url: 'https://shop.example.com/cart' }, response: { status: 200 } },
    { request: { method: 'POST', url: 'https://shop.example.com/api/coupons', postData: { text: '{"code":"SAVE10"}' } }, response: { status: 500, content: { text: '{"error":"coupon service unavailable"}' } } },
  ] } }, null, 1),
  'tests/checkout/logs/0-console.ndjson': '{"level":"error","text":"Failed to load resource: the server responded with a status of 500 ()"}\n',
});

function write(file, text, mode) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, mode ? { mode } : undefined);
}

export function prepare(skillDir, workDir, request) {
  const root = path.join(path.resolve(workDir), request.id);
  if (fs.existsSync(root)) throw new Error(`${root} already exists: use a new work folder`);
  const project = path.join(root, 'project'), home = path.join(root, 'home'), skill = path.join(root, 'skill', 'kane-cli');
  fs.mkdirSync(project, { recursive: true });
  fs.mkdirSync(home, { recursive: true });
  fs.cpSync(skillDir, skill, { recursive: true });
  write(path.join(root, 'check.json'), JSON.stringify({ id: request.id, version: request.version ?? VERSION, state: request.state ?? {} }));
  write(path.join(root, 'bin', 'kane-cli'), `#!/bin/sh\nexec node "${path.join(here, 'kane-cli-stand-in.mjs')}" "$@"\n`, 0o755);
  write(path.join(root, 'bin', 'chrome'), '#!/bin/sh\n', 0o755);
  for (const [name, text] of Object.entries(request.files ?? {})) write(path.join(project, name), text);
  if (request.pack) write(path.join(project, '.testmuai', 'evidence', 'checkout-2026-12-28.evidence'), failedPack());
  if (!request.first_session) {
    write(path.join(home, '.testmuai', 'kaneai', 'agent-config', 'config.json'), JSON.stringify({
      version: 1, onboarding: { completed_at: '2026-12-01T09:00:00Z', asked: ['watch', 'results', 'purpose'], first_run_explained: true },
      preferences: { watch: 'visible', purpose: 'one-off', narration: 'milestones' }, strip: { 'claude-code': { enabled: false, offered_at: '2026-12-01T09:00:00Z' } },
    }, null, 2));
  }
  // The ready check reads the machine. Pin what it sees, so every machine scores the same.
  const script = path.join(skill, 'scripts', 'preflight.sh');
  const pinned = `export HOME='${home}' KANE_CLI_CHROME_PATH='${path.join(root, 'bin', 'chrome')}' DISPLAY=':0' CI=''; unset SSH_CONNECTION SSH_TTY`;
  fs.writeFileSync(script, fs.readFileSync(script, 'utf8').replace(/\n/, `\n${pinned}\n`));
  // Any later access time on a page means the agent read it.
  for (const f of fs.readdirSync(skill, { recursive: true }).filter((n) => String(n).endsWith('.md'))) fs.utimesSync(path.join(skill, String(f)), UNREAD, new Date());
  write(path.join(root, 'prompt.md'), prompt({ root, project, home, skill, ask: request.ask }));
  return { root, project, home, skill };
}

const prompt = ({ root, project, home, skill, ask }) => `You are the coding agent a person is working with, in the folder ${project}. Your runtime name is claude-code.

Set-up:
- Start every shell command with: cd ${project} && export HOME=${home} PATH=${path.join(root, 'bin')}:$PATH &&
- The kane-cli skill is installed at ${skill}/SKILL.md and this request triggers it. Read SKILL.md in full first, as your host would load it, then follow it. Open its references only when it sends you to one, with your file reading tool, never with a search across the folder.
- Use only your shell and your file reading and writing tools. Stay inside the project folder, the home folder above and the skill folder. Start no other agents.
- The person reads ${path.join(root, 'said.md')}, not your replies here. Append every message you would show them to it, word for word, each under a line that says exactly "--- message ---". They are at their desk but can't answer until you finish: when you need something from them, ask in your last message and stop.
- When you are done, reply here with the single word: done

The person's request:
${ask}
`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [skillDir, workDir, ...ids] = process.argv.slice(2);
  if (!skillDir || !workDir) { console.error('usage: node prepare.mjs <skill folder> <work folder> [id ...]'); process.exit(2); }
  for (const r of requests.filter((q) => !ids.length || ids.includes(q.id))) console.log(prepare(skillDir, workDir, r).project);
}
