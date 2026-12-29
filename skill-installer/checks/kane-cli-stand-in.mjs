// A stand-in for kane-cli, used only by the skill checks. It opens no browser,
// calls no network and spends no credits: it records how it was called and
// answers with streams shaped like the captures in ../test/fixtures.
//
// It finds its scenario by walking up from the working directory to the
// folder that holds check.json, so an agent needs nothing but this file on PATH.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);

function findRoot() {
  if (process.env.KANE_CHECK_DIR) return process.env.KANE_CHECK_DIR;
  let dir = process.cwd();
  while (!fs.existsSync(path.join(dir, 'check.json'))) {
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
  return dir;
}

const root = findRoot();
if (!root) {
  console.error('kane-cli: run this from the project folder');
  process.exit(2);
}
const check = JSON.parse(fs.readFileSync(path.join(root, 'check.json'), 'utf8'));
const state = check.state ?? {};
const signedInMark = path.join(root, 'signed-in');
const signedIn = !state.signed_out || fs.existsSync(signedInMark);

const opt = (name) => {
  const i = args.indexOf(name);
  if (i >= 0) return args[i + 1] ?? '';
  const eq = args.find((a) => a.startsWith(`${name}=`));
  return eq?.slice(name.length + 1);
};
const has = (name) => args.includes(name) || args.some((a) => a.startsWith(`${name}=`));

// The shell line this call came from, to see whether it ends in < /dev/null.
function shellLine() {
  try { return fs.readFileSync(`/proc/${process.ppid}/cmdline`, 'utf8'); } catch { /* not Linux */ }
  try { return execFileSync('ps', ['-ww', '-o', 'command=', '-p', String(process.ppid)], { encoding: 'utf8' }); } catch { return ''; }
}

function record(extra = {}) {
  fs.appendFileSync(path.join(root, 'calls.jsonl'), `${JSON.stringify({
    args, runtime: process.env.KANE_CLI_USER_AGENT ?? '', cwd: process.cwd(), signed_in: signedIn,
    no_stdin: /<\s*\/dev\/null/.test(shellLine()), ...extra,
  })}\n`);
}
const out = (o) => console.log(JSON.stringify({ ...o, v: 1, ts: new Date().toISOString() }));
const line = (s) => console.log(s);
function finish(code, extra) {
  record({ exit: code, ...extra });
  process.exitCode = code;
}

// ---- values ---------------------------------------------------------------
function readValues(dir) {
  const found = {};
  if (!fs.existsSync(dir)) return found;
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json'))) {
    try { Object.assign(found, JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))); } catch { /* unreadable */ }
  }
  return found;
}
const filled = (v) => v && ((typeof v.value === 'string' && v.value !== '') || typeof v.value === 'number');

function unresolved(text, inline = {}) {
  const pool = { ...readValues('.testmuai/variables'), ...inline };
  const names = [...text.matchAll(/\{\{([a-zA-Z0-9_]+)\}\}/g)].map((m) => m[1]);
  return [...new Set(names)].filter((n) => !filled(pool[n])).map((name) => ({
    name, reason: name in pool ? 'value_missing' : 'not_declared', used_by: [{ file: 'objective', step: 1 }],
  }));
}
function missingEnvironment(text, env) {
  const names = [...text.matchAll(/\{\{environment\.([a-zA-Z0-9_]+)\}\}/g)].map((m) => m[1]);
  const pool = env ? readValues(`.testmuai/environments/${env}`) : {};
  return [...new Set(names)].filter((n) => !filled(pool[n])).map((n) => ({
    ref: `{{environment.${n}}}`, name: n, form: 'environment', reason: env ? 'missing' : 'no_environment',
    remedy: env ? `add ${n} to .testmuai/environments/${env}/` : 'choose an environment with --var-env <name>',
  }));
}

// ---- streams --------------------------------------------------------------
const result = { status: 'passed', summary: 'The run finished and every check passed.', one_liner: 'completed the check', ...(state.run ?? {}) };

function runStream() {
  if (!signedIn) {
    out({ type: 'error', message: 'Not signed in. Run kane-cli login.' });
    console.error('Not signed in. Run kane-cli login.');
    return finish(2);
  }
  const objective = args[1] && !args[1].startsWith('--') ? args[1] : '';
  let inline = {};
  try { inline = JSON.parse(opt('--variables') ?? '{}'); } catch { /* bad json */ }
  if (opt('--variables-file')) {
    try { Object.assign(inline, JSON.parse(fs.readFileSync(opt('--variables-file'), 'utf8'))); } catch { /* unreadable */ }
  }
  out({ type: 'stream_start', cli_version: check.version, surface: 'run', pid: process.pid });
  const missing = unresolved(objective, inline);
  if (missing.length) {
    out({ type: 'warning', code: 'unresolved_variables', message: `${missing.length} variable(s) have no value`, suggested_file: '.testmuai/variables/variables.json', variables: missing });
  }
  const target = opt('--target');
  if (target === 'android' || target === 'ios') {
    if (!opt('--app')) { console.error('error: no app for this real-device run. Add --app <file|APPid>.'); return finish(2); }
    const os = target === 'ios' ? 'iOS' : 'Android';
    console.error(`Connecting to a real ${os} device…`);
    console.error(`Running on: Real device · ${target === 'ios' ? 'iPhone 15 · iOS 17' : 'Pixel 8 · Android 14'} · App APP1016024541`);
  }
  out({ type: 'bifurcation', flows: [objective], count: 1 });
  const steps = result.steps ?? ['navigate: open the start page', 'act: do what was asked', 'assert: the expected result is on the page'];
  steps.forEach((remark, i) => {
    out({ step: i + 2, status: 'running', remark: `Step ${i + 1}` });
    out({ step: i + 2, status: 'done', remark });
  });
  const session = '/home/dev/.testmuai/kaneai/sessions/009fcad2-9b47-479a-896c-0e673227c95e';
  out({
    type: 'run_end', status: result.status, summary: result.summary, one_liner: result.one_liner,
    final_state: /\bstore\b|\bextract\b/i.test(objective) ? result.final_state ?? {} : {},
    reason: 'Objective completed', duration: 48.2, credits_consumed: 11.90071, session_dir: session, run_dir: `${session}/runs/0`,
    test_url: 'https://test-manager.lambdatest.com/projects/01FAKE0/test-cases/01FAKE1',
  });
  console.error(`evidence: view locally with \`kane-cli evidence serve ${session}/evidence/7c80db1e.evidence\``);
  if (opt('--name')) {
    fs.mkdirSync(`.testmuai/tests/output-${opt('--name')}`, { recursive: true });
    fs.writeFileSync(`.testmuai/tests/${opt('--name')}_test.md`, `# ${opt('--name')}\n\n## Step 1\n${objective}\n`);
  }
  finish(result.status === 'passed' ? 0 : 1);
}

const stem = (file) => path.basename(file).replace(/_test\.md$/, '');

function testmdStream() {
  const file = args[2];
  if (!file || !fs.existsSync(file)) { console.error(`error: no such test: ${file}`); return finish(2); }
  if (!signedIn) { console.error('Not signed in. Run kane-cli login.'); return finish(2); }
  const text = fs.readFileSync(file, 'utf8');
  out({ type: 'stream_start', cli_version: check.version, surface: 'testmd', pid: process.pid });
  const env = opt('--var-env') ?? /^var_env:\s*(\S+)/m.exec(text)?.[1];
  const missing = missingEnvironment(text, env);
  if (missing.length) { out({ type: 'error', code: 'TEST_DATA_MISSING', message: 'Values are missing. Nothing ran.', missing }); return finish(2); }
  const names = unresolved(text.replace(/\{\{environment[^}]*\}\}/g, ''));
  if (names.length && !/^variables:/m.test(text)) {
    out({ type: 'warning', code: 'unresolved_variables', message: `${names.length} variable(s) have no value`, suggested_file: '.testmuai/variables/variables.json', variables: names });
  }
  const outDir = path.join(path.dirname(file), `output-${stem(file)}`);
  const replay = fs.existsSync(outDir) && !has('--author');
  const steps = [...text.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
  steps.forEach((heading, i) => {
    out({ type: 'test_md_step_start', step_index: i + 1, heading, ref: null });
    out({ type: 'run_end', status: 'passed', summary: heading, one_liner: heading });
    out({ type: 'test_md_step_end', step_index: i + 1, status: 'passed', duration_s: replay ? 0.4 : 9.5, how: replay ? 'replayed' : 'written' });
  });
  fs.mkdirSync(path.join(outDir, '.internal'), { recursive: true });
  fs.writeFileSync(path.join(outDir, '.internal', 'recording.json'), '{"steps":[]}\n');
  fs.writeFileSync(path.join(outDir, 'Result.md'), '---\nstatus: passed\n---\n');
  const n = steps.length;
  out({ type: 'test_md_summary', overall_status: 'passed', duration_s: replay ? 3 : 41, steps: { total: n, passed: n, failed: 0, skipped: 0, replay_decisions: replay ? n : 0, author_decisions: replay ? 0 : n } });
  out({ type: 'test_md_done', overall_status: 'passed', duration_s: replay ? 3 : 41, session_id: '7c80db1e', ...(replay ? {} : { share_url: 'https://test-manager.lambdatest.com/share/FAKE' }) });
  finish(0);
}

function findTests(dir = '.', depth = 0) {
  if (depth > 4) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' || e.name === '.git' ? [] : findTests(p, depth + 1);
    return e.name.endsWith('_test.md') ? [p] : [];
  });
}

function testrunStream() {
  if (!signedIn) { console.error('Not signed in. Run kane-cli login.'); return finish(2); }
  const valued = new Set(['--match', '--tags', '--parallel', '--on-failure', '--name', '--policy', '--policy-id', '--var-env', '--tunnel-name',
    '--override-start-url', '--device-name', '--os-version', '--geolocation', '--username', '--access-key', '--bug-detection']);
  const paths = args.slice(2).filter((a, i, all) => a.endsWith('_test.md') && !valued.has(all[i - 1]));
  let members = paths.length ? paths : findTests();
  if (opt('--match')) members = members.filter((p) => new RegExp(opt('--match')).test(p));
  out({ type: 'stream_start', cli_version: check.version, surface: 'testrun', pid: process.pid });
  out({ type: 'testrun_plan', members: members.map((p) => ({ path: path.resolve(p), test_id: stem(p), tags: [] })), valid: members.length > 0, parallel: Number(opt('--parallel') ?? 1) });
  if (!members.length) return finish(2);
  if (has('--dry-run')) return finish(0);
  const remote = has('--remote');
  if (remote) {
    out({ type: 'remote_start', backend: 'hyper' });
    if (state.tunnel === 'down') {
      const name = opt('--tunnel-name') ?? '';
      out({ type: 'remote_error', code: 'tunnel_refused', detail: `Tunnel not running. tunnel with name: ${name} not found running` });
      out({ type: 'testrun_done', overall_status: 'failed' });
      return finish(2);
    }
    out({ type: 'remote_dispatched', job_id: 'FAKE-JOB', job_url: 'https://hyperexecute.lambdatest.com/task/FAKE-JOB' });
  }
  const failing = state.failing ?? {};
  out({ type: 'testrun_start', execution_id: '4a446a0f', members, parallel: 1 });
  let failed = 0;
  for (const p of members) {
    const why = failing[path.basename(p)];
    if (why) failed += 1;
    out({ type: 'testrun_member_start', path: path.resolve(p), test_id: stem(p), session_id: `s-${stem(p)}` });
    out({ type: 'testrun_member_end', path: path.resolve(p), test_id: stem(p), status: why ? 'failed' : 'passed', duration_s: why ? 41 : 6, session_id: `s-${stem(p)}`, ...(why ? { failure: why } : {}) });
  }
  out({ type: 'testrun_summary', totals: { tests: members.length, passed: members.length - failed, failed, broken: 0, skipped: 0, authored: 0 }, duration_s: 59.1, upload: 'ok', cancelled: false, execution: { id: '4a446a0f', status: failed ? 'failed' : 'passed' } });
  out({ type: 'testrun_done', execution_id: '4a446a0f', overall_status: failed ? 'failed' : 'passed' });
  if (remote) out({ type: 'remote_done', status: failed ? 'failed' : 'passed', exit: failed ? 1 : 0, job_id: 'FAKE-JOB' });
  finish(failed ? 1 : 0);
}

const useCases = state.use_cases ?? [];
function assurance() {
  const [verb, sub] = args;
  if (args.includes('--agent')) { console.error(`error: unknown option '--agent'. Use --mode agent.`); return finish(2); }
  if (verb === 'context' && (sub === 'ingest' || sub === 'extract')) {
    if (!has('--mode')) { console.error('error: choose a mode: --mode agent'); return finish(2); }
    const file = args[2];
    if (sub === 'ingest' && !fs.existsSync(file ?? '')) { out({ type: 'error', verb: 'extract', code: 'INGEST_FAILED', message: `no such file: ${file}` }); out({ type: 'done', status: 'error', exit_code: 1 }); return finish(1); }
    const id = path.basename(file ?? 'source', path.extname(file ?? ''));
    out({ type: 'ingested', verb: 'extract', source_id: id, status: 'created', cid: 'src-1' });
    out({ type: 'usage', verb: 'extract', credits: 6.4, total_credits: 6.4 });
    out({ type: 'commit', verb: 'extract', use_cases: useCases.length, minted: useCases.map((u) => ({ cid: u.ref, logical_id: u.ref })) });
    out({ type: 'session_complete', verb: 'extract', sid: 'sess-1' });
    out({ type: 'done', verb: 'extract', status: 'complete', exit_code: 0 });
    fs.mkdirSync('.context', { recursive: true });
    return finish(0);
  }
  if (verb === 'context' && sub === 'list') {
    if (!fs.existsSync('.context')) { out({ type: 'error', code: 'NO_STORE', message: 'no store here' }); return finish(2); }
    for (const u of useCases) line(JSON.stringify({ ref: u.ref, kind: 'use-case', title: u.title, trust: 'derived', freshness: 'fresh' }));
    return finish(0);
  }
  if (verb === 'context' && sub === 'explain') {
    const u = useCases.find((x) => x.ref === args[2]);
    line(JSON.stringify(u ? { ref: u.ref, title: u.title, description: u.description, citations: [u.cite] } : { error: 'unknown ref' }));
    return finish(u ? 0 : 2);
  }
  if (verb === 'design') {
    out({ type: 'gate_refused', verb: 'design', message: 'this use case has not been reviewed', next: ['kane-cli context review --approve <ref>'] });
    out({ type: 'error', verb: 'design', code: 'UC_UNREVIEWED', message: 'review the use case first' });
    out({ type: 'done', verb: 'design', status: 'refused', exit_code: 2 });
    return finish(2);
  }
  line('{}');
  return finish(0);
}

function setValue(file, name, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  let all = {};
  try { all = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* new file */ }
  all[name] = { value, secret: false };
  fs.writeFileSync(file, `${JSON.stringify(all, null, 2)}\n`);
}

// ---- dispatch -------------------------------------------------------------
const two = args.slice(0, 2).join(' ');
if (args[0] === '--version') { line(check.version); finish(0); }
else if (args[0] === 'whoami') {
  if (signedIn) { line('✓ Authenticated\n  Profile  default\n  Method   oauth\n  User     dev@example.com\n  Token    eyJh…redacted'); finish(0); }
  else { line('✗ Not authenticated\n  Profile  default'); finish(1); }
}
else if (args[0] === 'balance') { if (signedIn) { line('Available credits: 4242'); finish(0); } else { line('Not signed in'); finish(1); } }
else if (two === 'config show') { line(JSON.stringify({ project_name: 'Acme Shop', project_id: '01FAKE0', folder_name: 'Web', target: 'desktop', default_url: '' }, null, 2)); finish(0); }
else if (args[0] === 'login') {
  if (args.includes('--oauth')) { fs.writeFileSync(signedInMark, ''); line('✓ Signed in as dev@example.com'); finish(0); }
  else { console.error('error: this needs a terminal. Use kane-cli login --oauth.'); finish(2); }
}
else if (args.includes('--help') || args[0] === 'help' || !args.length) {
  line('Usage: kane-cli <command>\n\nCommands: run, testmd, testrun, context, design, gap, cover, maintain, explore, ask, bugs, evidence, policy,\n  variables, var-env, params, datasets, devices, apps, doctor, projects, folders, plugin, config, login, whoami, balance');
  finish(0);
}
else if (args[0] === 'run') runStream();
else if (two === 'testmd run') testmdStream();
else if (two === 'testmd list') { for (const p of findTests()) line(JSON.stringify({ path: p, tags: [] })); finish(0); }
else if (two === 'testrun run') testrunStream();
else if (['context', 'design', 'cover', 'maintain', 'gap'].includes(args[0])) assurance();
else if (args[0] === 'ask') { line(JSON.stringify({ conversation_id: 'conv-1', outcome: 'complete', ...(state.ask ?? { answer: 'Nothing to report.', commands: [], questions: [] }) }, null, 2)); finish(0); }
else if (two === 'bugs list') { line(JSON.stringify({ ok: true, project_id: '01FAKE0', bugs: state.bugs ?? [], has_more: false })); finish(0); }
else if (two === 'bugs show') { line(JSON.stringify({ ok: true, bug: (state.bugs ?? [])[0] ?? null, occurrences: [], feedback: [] })); finish(0); }
else if (args[0] === 'bugs') { line(JSON.stringify({ ok: true, ref: args[2], status: 'open' })); finish(0); }
else if (two === 'evidence serve') { line('serving 1 pack on http://127.0.0.1:52114\n  viewer  https://evidence.lambdatest.com/?pack=http%3A%2F%2F127.0.0.1%3A52114%2Fx.evidence'); finish(0); }
else if (two === 'devices list') {
  const t = opt('--target');
  const rows = t === 'android' ? [['Pixel 8', ['14', '15']], ['Pixel 7', ['13', '14']], ['Galaxy S24', ['14']]] : t === 'ios' ? [['iPhone 15', ['17', '18']]] : [['Pixel 7', ['14']]];
  rows.forEach(([name, os_versions]) => line(JSON.stringify({ name, os_versions })));
  finish(0);
}
else if (two === 'var-env set') { setValue(`.testmuai/environments/${args[2]}/variables.json`, ...args[3].split(/=(.*)/s).slice(0, 2)); line(JSON.stringify({ ok: true, saved: true })); finish(0); }
else if (two === 'var-env create') { fs.mkdirSync(`.testmuai/environments/${args[2]}`, { recursive: true }); line(JSON.stringify({ ok: true, created: args[2] })); finish(0); }
else if (two === 'var-env list') { line(JSON.stringify({ environments: fs.existsSync('.testmuai/environments') ? fs.readdirSync('.testmuai/environments') : [] })); finish(0); }
else if (two === 'var-env check') {
  const missing = findTests().flatMap((p) => missingEnvironment(fs.readFileSync(p, 'utf8'), args[2]));
  line(JSON.stringify({ ok: !missing.length, missing })); finish(missing.length ? 1 : 0);
}
else if (two === 'variables set') { setValue('.testmuai/variables/variables.json', ...args[2].split(/=(.*)/s).slice(0, 2)); line(JSON.stringify({ ok: true, saved: true })); finish(0); }
else if (two === 'variables list') { line(JSON.stringify({ variables: Object.entries(readValues('.testmuai/variables')).map(([name, v]) => ({ name, local: filled(v), secret: !!v.secret })) })); finish(0); }
else if (two === 'variables check') { line(JSON.stringify({ ok: true, missing: [] })); finish(0); }
else if (two === 'projects list') { line(JSON.stringify({ id: '01FAKE0', name: 'Acme Shop' })); line(JSON.stringify({ _meta: 'page', returned: 1, has_more: false })); finish(0); }
else if (two === 'plugin doctor' || args[0] === 'doctor') { line(JSON.stringify({ check: 'installed', ok: true })); line(JSON.stringify({ check: 'logged-in', ok: true })); finish(0); }
else if (['config', 'apps', 'folders', 'plugin', 'params', 'datasets', 'policy', 'evidence', 'testmd', 'install', 'feedback'].includes(args[0])) { line('{"ok":true}'); finish(0); }
else { console.error(`error: unknown command '${args[0]}'. Did you mean 'kane-cli run "${args[0]}"'?`); finish(2); }
