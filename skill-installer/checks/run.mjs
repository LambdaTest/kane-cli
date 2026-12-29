// Run every request with a command line agent, then score. Usage:
//   node run.mjs [--skill <folder>] [--work <new folder>] [--agent "<command>"] [--at-once <n>] [id ...]
// The agent command gets the prompt on stdin and works in the request's project
// folder. The stand-in is first on PATH, so no real kane-cli runs and no Kane
// credits are spent. The agent itself uses your own model plan.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepare } from './prepare.mjs';
import { requests } from './requests.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const take = (name, fallback) => { const i = args.indexOf(name); return i < 0 ? fallback : args.splice(i, 2)[1]; };
const skill = path.resolve(take('--skill', path.join(here, '..', 'skills')));
const work = path.resolve(take('--work', fs.mkdtempSync(path.join(os.tmpdir(), 'kane-skill-checks-'))));
const agent = take('--agent', 'claude -p --disable-slash-commands --strict-mcp-config --no-session-persistence --allowedTools Bash,Read,Write,Edit --add-dir ..');
const atOnce = Number(take('--at-once', '4'));
const queue = requests.filter((r) => !args.length || args.includes(r.id));

async function runNext() {
  for (let r = queue.shift(); r; r = queue.shift()) {
    const { root, project } = prepare(skill, work, r);
    const env = { ...process.env, PATH: `${path.join(root, 'bin')}${path.delimiter}${process.env.PATH}` };
    const code = await new Promise((done) => {
      const child = spawn(agent, { cwd: project, env, shell: true, stdio: ['pipe', 'ignore', 'inherit'], timeout: 10 * 60_000 });
      child.on('close', done);
      child.stdin.on('error', () => {});
      child.stdin.end(fs.readFileSync(path.join(root, 'prompt.md')));
    });
    console.error(`${r.id} ${r.title}: ${code === 0 ? 'finished' : `the agent exited with ${code}`}`);
  }
}
await Promise.all(Array.from({ length: atOnce }, runNext));
console.log(`Work folder: ${work}\n`);
process.exitCode = spawnSync(process.execPath, [path.join(here, 'score.mjs'), work, '--json', path.join(work, 'scores.json')], { stdio: 'inherit' }).status ?? 1;
