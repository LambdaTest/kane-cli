// Phases 2–3: one turn's real work. Impact in the PR checkout, then (auto_continue or a run
// request) the tests against the PR's build, with progress on the working comment. A run's
// result is posted by the report phase, after the workflow has uploaded the evidence pack.
import { execFile } from "node:child_process";
import { appendFileSync, copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve, sep } from "node:path";
import { splitCommand } from "./argv.mjs";
import { kaneRunner, login, PipelineError } from "./kane.mjs";
import { writeTokenProfile, NO_REFRESH } from "./oidc.mjs";
import { runImpact, splitByBase, headline, prDiff, forCommittedFile } from "./impact.mjs";
import { runTestrun, testrunArgs, supportsPolicy, progressLines } from "./testrun.mjs";
import { startApp } from "./app.mjs";
import { waitForOtherRuns, psList, WAITING, OVERLAP_POLL_MS, OVERLAP_TIMEOUT_MS } from "./overlap.mjs";
import { resultOf } from "./report.mjs";
import { renderRunReport } from "./final.mjs";
import { withCases } from "./cases.mjs";
import { NothingToTest, WRITE_TESTS_OFF, zeroPicture, zeroSetup } from "./zero.mjs";

export const TESTS_CHECK = "kane-cli / tests";
export const POLICY_CHECK = "kane-cli / policy";
/** At most one per-member progress edit in this window. */
export const THROTTLE_MS = 5_000;
export const APP_TIMEOUT_MS = 60_000;
export const PIPELINE_ACTIONS = new Set(["impact", "run", "impact_then_run"]);
export const FAILED = new Set(["failed", "broken", "interrupted"]);
export const BUSY = "kane is already running tests for an earlier request on this PR in this job. Ask again once that result is posted.";
export const PENDING = "pending.json";

function memo(fn) {
  let p = null;
  return () => (p ??= fn());
}

const git = (cwd, ...args) => new Promise((res, rej) => execFile("git", args, { cwd }, (e, out) => (e ? rej(new PipelineError(`git ${args[0]} failed in the PR checkout`)) : res(out.trim()))));

const stem = (p) => basename(String(p ?? "")).replace(/_test\.md$/, "");

/** Names never passed to kane-cli or the PR's app (which runs the PR's own code). */
const SECRET = /^(GITHUB_TOKEN|GH_TOKEN|LT_USERNAME|LT_ACCESS_KEY|KANE_LT_TOKEN|KANE_CONVERSATION_URL|ACTIONS_RUNTIME_TOKEN|ACTIONS_ID_TOKEN_REQUEST_TOKEN|INPUT_.*)$/;

/** `env` without the secrets: kane-cli signs in from login's flags, and reads no LT_* env. */
export function childEnv(env) {
  return Object.fromEntries(Object.entries(env).filter(([k, v]) => v !== undefined && !SECRET.test(k)));
}

/** kane-cli's env: childEnv with its own HOME; on stage, its project commands use the stage controller too. */
export function kaneEnvOf(env, home, kaneEnv) {
  return { ...childEnv(env), HOME: home, ...(kaneEnv === "stage" ? { TESTMUAI_ENV: "stage" } : {}) };
}

/**
 * What the PR's app (the PR's own code) must not see beyond the secrets: the runner's files it
 * could write a forged result through (RUNNER_TEMP, GITHUB_OUTPUT/ENV/PATH/STATE/STEP_SUMMARY),
 * every ACTIONS_* token and kane's own KANE_* settings (KANE_STATE_DIR holds pending.json).
 */
const RUNNER_ONLY = /^(RUNNER_TEMP|RUNNER_TOOL_CACHE|GITHUB_OUTPUT|GITHUB_ENV|GITHUB_PATH|GITHUB_STATE|GITHUB_STEP_SUMMARY|GITHUB_EVENT_PATH|ACTIONS_.*|KANE_.*)$/;

/** The app's env: childEnv minus the runner's files and tokens, with its own HOME. */
export function appEnvOf(env, home) {
  return { ...Object.fromEntries(Object.entries(childEnv(env)).filter(([k]) => !RUNNER_ONLY.test(k))), HOME: home };
}

/** Writes this run's pending result: phase "running" when its check starts, "done" when it ran. */
export function writePending(p, pending) {
  writeFileSync(join(p.stateDir, PENDING), JSON.stringify(pending));
}

export function clearPending(p) {
  rmSync(join(p.stateDir, PENDING), { force: true });
}

/** The pipeline's job-wide context, or null when KANE_PIPELINE isn't "true" (a dry run). */
export function makePipeline(env, deps = {}) {
  if (env.KANE_PIPELINE !== "true") return null;
  const workspace = resolve(env.GITHUB_WORKSPACE ?? process.cwd());
  const cwd = resolve(workspace, env.KANE_PR_PATH || "pr");
  const stateDir = resolve(env.KANE_STATE_DIR || join(env.RUNNER_TEMP || tmpdir(), "kane-cli-pr"));
  mkdirSync(stateDir, { recursive: true });
  // kane-cli's login is saved under its HOME: a per-job dir the always-step removes, never the
  // HOME the PR's app gets
  const homes = homesOf(env, stateDir);
  let kane = null;
  const kaneOf = () => {
    if (kane) return kane;
    let cmd;
    try {
      cmd = splitCommand(env.KANE_CLI_CMD || "kane-cli");
    } catch (e) {
      throw new PipelineError(`kane can't run kane-cli: ${e.message}.`);
    }
    mkdirSync(homes.kane, { recursive: true, mode: 0o700 });
    kane = kaneRunner({ cmd, env: kaneEnvOf(deps.kaneEnv ?? process.env, homes.kane, env.KANE_ENV) });
    // a long job's oidc tokens are refreshed before each kane-cli call
    const exec = kane.exec;
    kane.exec = async (...args) => {
      await refresher.ensure();
      return exec(...args);
    };
    return kane;
  };
  const refresher = deps.refresher ?? NO_REFRESH;
  const writeProfile = () => {
    const t = refresher.tokens;
    writeTokenProfile(homes.kane, { token: t?.ltToken ?? env.KANE_LT_TOKEN, expiresIn: t?.ltExpiresIn ?? (env.KANE_LT_EXPIRES_IN || 3600), env: env.KANE_ENV || "prod" });
  };
  if (env.KANE_LT_TOKEN) refresher.onRefresh(writeProfile);
  const p = {
    workspace,
    cwd,
    stateDir,
    homes,
    // the runner's work root (_work/<repo>): a listener whose cwd is under it was started by a kane job
    workRoot: resolve(env.RUNNER_WORKSPACE || dirname(workspace)),
    appEnv: () => {
      mkdirSync(homes.app, { recursive: true, mode: 0o700 });
      return appEnvOf(deps.kaneEnv ?? process.env, homes.app);
    },
    repo: env.GITHUB_REPOSITORY ?? "",
    project: env.KANE_PROJECT || "",
    chrome: env.KANE_CLI_CHROME_PATH || "google-chrome",
    deferred: null,
    get kane() {
      return kaneOf();
    },
    ready: memo(async () => {
      if (!env.KANE_LT_TOKEN) return login(kaneOf(), { username: env.LT_USERNAME, accessKey: env.LT_ACCESS_KEY, env: env.KANE_ENV || "prod" });
      writeProfile();
    }),
    policySupported: memo(() => supportsPolicy(kaneOf(), cwd)),
    headTested: memo(async () => {
      if (!existsSync(cwd)) throw new PipelineError(`kane found no PR checkout at ${cwd}; the workflow checks out refs/pull/<n>/head there.`);
      return git(cwd, "rev-parse", "HEAD");
    }),
    output(name, value) {
      if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `${name}=${String(value).replace(/\r?\n/g, " ")}\n`);
    },
  };
  return p;
}

/** $RUNNER_TEMP/kane-home (kane-cli's) and $RUNNER_TEMP/app-home (the PR app's). */
export function homesOf(env, stateDir) {
  const root = resolve(env.RUNNER_TEMP || stateDir);
  return { kane: join(root, "kane-home"), app: join(root, "app-home") };
}

/**
 * Writes .testmuai/assurance.json from the exchange's project (KANE_PROJECT) when the checkout has none:
 * a committed file always wins. True when it wrote one.
 */
export function linkProject(cwd, raw) {
  if (!raw) return false;
  const file = join(cwd, ".testmuai", "assurance.json");
  if (existsSync(file)) return false;
  const { id, name } = JSON.parse(raw);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify({ projectId: id, projectName: name }, null, 2)}\n`);
  return true;
}

/** The checkout's designed tests: [{test (assurance id, else stem), id, stem, title, path}]. */
export function scanTests(cwd) {
  const dir = join(cwd, ".testmuai", "tests");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith("_test.md"))
    .sort()
    .map((f) => {
      const text = readFileSync(join(dir, f), "utf8");
      const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? "";
      const id = /^assurance:\s*\r?\n(?:[ \t]+.*\r?\n)*?[ \t]+id:\s*["']?([^\s"'#]+)/m.exec(front + "\n")?.[1] ?? null;
      const title = /^#\s+(.+)$/m.exec(text.slice(front.length))?.[1]?.trim() ?? null;
      const path = `.testmuai/tests/${f}`;
      return { test: id ?? stem(f), id, stem: stem(f), title, path };
    });
}

/** Every name a reviewer may give a test: the state's names and stems, and the checkout's ids and stems. */
export function knownNames(cwd, state) {
  const saved = [...(state?.impacted ?? []), ...(state?.results ?? [])].flatMap((t) => [t.test, t.path ? stem(t.path) : null]);
  return [...new Set([...saved, ...scanTests(cwd).flatMap((t) => [t.id, t.stem])].filter(Boolean))];
}

const same = (a, b) => String(a ?? "").toLowerCase() === String(b ?? "").toLowerCase();

/** Named tests → rows, from kane's state first (keeping its why), else the checkout. */
function resolveNames(names, prev, cwd) {
  const saved = [...(prev.impacted ?? []), ...(prev.results ?? [])];
  const files = scanTests(cwd);
  return names.map((n) => {
    const s = saved.find((t) => t.path && (same(t.test, n) || same(stem(t.path), n)));
    const f = files.find((t) => same(t.id, n) || same(t.stem, n) || same(t.title, n) || (s && t.path === s.path));
    if (!s && !f) throw new PipelineError(`kane doesn't know a test named ${n} on this PR.`);
    const imp = (prev.impacted ?? []).find((t) => t.path === (s?.path ?? f.path));
    return { test: s?.test ?? f.test, title: imp?.title ?? f?.title ?? null, why: imp?.why || "named in the request", path: s?.path ?? f.path };
  });
}

/** A use case id as kane-cli names one (uc-3): nothing else ever reaches its argv. */
export const USE_CASE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

/**
 * Brings a use case's tests from the linked project into the PR checkout (kane-cli context pull
 * --use-case), so a project test that the branch doesn't carry can run on the PR's build.
 */
export async function pullUseCase(p, useCase) {
  if (!USE_CASE.test(useCase)) throw new PipelineError(`kane can't pull ${JSON.stringify(String(useCase).slice(0, 64))}: that isn't a use case id.`);
  const { code, events } = await p.kane.exec(["context", "pull", "--use-case", useCase, "--mode", "agent"], { cwd: p.cwd });
  if (code !== 0) {
    const e = events.find((x) => x.type === "error" || x.code);
    throw new PipelineError(`kane couldn't pull ${useCase}'s tests from the project${e?.message ? `: ${String(e.message).slice(0, 200)}` : "."}`);
  }
}

/** The b/ paths a unified diff changes. */
export const filesOf = (diff) => [...new Set([...String(diff ?? "").matchAll(/^diff --git a\/.+? b\/(.+)$/gm)].map((m) => m[1]))];

/**
 * What the final comment shows of the applied policy: its id, its YAML (the default branch's
 * file) and its gates as judged (the verdict file the `verdict` event names). Null without one.
 */
export function policyDocOf(policy, verdict) {
  if (!policy?.configured || !policy.supported || policy.missing) return null;
  let yaml = null;
  try {
    yaml = readFileSync(policy.abs, "utf8").slice(0, 6000);
  } catch {}
  const v = verdict?.policies?.[0] ?? null;
  let gates = [];
  if (v?.file) {
    try {
      const doc = JSON.parse(readFileSync(v.file, "utf8"));
      gates = (doc.gates ?? []).map((g) => ({ id: g.id, metric: g.metric ?? null, op: g.op ?? null, expected: g.expected ?? null, actual: g.actual ?? null, severity: g.severity ?? "blocking", status: g.status ?? null, message: g.message ?? null }));
    } catch {}
  }
  const id = v?.id ?? /^policy:\s*["']?([^\s"'#]+)/m.exec(yaml ?? "")?.[1] ?? null;
  return { id, yaml, gates };
}

/** The policy a turn applies: the turn's named one, else config `policy`. */
async function policyFor(p, config, name) {
  const path = name ? config.policyPaths[name] ?? null : config.policy;
  if (!path) return { configured: false };
  const supported = await p.policySupported();
  const abs = resolve(p.workspace, path);
  // only the default branch's checkout counts: never the PR's own copy under pr/, never outside
  const inside = abs.startsWith(p.workspace + sep) && !(abs + sep).startsWith(p.cwd + sep);
  return { configured: true, supported, path, abs, missing: supported && (!inside || !existsSync(abs)) };
}

const sha7 = (s) => (s ? String(s).slice(0, 7) : "this PR");

/** What the author says the PR does: its title and the start of its description. */
export const claimOf = (pull) => [pull.title, String(pull.body ?? "").replace(/<!--[\s\S]*?-->/g, "")].filter(Boolean).join(". ").replace(/\s+/g, " ").trim().slice(0, 800);

/** One kane-cli test run at a time on this machine (a self-hosted runner may run other kane-cli sessions). */
const waitForTurn = (ctx, t) =>
  waitForOtherRuns({
    list: ctx.processList ?? psList,
    pollMs: ctx.overlapPollMs ?? OVERLAP_POLL_MS,
    timeoutMs: ctx.overlapTimeoutMs ?? OVERLAP_TIMEOUT_MS,
    onWait: () => t.progress([WAITING], { force: true }),
  });

/** The tests kane writes itself, as this turn's run: the same pending fields, so the check, the evidence and the report step work as for any run. */
async function zeroTurn(ctx, t, { checkId, headTested, linked }) {
  const p = ctx.pipeline;
  if (t.config.writeTests && t.config.app) await waitForTurn(ctx, t);
  const done = await zeroSetup(p, ctx, { baseSha: t.pull.base?.sha, claim: claimOf(t.pull), config: t.config, progress: t.progress }).catch((e) => {
    if (e instanceof NothingToTest) return { nothing: e.message };
    // the check is red only for what this PR broke; anything else that stopped kane is no answer
    throw Object.assign(e, { conclusion: e.broke ? "failure" : "neutral" });
  });
  if (done.nothing) {
    const report = renderRunReport({ rows: [], ran: false, files: t.files ?? [], mention: ctx.mention, defaultBranch: t.defaultBranch, empty: `${linked ? "The engine named no tests for this change, so nothing ran." : "There are no tests here for this change, so nothing ran."} ${done.nothing}` });
    await ctx.github.updateCheckRun(checkId, { status: "completed", conclusion: "neutral", output: { title: "nothing ran", summary: report } });
    clearPending(p);
    return { impacted: [], rows: [], results: [], checkId, headTested, deferred: false, picture: `for ${sha7(t.head)} · nothing ran`, report };
  }
  const { rows, before, after, picturesPath, ...zero } = done;
  const logsPath = join(p.stateDir, "zero-logs");
  mkdirSync(logsPath, { recursive: true });
  copyFileSync(before.outFile, join(logsPath, "without-this-pr.ndjson"));
  copyFileSync(after.outFile, join(logsPath, "with-this-pr.ndjson"));
  if (before.evidencePath) cpSync(before.evidencePath, join(logsPath, "without-this-pr.evidence"), { recursive: true });
  for (const r of rows) writeFileSync(join(logsPath, `${r.test}_test.md`), r.text);
  if (zero.pictured) {
    cpSync(picturesPath, join(logsPath, "pictures"), { recursive: true });
    p.output("pictures", "true");
  }
  await t.progress(["All tests finished; posting the result once the evidence is uploaded."], { force: true });
  p.deferred = true;
  // the tests aren't in the checkout: no path is kept, so a later "rerun" writes them again
  const results = after.results.map((r) => ({ ...r, path: null }));
  return {
    zero, rows, impacted: [], results, checkId, headTested, deferred: true, logsPath,
    picture: `for ${sha7(t.head)} · ${zeroPicture(zero)}`,
    policy: { configured: false }, verdict: null, policyDoc: null, files: zero.changed, fileless: 0,
    runError: before.error || after.error ? `the run ${before.error ? "without" : "with"} this PR didn't finish: ${before.error ?? after.error}` : null,
    evidencePath: after.evidencePath, durationS: zero.durationS,
  };
}

/**
 * One turn's work for an impact / run / impact_then_run decision. t: {decision, prev, head,
 * pull, config, mayRun, pending (the result's identity, for the early pending file),
 * progress(lines, {force})}. Resolves one of:
 *   {busy: true}                       a second run in this job
 *   {deferred: false, ...}             posted now (impact only, or nothing to run)
 *   {deferred: true, ...}              tests ran; the report phase posts it
 * with impacted, results, rows, report (markdown), picture, and for runs the pending fields.
 */
export async function pipelineTurn(ctx, t) {
  const p = ctx.pipeline;
  const { decision, prev, head, config } = t;
  const sameHead = prev.head_sha === head;
  const tests = decision.args?.tests ?? "impacted";
  // a match with no file here (a test an earlier take designed, which a linked folder can't archive) never runs or counts
  const savedImpacted = sameHead ? (prev.impacted ?? []).filter((r) => r.path) : [];
  // tests kane wrote itself keep no path: "rerun the failed ones" writes them again
  const failedBefore = (prev.results ?? []).filter((r) => FAILED.has(r.verdict));
  const doImpact = decision.action !== "run" || (tests === "impacted" && !savedImpacted.some((r) => r.path)) || (tests === "failed" && failedBefore.length > 0 && !failedBefore.some((r) => r.path));
  // auto_continue runs straight on only for someone who may run (decide already gates run requests)
  const wantsRun = decision.action !== "impact" || (config.autoContinue && t.mayRun !== false);
  if (wantsRun && p.deferred) return { busy: true };
  // nothing to rerun: say so and leave the checks alone (a new neutral one could turn a required check green)
  if (decision.action === "run" && tests === "failed" && !failedBefore.length) {
    return { impacted: savedImpacted, rows: [], checkId: null, deferred: false, results: prev.results, picture: typeof prev.picture === "string" ? prev.picture : null, report: "Nothing failed in the last run." };
  }

  const headTested = await p.headTested();
  let checkId = null;
  try {
    if (wantsRun) {
      checkId = await ctx.github.createCheckRun({ name: TESTS_CHECK, head_sha: headTested, status: "in_progress", output: { title: "kane is running this PR's tests", summary: `Asked on PR #${ctx.number}.` } });
      // if the job is cancelled or times out from here, the report step finds this and closes up
      writePending(p, { ...t.pending, phase: "running", checkId, headTested });
    }
    await p.ready();
    const fromPage = linkProject(p.cwd, p.project);
    if (fromPage) ctx.log(`kane: #${ctx.number} linked the checkout to the project set on the integrations page`);
    const committedLink = !fromPage && existsSync(join(p.cwd, ".testmuai", "assurance.json"));

    // no project, or a project with no test for this change: kane writes the tests itself
    if (doImpact && !fromPage && !committedLink) {
      if (wantsRun) return await zeroTurn(ctx, t, { checkId, headTested, linked: false });
      const empty = !config.writeTests ? `There are no tests here yet. ${WRITE_TESTS_OFF}` : `There are no tests here yet. Say \`${ctx.mention} go ahead\` and kane writes a few from the code this PR changes, then runs them without and with the PR.`;
      return { impacted: [], rows: [], results: sameHead ? prev.results : null, checkId, headTested, deferred: false, picture: `for ${sha7(head)} · no tests yet`, report: renderRunReport({ rows: [], ran: false, files: t.files ?? [], mention: ctx.mention, defaultBranch: t.defaultBranch, empty }) };
    }

    let impacted = savedImpacted;
    let rows;
    let files = t.files ?? [];
    let fileless = 0;
    if (doImpact) {
      await t.progress(["Checking which tests this PR affects…"], { force: true });
      // the checkout's own diff: the API refuses big ones (406), and an empty diff would read as "nothing ran"
      const diff = await prDiff(p.cwd, t.pull.base?.sha);
      files = filesOf(diff);
      const matched = await runImpact({ kane: p.kane, cwd: p.cwd, baseSha: t.pull.base?.sha, diff, tmp: p.stateDir, baseUrl: process.env.KANE_IMPACT_BASE_URL || null }).catch((e) => {
        throw forCommittedFile(e, committedLink);
      });
      // fileless matches are only counted, in one note under "Why these tests": never rows, badges or runs
      impacted = matched.filter((r) => r.path);
      fileless = matched.length - impacted.length;
      rows = impacted;
    } else if (tests === "impacted") {
      rows = savedImpacted;
    } else if (tests === "failed") {
      const failed = (prev.results ?? []).filter((r) => FAILED.has(r.verdict) && r.path);
      rows = await splitByBase(
        failed.map((r) => {
          const imp = (prev.impacted ?? []).find((x) => x.test === r.test);
          return { test: r.test, title: imp?.title ?? null, why: imp?.why || "failed last time", path: r.path };
        }),
        { cwd: p.cwd, baseSha: t.pull.base?.sha },
      );
    } else {
      if (t.pullUseCase) {
        await t.progress([`Pulling ${t.pullUseCase}'s tests from the project…`], { force: true });
        await pullUseCase(p, t.pullUseCase);
      }
      rows = await splitByBase(resolveNames(tests, prev, p.cwd), { cwd: p.cwd, baseSha: t.pull.base?.sha });
    }
    // each test's Test Manager case (TC-123 and its page), so the comment names tests as the team knows them
    rows = withCases(rows, p.cwd);
    impacted = withCases(impacted, p.cwd);
    const selection = rows.filter((r) => r.path);
    const base = { impacted, rows, checkId, headTested };

    if (!wantsRun) {
      const results = sameHead ? prev.results : null;
      const empty = doImpact && !selection.length && !fileless && config.writeTests ? `No test covers this change. Say \`${ctx.mention} go ahead\` and kane writes a few from the code this PR changes, then runs them without and with the PR.` : undefined;
      return { ...base, deferred: false, results, picture: `for ${sha7(head)} · ${headline({ impacted: rows })}`, report: renderRunReport({ rows, ran: false, files, fileless, mention: ctx.mention, defaultBranch: t.defaultBranch, empty }) };
    }
    // matches with no file here do have tests, in the project: the note below names them
    if (selection.length === 0 && doImpact && !fileless) return await zeroTurn(ctx, t, { checkId, headTested, linked: true });
    if (selection.length === 0) {
      const summary = renderRunReport({ rows, ran: false, files, fileless, mention: ctx.mention, defaultBranch: t.defaultBranch, empty: "The engine named no tests for this change, so nothing ran." });
      await ctx.github.updateCheckRun(checkId, { status: "completed", conclusion: "neutral", output: { title: `${headline({ impacted: rows })} · nothing ran`, summary } });
      clearPending(p);
      return { ...base, deferred: false, results: [], picture: `for ${sha7(head)} · ${headline({ impacted: rows, results: [] })}`, report: summary };
    }

    const policy = await policyFor(p, config, decision.args?.policy ?? null);
    const logsPath = join(p.stateDir, `testrun-${ctx.number}-${Date.now()}.ndjson`);
    await waitForTurn(ctx, t);
    let app = null;
    if (config.app) {
      await t.progress([`Starting the PR's app (${config.app.start})…`], { force: true });
      app = await startApp({ ...config.app, cwd: p.cwd, pidFile: join(p.stateDir, "app.pid"), timeoutMs: ctx.appTimeoutMs ?? config.app.timeoutMs ?? APP_TIMEOUT_MS, log: ctx.log, env: p.appEnv(), workRoot: p.workRoot });
    }
    let run;
    try {
      await t.progress([`Running ${selection.length} test${selection.length === 1 ? "" : "s"}…`], { force: true });
      await ctx.onTestrunStart?.();
      const args = testrunArgs({ paths: selection.map((r) => r.path), heal: config.heal, parallel: config.parallel, url: config.app?.url ?? null, policy: policy.configured && policy.supported && !policy.missing ? policy.abs : null });
      run = await runTestrun({ kane: p.kane, cwd: p.cwd, args, outFile: logsPath, onMember: (members, started) => t.progress(progressLines(selection, members, started)) });
    } finally {
      await app?.stop();
    }
    const results = selection.map((r) => resultOf(r, run.members.get(r.path)));
    await t.progress([...progressLines(selection, run.members), "", "All tests finished; posting the result once the evidence is uploaded."], { force: true });
    p.deferred = true;
    return {
      ...base,
      // a test authored by this run has its case only now
      rows: withCases(rows, p.cwd),
      impacted: withCases(impacted, p.cwd),
      deferred: true,
      results,
      picture: `for ${sha7(head)} · ${headline({ impacted: rows, results })}`,
      policy,
      verdict: run.verdict,
      runError: run.error,
      evidencePath: run.evidencePath,
      logsPath,
      files,
      fileless,
      durationS: typeof run.summary?.duration_s === "number" ? run.summary.duration_s : null,
      policyDoc: policyDocOf(policy, run.verdict),
    };
  } catch (e) {
    if (checkId) {
      const msg = e instanceof PipelineError ? e.message : "kane hit an error before the tests finished.";
      await ctx.github.updateCheckRun(checkId, { status: "completed", conclusion: e.conclusion ?? "failure", output: { title: "kane couldn't run the tests", summary: msg } }).catch(() => {});
      clearPending(p);
    }
    throw e;
  }
}
