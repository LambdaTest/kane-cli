<!-- kane-cli skill reference: testrun (batch execution of _test.md files, locally or on the cloud grid with --remote; mobile members included) -->

# Batch Runs with testrun

`kane-cli testrun run` executes many **authored** `_test.md` files as one execution: one summary, one exit code, one sealed evidence pack for the whole suite.

## When to use testrun (vs. anything else)

- The user has **two or more saved `_test.md` tests** to run → `kane-cli testrun run`. Do NOT hand-roll a bash loop or spawn parallel `testmd run` processes — testrun does isolation, pooling, and a single rollup for you.
- One test → `kane-cli testmd run` (`references/testmd.md`).
- Multiple ad-hoc `run` objectives (not saved tests) → `references/parallel.md` still applies.
- A **mobile** `_test.md` (Android emulator / iOS simulator) is a normal member: locally it needs a mac-arm64 host with the mobile setup and `--device-name`/`--os-version` (or the file's `device_name:`/`os_version:`); with `--remote` it runs on a grid emulator/simulator **from any machine**. Read `references/mobile.md` (§Remote) for the device catalog and app rules.
- A **real-device** `_test.md` (`target: android|ios`) runs from **any machine**, locally or with `--remote`. Each member opens its own hub session, so `--parallel` is allowed — but only up to the account's real devices (KaneAI Max = **one**: keep `--parallel 1`; extra sessions queue up to 15 min, then fail). With `--remote` it is a HyperExecute job on **Linux** runners. Read `references/mobile.md` §Real devices.
- The user wants the suite on the **cloud grid** (no local Chrome, or a mobile suite from a non-Mac / a Mac without Xcode or Android Studio) → `kane-cli testrun run … --remote --agent` (`references/testrun-remote.md`).

## Command

```bash
kane-cli testrun run [paths...] [flags] --agent
```

`[paths...]` is optional — omit it to auto-discover every `*_test.md` under the cwd. Explicit paths must end in `_test.md`.

| Flag | Purpose | Default |
|---|---|---|
| `--match <regex>` | Filter candidates by project-relative path regex | The path is as the OS writes it: `tests/app/` on macOS and Linux, `tests\app\` on Windows. Quote the regex with double quotes in cmd.exe; single quotes are literal there. |
| `--tags <list>` | ANY-match on frontmatter `tags:` (repeatable or comma-separated, case-insensitive) | — |
| `--parallel <n>` | Worker count; each desktop worker gets an isolated Chrome with a fresh temp profile | `1` |
| `--on-failure <mode>` | `continue` (run everything) \| `fail-fast` (stop dispatching new replays after a failure; tests with no recording yet are still all written, in the pass after the replays) | `continue` |
| `--override-start-url <url>` | Every test starts at this address instead of the one it recorded: a preview build, or `http://localhost:<port>`. It replaces an `Open https://…` that starts the first step, so the files don't need editing. Later navigations and URL checks stay as they are. A test that heals and passes saves the new start: add `--local` (0.11.0+) to write nothing back. With `--remote`, `localhost` needs a tunnel (`references/tunnel.md`) | off |
| `--name <label>` | Run title in the dashboard | derived |
| `--dry-run` | Print the plan (members + preflight failures) and exit; runs nothing | off |
| `--no-adaptive-heal` | Disable default adaptive healing after replay failure | healing enabled |
| `--bug-detection <mode>` | `off`\|`stop`\|`continue`, passed through to authoring members | config (`off`) |
| `--headless` | Headless Chrome — use in CI | off |
| `--remote [backend]` | Dispatch the suite to the HyperExecute grid instead of local Chrome / local devices (default backend `hyper`); needs `kane-cli plugin install remote-execution`. `references/testrun-remote.md` | off |
| `--device-name <name>` | Device for the mobile members: as `kane-cli devices list --target <kind>` prints it locally, or a grid catalog device (`devices list … --remote`) with `--remote`; for real-device members a name or pattern from `devices list --target android\|ios --remote`. Validated before dispatch | members' `device_name:` (real devices: else the hub picks) |
| `--os-version <version>` | OS version for the mobile members (`14`, `17.5`); alone = any device on that version | members' `os_version:` |
| `--tunnel` / `--tunnel-name <name>` | *(0.10.3+)* Real-device members route through the person's running LT tunnel, to reach a private or local backend; *(0.10.18+)* with `--remote`, web members do too. The name implies `--tunnel`. Emulator and simulator members, and web members run locally, ignore it. With `--remote`, LT must be started with `--env ht-prod`. Which tunnel each run needs: `references/tunnel.md` | off |
| `--var-env <name>` | *(0.11.0)* The environment for every member, such as `staging`; beats each file's `var_env:`. `references/test-data.md` | each file's `var_env:`, then the saved default |
| `--geolocation <code>` | *(0.11.0)* Every member's traffic comes from a country or city. `references/testrun-remote.md` §From another country | off |
| `--username` / `--access-key` | Basic auth | active profile |
| `--policy <file>` | (0.10.0+) Judge the suite's sealed pack against this policy YAML (repeatable; never comma-join). Linted after the plan, dry run too: an error is exit 2 before anything runs. With `--remote` the laptop judges the consolidated pack. `references/policy.md` | — |
| `--policy-id <id>` | (0.10.0+) The same with a Test Manager policy, latest version (repeatable; id from `kane-cli policy list --agent`) | — |

## Preflight (why members get rejected)

All members must share one org + project. Members need **not** have a recording: the run writes such a test in its author pass, and the evidence consolidates afterwards (best-effort). Failure reasons on the plan:

| Reason | Plain-language meaning | What to tell the user |
|---|---|---|
| `org_mismatch` | Different organisation than the other tests | "Check `kane-cli testmd status <path>` — it belongs to another org" |
| `project_mismatch` | Different project than the other tests | *(0.10.0+)* the run also emits `error` `PROJECT_MISMATCH` with `projects[]` (`project_id`, `name`, `this_folder`, `tests`) and a `next` that runs this folder's project's tests by path: run it, and tell the person which tests belong to the other project |

If **any** member fails preflight, the plan is invalid: nothing runs, exit `2`. *(In a folder linked to a shared project, from the release that carries it)* the run then emits `error` `PLAN_INVALID`
with `offenders[{path, failure}]`, and `testrun_done{overall_status:"refused"}`; `PROJECT_MISMATCH` is followed by the
same `testrun_done`; a folder with no tests gives `error` `NO_TESTS` ("no tests here yet") with `next`
`kane-cli context pull --mode agent`; and a `--match` or `--tags` that selects none of the folder's tests gives `NO_TESTS`
("no *_test.md files selected") with no `next`: fix the filter. Everywhere else, and on 0.10.0, an invalid plan ends
after `testrun_plan` (and, for a mix of projects, its `PROJECT_MISMATCH` `error` above) with no `testrun_done`: read the
exit code and each member's `failure`. Suggest `--dry-run` to preview the plan cheaply before a big run. Preflight also checks variables. A `{{name}}` with no value is a warning: the member stays in the plan (`valid` does not look at variables), and the run types the name as written unless a step sets it first. The check covers every step of the member, replayed ones included. `testrun run` has no `--variables` flag, so fill the pool file (`.testmuai/variables/*.json`) or the member's own `variables:` frontmatter first. *(0.11.0)* An explicit `{{environment.x}}`, `{{global.x}}`, `{{secrets.user.x}}`, `{{secrets.env.x}}` or `${x}` that exists nowhere stops the whole suite, exit `2`, `code: "TEST_DATA_MISSING"` (`references/test-data.md`).

## Designed tests in a shared project

In a folder linked to a shared project, a designed test runs on its scenario's Test Manager case, its first run costs credits, and it can stop before the browser opens. Read `references/shared-runs.md` before you run one.

## On the cloud grid, or from another country

Read `references/testrun-remote.md` before you add `--remote` or `--geolocation`.

## NDJSON events (agent mode)

All typed; stdout; one JSON object per line. **Local completion: `testrun_done`. With `--remote`, keep reading through `remote_done` and process exit; preflight refusals or dry runs may exit without that wrapper event.**

| `type` | Payload | Notes |
|---|---|---|
| `testrun_plan` | `members: [{path, test_id?, tags, failure?, unresolved?}]`, `valid`, `parallel`, `parallel_clamped?` | If `valid: false`, treat as immediate failure — report each member's `failure` reason; a `warning` may still follow before the process exits. `unresolved[]` lists the member's `{{name}}`s with no value; `valid` does not look at it. One `warning` event with `code: "unresolved_variables"` follows the plan (schema in `references/parsing.md`) and the run goes ahead. |
| `testrun_start` | `execution_id`, `members` (paths), `parallel` | |
| `testrun_member_start` | `path`, `test_id?`, `session_id`, `log_path` | A saved test started. `log_path` is the absolute path of that test's own event log (see **Each test's own log** below). |
| `testrun_member_end` | `path`, `test_id?`, `status`, `duration_s`, `session_id`, `log_path`, `failure?: {message, step_index?}` | `status` ∈ `passed \| failed \| broken \| interrupted`. `failure` is present when the test did not pass: use it for the "where" and "why" of the failed-tests table. |
| `testrun_authored_member_start` / `testrun_authored_member_end` | same fields as the two rows above | A test that had no recording yet is authored in a separate pass after the replays. Treat the end event exactly like `testrun_member_end`. `path` can be relative here and absolute elsewhere: match tests by file name. |
| `testrun_progress` | `running: [paths]`, `pending`, `done`, `total` | Fires on every test start and end, never on a timer. It counts the replay pass only, so take the suite's size from `testrun_plan.members`, not from `total`. Informational: the rollup still comes from `testrun_summary`. |
| `testrun_investigations_wait` | `count` | Failed replays left investigations running; the coordinator waits before sealing. Narrate as "investigating N failures". |
| `testrun_evidence_ingest` | `status: "ok"\|"failed"`, `evidence_id`, `stage?` | Pack published to the dashboard. Absent when publish is skipped. |
| `testrun_summary` | `totals: {tests, passed, failed, broken, skipped, authored}`, `duration_s`, `upload`, `cancelled`, `execution: {id, status}` | Build the rollup table from this. |
| `verdict` | `evidence_id`, `result: pass\|fail\|errored`, `exit_code`, `policies: [{id, result, failed_gate_ids, errored_gate_ids, file, …}]`, `error?` | Only with `--policy` / `--policy-id`, after the pack is judged and before `testrun_summary`. On `--remote`, before `remote_done`. Schema: `references/policy.md` §4 |
| `testrun_done` | `execution_id`, `overall_status: "passed"\|"failed"\|"cancelled"` (`"refused"` for an invalid plan in a linked folder), `coverage?: {status, pct?}` | Local completion; remote runs continue through `remote_done`. `coverage` repeats the run's coverage figure (`pct` only when `status` is `written`). |

### Each test's own log, and `--stream-members`

A suite's stdout stays small on purpose: it reports each test's start and end, not the steps inside it. Every test's full event stream (the same events `testmd run` prints, `references/testmd.md`) is written to its own log, and the start and end events name it in `log_path`.

- **To diagnose a failed test, read only that test's `log_path`** (and its failure record in the evidence pack). That keeps your context small.
- **Do not pass `--stream-members` by default.** The flag prints every test's events on the suite's stdout, each wrapped as `{"type":"testrun_member_event","member":{"index","path","test_id?"},"event":{...}}` (`member.index` is the 0-based position in `testrun_plan.members`). On a 12-test suite that is a few hundred lines you would have to read for nothing. Use it only when the person explicitly wants the full stream, for example in a CI log.
- Every line also carries `v` and `ts`, and the first line is `stream_start` (`references/parsing.md`).

Parsing strategy:

```text
for each line:
  if type === "testrun_done"          → capture suite outcome; remote runs keep reading
  if type === "remote_done"           → capture remote status, exit and sessions_path
  if type === "testrun_plan" && !valid → report offenders, expect exit 2
  if type === "warning" && code === "unresolved_variables" → name the variables with no value (references/parsing.md); the run continues; ignore other warning codes
  if type === "testrun_member_end" or "testrun_authored_member_end" → note per-member outcome
  if type === "testrun_summary"       → capture totals for the rollup
  if type === "verdict"               → capture the policy result (references/policy.md §4); testrun_done stays the tests' status
  else                                → informational; narrate sparingly
```

## Presenting results (same discipline as SKILL.md §1)

Never expose event/field names. After completion and process exit (`remote_done` for dispatched remote runs), render the **suite card from `references/cards.md` §8**: the rollup table, then a failed-tests table that lists only the tests that did not pass, with where and why from each end event's `failure`. Cloud grid runs add the device and job rows.

```markdown
| | |
|-------|-------|
| 🟢 **Suite** | 12 of 12 passed |
| ⏱️ **Duration** | 4m 44s |
| 🧪 **Tests** | 12 passed · 0 failed · 0 broken · 0 skipped |
| 📁 **Evidence** | One pack for the whole suite · want to open it? |
| ➡️ **Next** | <two things you can do right now> |
```

Don't list passing tests individually. If the pack published, mention the run is visible in the dashboard. To diagnose a failed test, read that test's own `log_path`, not the whole suite's output.

## Exit codes

`0` all members passed · `1` at least one failed/broken · `2` usage / invalid plan / auth (nothing ran) · `3` cancelled (Ctrl-C — no new members start, running ones are stopped, and the pack still seals with what finished).

With `--policy` / `--policy-id`: a bad policy is `2` before anything runs; when every member passed, a failing verdict exits `1` and an errored verdict `3`; a run that already failed or was cancelled keeps its code. Tell an errored verdict from a cancel by the `verdict` event.

## In CI

```yaml
- run: npm install -g @testmuai/kane-cli
- run: kane-cli testrun run --headless --agent --username "$LT_USERNAME" --access-key "$LT_ACCESS_KEY"
  env:
    LT_USERNAME: ${{ secrets.LT_USERNAME }}
    LT_ACCESS_KEY: ${{ secrets.LT_ACCESS_KEY }}
```

- The runner needs Chrome. If it can't have one, use `--remote`: no Chrome, no `--headless`.
- The exit code decides the job. Keep `.testmuai/evidence/` as an artifact, passed or failed.
- The `output-<name>/` folders must be committed. Without the recordings every job writes the steps again and spends credits.
- To test the pull request's own build, start it in the job and add `--override-start-url <its address> --local`.
- Gate on more than pass or fail with `--policy` (`references/policy.md`).

## Evidence & debugging

The suite produces **one** sealed pack, created directly in `<cwd>/.testmuai/evidence/`. Offer it to the user per `references/evidence.md`. Members run silently by design; to see per-member output while debugging, set `KANE_TESTRUN_MEMBER_DEBUG=1` (routes member events to stderr, prefixed `[member]`).

## Execution constraints

Local suites containing any emulator or simulator member require `--parallel 1`; larger values are refused. Real-device members each open their own session, so `--parallel` is allowed up to the plan's devices (§When to use). Isolated Chrome workers apply to desktop members only. Remote suites support grid concurrency via `--parallel N`.

Healing is enabled by default (three shrinking replay windows, then re-authoring of authorable steps). `--no-adaptive-heal` disables it. Retired `--retry`/`--retry-count` only print a notice and have no effect. Replay-only recorded steps retain their recordings even during healing.

Always pass `--agent`: it gives the stream above everywhere, terminal or not. Without it, a terminal shows the human view and then an evidence table that waits for `q` or Esc, so the process never exits by itself: stop it and run again with `--agent`. The first stdout line is `{"type":"stream_start"…}`. An empty stdout with a message on stderr is a usage error: read it. Dry-run validates a plan, not runtime authentication or browser/device readiness. Always observe process exit, including paths without a normal completion event.
