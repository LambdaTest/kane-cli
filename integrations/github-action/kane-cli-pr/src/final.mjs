// The final comment's run report, in its approved layout: scorecard, To merge, Tests, Policy,
// Why these tests, Evidence, Try next, footer. Every value comes from the run.
import { icon, alert, tryNext } from "./look.mjs";

export const MASCOT_URL = "https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/assets/kane-mascot.png";
/** The first line of every kane comment, working and final. */
export const HEADER = `## <img src="${MASCOT_URL}" width="30" height="23" align="absmiddle" alt=""> kane-cli · gate-keeper`;
export const EVIDENCE_VIEWER = "https://evidence.lambdatest.com/";
export const MAX_SQUARES = 10;
export const MAX_FILES = 4;
export const MAX_POLICY_YAML = 6000;

const FAILING = new Set(["failed", "broken", "interrupted"]);
const cell = (s) => String(s ?? "").replace(/\r?\n/g, " ").replace(/\|/g, "\\|").trim();
const nameOf = (r) => r.title || r.test;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const evidenceLink = (repo, artifactId) => `${EVIDENCE_VIEWER}?pack=gh-artifact:${repo}/${artifactId}`;

/** "2 m 05 s", "41 s". */
export function duration(s) {
  if (typeof s !== "number" || !Number.isFinite(s)) return null;
  const t = Math.round(s);
  return t < 60 ? `${t} s` : `${Math.floor(t / 60)} m ${String(t % 60).padStart(2, "0")} s`;
}

/** Counts over the run's rows and results. */
export function tally(rows, results) {
  const byTest = new Map((results ?? []).map((r) => [r.test, r]));
  const ran = (results ?? []).filter((r) => r.verdict !== "not_run");
  return {
    byTest,
    impacted: rows.filter((r) => r.new === false).length,
    added: rows.filter((r) => r.new === true).length,
    ran: ran.length,
    failed: ran.filter((r) => FAILING.has(r.verdict)).length,
    passed: ran.filter((r) => r.verdict === "passed").length,
    healed: ran.filter((r) => r.healed === true).length,
  };
}

/**
 * True only for a real verdict: a policy applied, a verdict event naming it, and its gates read
 * from the verdict file. Anything less shows no policy in the scorecard, no alert, no Policy section and no check.
 */
export function hasVerdict(policy, verdict, doc) {
  return Boolean(policy?.configured && policy.supported && !policy.missing && verdict?.policies?.[0] && !verdict.error && doc?.gates?.length);
}

const policyIdOf = (policy, verdict, doc) => verdict?.policies?.[0]?.id ?? doc?.id ?? policy?.path;
const RESULT = { pass: ["passed", "Passed"], fail: ["failed", "Failed"] };

/** The blocking gates that failed, from the verdict file. */
const failedBlocking = (doc) => (doc?.gates ?? []).filter((g) => g.severity !== "warning" && (g.status === "fail" || g.status === "errored"));

/**
 * The scorecard: one table row of numbers over their labels (impacted, new, failing or passing,
 * healed, policy). Before a run the policy reads "Not run".
 */
export function scorecard({ rows, results, ran, policy, verdict, policyDoc }) {
  const t = tally(rows, results);
  const cells = [[`${t.impacted}`, "impacted"], [`${t.added}`, "new in PR"]];
  if (ran) {
    cells.push(t.failed > 0 ? [`${icon("failed")} ${t.failed}`, "failing"] : [`${icon("passed")} ${t.passed}`, "passing"]);
    if (t.healed > 0) cells.push([`${icon("healed")} ${t.healed}`, "healed"]);
    if (hasVerdict(policy, verdict, policyDoc)) {
      const [status, word] = RESULT[verdict.result] ?? ["warning", "Errored"];
      cells.push([`${icon(status)} ${word}`, `policy \`${cell(policyIdOf(policy, verdict, policyDoc))}\``]);
    }
  } else if (policy?.configured) cells.push(["Not run", "policy"]);
  return [`| ${cells.map(([v]) => `**${v}**`).join(" | ")} |`, `|${":---:|".repeat(cells.length)}`, `| ${cells.map(([, l]) => l).join(" | ")} |`].join("\n");
}

/**
 * The verdict alert above the answer; null unless a policy judged the run. Red CAUTION when
 * the policy failed or errored, green TIP when it passed.
 */
export function verdictAlert({ rows = [], results, policy, verdict, policyDoc }) {
  if (!hasVerdict(policy, verdict, policyDoc)) return null;
  const t = tally(rows, results);
  const id = `\`${cell(policyIdOf(policy, verdict, policyDoc))}\``;
  if (verdict.result === "pass") return alert("TIP", `**Clear to merge.** ${t.passed} of ${plural(t.ran, "test")} passed, and the ${id} policy passed.`);
  if (verdict.result !== "fail") return alert("CAUTION", `**Merge blocked.** The ${id} policy couldn't judge this run.`);
  if (t.failed > 0) return alert("CAUTION", `**Merge blocked.** ${t.failed} of ${plural(t.ran, "test")} failed, so the ${id} policy failed.`);
  const n = failedBlocking(policyDoc).length;
  return alert("CAUTION", `**Merge blocked.** The ${id} policy failed: ${plural(n, "blocking gate")} didn't pass.`);
}

export const MAX_TODO = 5;

/** To merge (policy failed) or To fix: a task list of the failing tests and failed blocking gates; null when nothing failed. */
export function toMerge({ rows, results, ran, policy, verdict, policyDoc }) {
  if (!ran) return null;
  const t = tally(rows, results);
  const failing = rows.filter((r) => FAILING.has(t.byTest.get(r.test)?.verdict));
  const judged = hasVerdict(policy, verdict, policyDoc);
  const gates = judged ? failedBlocking(policyDoc) : [];
  if (!failing.length && !gates.length) return null;
  // what went wrong is in the Tests table right under this, so an item names the test only
  const items = failing.slice(0, MAX_TODO).map((r) => `- [ ] Fix the change, or update **${cell(nameOf(r))}** if the new behaviour is intended`);
  if (failing.length > MAX_TODO) items.push(`- [ ] ${plural(failing.length - MAX_TODO, "more failing test")}`);
  for (const g of gates) items.push(`- [ ] ${cell(g.message || g.id)} · required ${cell(required(g))}, this run ${cell(gateValue(g.metric, g.actual))}`);
  return [judged && verdict.result === "fail" ? "**To merge**" : "**To fix**", ...items].join("\n");
}

/** The Tests row's icon and text. */
function testRow(r, res) {
  if (!r.path) return [icon("skipped"), "no file in this PR, so it didn't run"];
  if (!res || res.verdict === "not_run") return [icon("skipped"), "not run"];
  if (res.verdict === "passed") {
    const heal = res.healed ? " · healed: kane re-recorded a step that no longer matched the page" : "";
    return [icon(res.healed ? "healed" : "passed"), (res.duration_s != null ? `passed in ${duration(res.duration_s)}` : "passed") + heal];
  }
  return [icon(res.verdict), (res.note || res.verdict) + (res.healed ? " · heal tried, still failing" : "")];
}

export function testsSection(rows, results) {
  const t = tally(rows, results);
  const table = [`| | Test | ${t.failed > 0 ? "What went wrong" : "Result"} |`, `|:---:|---|---|`];
  for (const r of rows) {
    const [mark, text] = testRow(r, t.byTest.get(r.test));
    table.push(`| ${mark} | **${cell(nameOf(r))}** | ${cell(text)} |`);
  }
  const head = `<b>Tests</b> · ${t.ran} ran · ${t.failed} failed`;
  // shown when something failed: the failures are what the reader came for (GitHub drops <details open>)
  if (t.failed > 0) return [head, ``, ...table].join("\n");
  return [`<details>`, `<summary>${head}</summary>`, `<br>`, ``, ...table, `</details>`].join("\n");
}

function squares(list, byTest) {
  const marks = list.map((r) => {
    const v = byTest.get(r.test)?.verdict;
    return icon(FAILING.has(v) ? "failed" : v === "passed" ? "passed" : "skipped");
  });
  return marks.length > MAX_SQUARES ? `${marks.slice(0, MAX_SQUARES).join("")} +${marks.length - MAX_SQUARES}` : marks.join("");
}

/** Requirements (use cases) → their tests, in first-seen order; tests with none go to "Other matches". */
export function requirementGroups(rows) {
  const groups = new Map();
  const other = [];
  for (const r of rows) {
    const ucs = (r.use_cases ?? []).filter((u) => u && (u.title || u.id));
    if (ucs.length === 0) other.push(r);
    for (const u of ucs) {
      const key = String(u.id ?? u.title).toLowerCase();
      if (!groups.has(key)) groups.set(key, { title: u.title || u.id, tests: [] });
      if (!groups.get(key).tests.includes(r)) groups.get(key).tests.push(r);
    }
  }
  return { groups: [...groups.values()], other };
}

const fileList = (files) => {
  const shown = files.slice(0, MAX_FILES).map((f) => `\`${f}\``);
  return files.length > MAX_FILES ? `${shown.join(", ")} +${files.length - MAX_FILES} more` : shown.join(", ");
};

/** The one muted line for matches with no file in this repository; null when there are none. */
export function filelessNote(n) {
  if (!n) return null;
  return n === 1 ? "<sub>1 more matched test isn't in this repository, so it wasn't run.</sub>" : `<sub>${n} more matched tests aren't in this repository, so they weren't run.</sub>`;
}

export function whySection({ rows, results, ran, files = [], fileless = 0, defaultBranch = "main" }) {
  const t = tally(rows, results);
  const { groups, other } = requirementGroups(rows);
  const k = groups.length;
  const lines = [`<details>`, `<summary><b>Why these tests</b> · the change touches ${k} requirement${k === 1 ? "" : "s"}</summary>`, `<br>`, ``];
  lines.push(`${files.length ? `This PR changes ${fileList(files)}. ` : ""}kane matched that change to the requirements each test verifies:`, ``);
  const reasonOf = (r) => {
    const s = String(r.reason ?? "").replace(/\s+/g, " ").trim();
    return s ? ` — <i>${cell(s.length > 220 ? s.slice(0, 219) + "…" : s)}</i>` : "";
  };
  const item = (r) => `  - ${cell(nameOf(r))}${r.path ? "" : " *(no file in this PR)*"}${reasonOf(r)}`;
  for (const g of groups) {
    const f = g.tests.filter((r) => FAILING.has(t.byTest.get(r.test)?.verdict)).length;
    const status = ran ? ` — ${squares(g.tests, t.byTest)} ${f} of ${g.tests.length} failing` : ` — ${g.tests.length} test${g.tests.length === 1 ? "" : "s"}`;
    lines.push(`- **${cell(g.title)}**${status}`, ...g.tests.map(item));
  }
  if (other.length) lines.push(`- **Other matches**${ran ? ` — ${squares(other, t.byTest)}` : ""}`, ...other.map(item));
  lines.push(``);
  const n = t.impacted;
  const m = t.added;
  const branch = `\`${defaultBranch}\``;
  if (m === 0) lines.push(`All ${n} test${n === 1 ? "" : "s"} already exist${n === 1 ? "s" : ""} on ${branch}, so ${n === 1 ? "it counts" : "they count"} as impacted (none are new in this PR).`);
  else if (n === 0) lines.push(`All ${m} test${m === 1 ? " is" : "s are"} new in this PR (none exist on ${branch} yet).`);
  else lines.push(`${n} test${n === 1 ? "" : "s"} already exist${n === 1 ? "s" : ""} on ${branch}, so ${n === 1 ? "it counts" : "they count"} as impacted; ${m} ${m === 1 ? "is" : "are"} new in this PR.`);
  const note = filelessNote(fileless);
  if (note) lines.push(``, note);
  lines.push(`</details>`);
  return lines.join("\n");
}

export function evidenceSection({ path, repo, artifactId, artifactName, viewerUrl, ran }) {
  const parts = ["**Evidence**"];
  if (viewerUrl) parts.push(`[Open the evidence viewer](${viewerUrl})`);
  if (!path) parts.push("No evidence pack was produced for this run.");
  else if (!artifactId) parts.push("The evidence pack wasn't uploaded (see the workflow run).");
  else {
    parts.push(`[Open the evidence pack](${evidenceLink(repo, artifactId)})`);
    parts.push(`screenshots, network and console for every step of all ${plural(ran, "test")} · kept 30 days${artifactName ? ` · artifact \`${artifactName}\`` : ""}`);
  }
  return parts.join(" · ");
}

const RATE = /(^|\.)(pass_rate|[a-z_]*_rate|percentage)$/;
const UNIT = [
  [/(^|\.)totals\.(failed|broken|skipped|passed|tests)$|^failures\.count$/, (m) => ` ${m.match(/(failed|broken|skipped|passed|tests|count)$/)[1].replace("count", "failures")}`],
  [/without/, () => " without"],
];

/** A gate value in the metric's words: 0 → "0 failed", 1 → "100 %". */
export function gateValue(metric, v) {
  if (v === null || v === undefined) return "–";
  if (Array.isArray(v)) return v.map((x) => gateValue(metric, x)).join("–");
  if (typeof v === "number" && RATE.test(metric ?? "")) return `${Math.round(v * 1000) / 10} %`;
  const unit = UNIT.find(([re]) => re.test(metric ?? ""));
  return `${typeof v === "object" ? JSON.stringify(v) : v}${unit && typeof v === "number" ? unit[1](metric) : ""}`;
}

/** The Required cell from the gate's operator. */
export function required(g) {
  const v = gateValue(g.metric, g.expected);
  // a bound that can't be passed any other way reads as the value itself (≥ 100 % is 100 %, ≤ 0 is 0)
  if (g.op === "min") return RATE.test(g.metric ?? "") && g.expected === 1 ? v : `≥ ${v}`;
  if (g.op === "max") return g.expected === 0 ? v : `≤ ${v}`;
  if (g.op === "in") return `one of ${v}`;
  return v;
}

const GATE_STATUS = { pass: "passed", fail: "failed", warn: "warning", errored: "warning" };

const gateTable = (gates) => [
  "| | Gate | Required | This run |",
  "|:---:|---|:---:|:---:|",
  ...gates.map((g) => `| ${icon(GATE_STATUS[g.status] ?? "warning")} | ${cell(g.message || g.id)}${g.severity === "warning" ? " *(warning)*" : ""} | ${cell(required(g))} | ${cell(gateValue(g.metric, g.actual))} |`),
];

/**
 * The Policy section; null when no policy is configured. `doc`: {id, path, yaml, gates[] from
 * the verdict file} gathered in the run step. Only the gates that didn't pass show; the rest,
 * and the policy file, are folded.
 */
export function policySection({ policy, verdict, doc, repo, defaultBranch = "main" }) {
  if (!hasVerdict(policy, verdict, doc)) return null;
  const v = verdict.policies[0];
  const id = v.id ?? doc.id ?? policy.path;
  const [status, word] = RESULT[v.result] ?? ["warning", "Errored"];
  const gates = doc?.gates ?? [];
  const blocking = gates.filter((g) => g.severity !== "warning");
  const fb = gates.length ? failedBlocking(doc).length : (v.failed_gate_ids ?? []).length;
  const head = `**Policy \`${id}\`** · ${icon(status)} ${word.toLowerCase()}`;
  const lines = [fb > 0 ? `${head} · ${fb} of ${gates.length ? blocking.length : v.counts?.total ?? fb} blocking gates failed, so the \`kane-cli / policy\` check blocks the merge` : `${head} · all blocking gates passed`];
  const shown = gates.filter((g) => g.status !== "pass");
  if (shown.length) lines.push("", ...gateTable(shown));
  else if (!gates.length && (v.failed_gate_ids ?? []).length) lines.push("", `Failed gates: ${v.failed_gate_ids.map((g) => `\`${g}\``).join(", ")}`);
  const passedN = gates.length - shown.length;
  if (gates.length || doc?.yaml) {
    const label = [passedN ? `${plural(passedN, "gate")} passed` : null, "all gates and the policy file"].filter(Boolean).join(" · ");
    const body = [`<details>`, `<summary>${label}</summary>`, `<br>`, ``];
    if (gates.length) body.push(...gateTable(gates), ``);
    if (doc?.yaml) {
      const url = `https://github.com/${repo}/blob/${defaultBranch}/${policy.path}`;
      body.push(`<code>${policy.path}</code> on <code>${defaultBranch}</code> · [open the file](${url})`, ``, "```yaml", doc.yaml.replace(/```/g, "ˋˋˋ").trimEnd(), "```");
    }
    body.push(`</details>`);
    lines.push("", ...body);
  }
  return lines.join("\n");
}

/** "why did “Apply SPRING2026 without changing…” fail?" */
const shortTitle = (s, max = 40) => {
  const t = String(s ?? "").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 20 ? cut.lastIndexOf(" ") : max).trimEnd()}…`;
};

/** The muted last line: the commit, how long, the run. */
export function footer({ sha, durationS, runUrl, runId }) {
  const parts = [`kane-cli · ran on \`${String(sha ?? "").slice(0, 7)}\`${duration(durationS) ? ` in ${duration(durationS)}` : ""}`];
  // the workflow run's id: `gh run download <id> -n <evidence artifact>` fetches the pack
  if (runId) parts.push(`run ${runId}`);
  if (runUrl) parts.push(`[run log](${runUrl})`);
  return `<sub>${parts.join(" · ")}</sub>`;
}

/** Try next for a run report: what fits what just happened. */
export function nextAsks({ rows, results, ran, policy }) {
  const t = tally(rows, results);
  if (!ran) {
    const runnable = rows.filter((r) => r.path);
    if (!runnable.length) return [];
    const asks = [["run them", `run ${runnable.length === 1 ? "the 1 test" : `the ${runnable.length} tests`}${policy?.configured ? " and judge the policy" : ""}`]];
    asks.push([`why is “${shortTitle(nameOf(runnable[0]))}” impacted?`, "the requirement behind it"]);
    return asks;
  }
  const firstFailed = rows.find((r) => FAILING.has(t.byTest.get(r.test)?.verdict));
  if (firstFailed) return [["rerun the failed ones", "after you push a fix"], [`why did “${shortTitle(nameOf(firstFailed))}” fail?`, "kane reads the evidence"]];
  return [["chart the results", "a chart of this run"], ["what else could this PR break?", "tests beyond the impacted ones"]];
}

/**
 * The whole run report under kane's answer. `ran` false: an impact-only answer (scorecard, the
 * tests and why, Try next). data: {rows, results, ran, files, policy, verdict, policyDoc,
 * evidence: {path, repo, artifactId}, runError, sha, durationS, runUrl, repo, defaultBranch, mention}.
 * The verdict alert (verdictAlert) goes above the answer, so it isn't part of this.
 */
export function renderRunReport(d) {
  const mention = d.mention ?? "@kane-cli";
  const rows = d.rows ?? [];
  const parts = [scorecard(d)];
  if (d.runError) parts.push(`${icon("warning")} kane-cli: ${cell(d.runError)}`);
  const todo = toMerge(d);
  if (todo) parts.push(todo);
  if (d.ran) parts.push(testsSection(rows, d.results));
  const pol = d.ran ? policySection({ policy: d.policy, verdict: d.verdict, doc: d.policyDoc, repo: d.repo, defaultBranch: d.defaultBranch }) : null;
  if (pol) parts.push(pol);
  // a rerun of named or failed tests carries no requirements: no Why section saying "0 requirements"
  const hasRequirements = rows.some((r) => (r.use_cases ?? []).length);
  if (hasRequirements) parts.push(whySection(d));
  else if (!rows.length) parts.push([d.empty ?? "The engine named no tests for this change.", filelessNote(d.fileless)].filter(Boolean).join("\n\n"));
  if (d.ran) parts.push(evidenceSection({ ...(d.evidence ?? {}), ran: tally(rows, d.results).ran }));
  const asks = nextAsks({ rows, results: d.results, ran: d.ran, policy: d.policy });
  if (asks.length) parts.push(tryNext(asks, mention));
  if (d.ran) parts.push(footer({ sha: d.sha, durationS: d.durationS, runUrl: d.runUrl, runId: d.runId }));
  return parts.join("\n\n");
}
