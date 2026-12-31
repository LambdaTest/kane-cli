<!-- Read this when the user wants to save, persist, version-control, or re-run a browser test. Owns _test.md file format, replay/cascade rules, testmd subcommands, and parse errors. -->

# Saving & Replaying Tests with testmd

The §3 `run` command is the **primary** mode — one-shot, ephemeral. `testmd` is the **secondary** mode: tests live as `_test.md` files on disk, each step is cached on the first run, and every later run **replays from cache**, which mostly avoids the authoring cost.

Use `testmd` whenever the user wants the test to persist. The decision is binary — once a test exists as a file, every later invocation is `testmd run`, never `run`.

> **Mobile test?** `target: emulator|simulator` in the frontmatter — with the app as its own root `app:` key — makes a `_test.md` drive a native app on an Android emulator or iOS simulator (macOS Apple Silicon); `target: android|ios` drives a real device in the TestMu AI cloud from any machine (`no_reset:` refused); `chrome`/`cdp`/`ws` on the same key is the browser. Read `references/mobile.md`.

## When to switch from `run` to `testmd`

| User says | Use |
|---|---|
| "save this test", "commit this", "keep this", "add this to the suite" | `testmd` |
| "regression test", "smoke test", "make this replayable" | `testmd` |
| "this is a test", "test the X flow end-to-end" (suite-shaped) | `testmd` |
| "run this once", "check if X works right now", "try X" | `run` (§3) |
| "search for", "click", "fill", "verify" (one-shot) | `run` (§3) |

If unclear, ask: "Do you want me to save this test so you can re-run it later?"

## Quick start

Write the file (any path; filename must end in `_test.md`). In a folder linked to a shared project, read `shared-projects.md` §9 first.

```markdown
---
mode: testing
max_steps: 30
---

# Amazon search

## Open Amazon
Open https://www.amazon.com.

## Search for headphones
Type "wireless headphones" into the search box and submit.
Verify at least one product result is visible.
```

Run it:

```bash
kane-cli testmd run amazon_test.md --agent
```

> Before the test launches, kane-cli validates the cached project/folder. If none is configured (or the cached one is stale/invalid), the run-startup gate auto-defaults a project/folder and emits a `project_folder_auto_defaulted` event on stdout. Surface it as a one-line note for the user and keep parsing — full handling lives in `references/test-manager.md`.

## File format

Four parts in order:

1. **YAML frontmatter** — between `--- ... ---` at the very top.
2. **`# Title`** — decorative; everything before the first `## ` is ignored.
3. **`## H2` step headings** — one per step. The agent reads the step body; the parser also interprets heading markers for replay-only steps, imports and structured control flow.
4. **Step body** — prose, **or** a single `@import <path>` line, **or** an `@executor <command>` line with an optional script block (§`@executor` script steps). Never mixed. Prose bodies are objectives with the same grammar as `kane-cli run` — for the full pattern catalog (action verbs, assertion analyze methods, checkpoint types, chaining, worked examples), Read `references/objectives-cookbook.md`.

Per-step `yaml` overrides go immediately under the heading, in a fenced block:

````markdown
## Submit the form
```yaml
timeout: 90
optional: true
```
Click submit and verify the confirmation banner.
````

**Frontmatter keys to use:**

| Key | Scope | Description |
|---|---|---|
| `mode` | root | `action` (halts on auth walls) or `testing` (default — pushes through so negative-test assertions can fire) |
| `url` | root | Start URL for the first step (bare domains get `https://`). Overridden by `--url`; falls back to config `default_url`. |
| `tags` | root | Labels for batch selection: YAML list, `[a, b]`, or bare `a, b`. Trimmed, lowercased, deduped. Selected with `testrun --tags` (`references/testrun.md`); shown by `testmd list`. Empty → parse error; per-step → parse error. |
| `max_steps` | root + step | Max agent reasoning steps. Default `50`; a value in the file wins over `--max-steps`. |
| `timeout` | root + step | Not enforced. Limit a run with the `--timeout` flag. |
| `headless` | root | No browser window. |
| `variables` | root + step | `{{name}}` params, same shape as §3, with `secret: true` for credentials. Counts as a value for the pre-run check (0.8.12+), even when `value` is empty. A `{{name}}` that is declared nowhere and has no pool value gets a warning before the run starts, and the run types it as written (SKILL.md §3) |
| `parameters` | root | *(0.11.0)* `name: value` defaults for `${name}`; never secret (`references/test-data.md`) |
| `var_env` | root | *(0.11.0)* The environment, such as `staging`, for `{{environment.x}}` / `{{secrets.env.x}}`. `--var-env` wins |
| `global_context` / `local_context` | root + step | Inline Markdown or path |
| `code_export` / `code_language` | root + step | Generate Playwright after the run; language `python` or `javascript` |

Files ending in `_test.md` are tests (valid entry points). Any other `.md` is a helper — reachable only via `@import`.

## The replay & cascade rule (CRITICAL)

On the **first** run of a test, the agent authors each step and saves a recording. On **every later run**, each unchanged step that has a recording replays from it — no authoring agent, so it mostly avoids the authoring cost and runs much faster. A step whose text changed, whose recording is missing, or that failed when recorded is authored again. A replay that heals (below) re-authors the failing steps, so it costs more.

An authorable step replays only if **all** of these hold (replay-only marked steps always require their recording):
- A recording for that step exists,
- Its prose is unchanged since the recording,
- Its `yaml` block is unchanged,
- No earlier step in the file invalidated it.

**Editing step N re-authors authorable steps from N onwards in that file. Replay-only marked steps still replay.** Each step starts where the previous step left off (URL, login, tabs). When step 3 changes, step 4 cannot safely replay against state that no longer exists.

Consequences when editing tests:
- A one-line tweak at the top of a 20-step test re-authors all authorable steps on the next run; replay-only steps keep their recordings.
- To re-record only one step, edit only that step (or steps after it).
- `--author` forces authorable steps to re-author; replay-only marked steps still require their recordings.
- Do not delete output recordings for replay-only marked steps; they cannot be recovered by re-authoring.

## `@import` for reusing flows

Extract a repeating flow (login, setup, cookie banner dismissal) into a helper file:

```markdown
## Sign in
@import ./helpers/login.md
```

Rules:
- A step can import a helper (`.md`), another test (`_test.md`) or a module (`_module.md`).
- Path resolves relative to the **importing file**, not the shell's cwd.
- The step body must be exactly `@import <path>` — no mixed prose, no extra lines.
- The step's `yaml` block may contain **only** `optional` and `variables` (values for `{{names}}` the imported file doesn't declare itself). Other keys are rejected.
- `optional: true` on `@import` is allowed only at the root file, not on a nested import.

Variables and context propagate into helpers. Chrome / `mode` / auth do not (root-only).

Editing a helper re-authors that step in **every test that imports it**, plus everything after the import in those tests. Same cascade rule.

## `@executor` script steps (0.10.17+)

A step whose body starts with `@executor <command>` runs that command on the machine (no agent): kane-cli starts it, captures stdout and stderr, and passes the step on exit `0` plus any `assert:` checks. Use it for what a browser step does badly: seeding or cleaning test data, calling an internal API, querying a database, generating a file, computing a value. **Never** write a browser action as `@executor` (no Playwright or Selenium scripts driving the page): page work stays plain-English steps.

````markdown
## Seed an order
```yaml
executor:
  id: seed                  # names the output + log (executor-seed.log); letters, digits, - _ .
  env:                      # the ONLY way variables reach the script
    REGION: "eu-west"
    API_TOKEN: "{{api_token}}"       # must have a value on this machine for a local run
  timeout: 30               # seconds, default 60; pre_setup gets the same again
  assert:                   # exit (default 0), stdout_contains, stderr_contains
    exit: 0
    stdout_contains: ORDER_ID=
  setup:
    pre_setup: "pip install -q requests"   # bash -c, every run and replay; non-zero fails the step
    runtime: "python 3.11"                 # local: interpreter must be on PATH; --remote: grid runtime
  include: [scripts/seed.py]               # repo-relative files a --remote run must carry
```
@executor python3
```python
import os
print("ORDER_ID=7731")
```
````

Rules (each break is a parse error, exit `2`):
- `@executor` is the **first** line of the body: no prose before it, at most one per step, never with `@import`.
- After the command: nothing, or **one** fenced script block, which is fed to the command on **stdin** (`python3`, `node`, `bash`, `sqlite3 db.sqlite`). Without a block the command runs as-is (`@executor ./scripts/seed.sh --orders 3`).
- The command line is split like shell words but **not run through a shell**: no pipes, `&&`, or `$VAR` there. Put shell logic in a `bash` script block.
- `executor:` keys are only `id`, `env`, `timeout`, `assert`, `setup` (`pre_setup`, `runtime`), `include`. `optional: true` sits beside `executor:`, not under it.
- Runs in the directory kane-cli was started from, with kane-cli's environment plus `env:`. Each step is its own process.

**Variables in `env:`** (the only place `{{name}}` is replaced: never in the command line or the script):
- Local run (authoring and replay): only values on this machine resolve: the test file's `variables:`, `.testmuai/variables/` / `~/.testmuai/kaneai/variables/`, `--variables`, or a value an earlier step stored. Test Manager is **not** read locally: a name with no local value reaches the script as the literal `{{name}}` when authoring and as an empty string on replay (the run warns `unresolved_variables`). Before a first run, make sure every `env:` name has a local value.
- `testrun run --remote`: file-declared variables travel with the file; secrets from variables files are pushed to HyperExecute Secrets; plain ones are Test Manager globals read on the grid.
- Never print a secret: nothing masks script output, and it lands in `stdout.log` / `executor-<id>.log` in the evidence pack. `step.json` records env **names** only.

**Using the output later**: print `NAME=value` lines, then a plain-English step after it reads them, naming the script by `id`: `Store the ORDER_ID from the seed script output as {{order_id}}`, or `Assert the TOTAL from the invoice script output is 118.00`. Give every executor an explicit `id` when a test has more than one. The default id is the heading slug (`## Seed an order` → `seed_an_order`).

**Replay**: an `@executor` step re-runs its command on every replay (never cached); a step that read its output re-reads it with no agent call. Editing the command, script or `executor:` block re-authors from that step on (cascade rule).

**Where the output is**: `Result.md` shows `✓ passed (@executor python3 — 0.9s)`. In the evidence pack: `tests/<id>/steps/<n>-…/stdout.log` (stdout, then `--- stderr ---` and stderr), `step.json` → `executor` block (exit code, each check, `outcome`: `passed | exit_mismatch | assert_failed | timed_out | not_started`, `failure`, env **names** only), and `logs/executor-<id>.log`. During the run: `<tmp>/kaneai/run-*/executor-<id>.log` (`KANE_EXECUTOR_LOG_DIR` overrides).

**Failure messages** (in `Result.md` and `step.json`): `assert failed — exit 1 != expected 0`, `assert failed — stdout missing '…'`, `timed out after 60s`, `command not found: …`, `pre_setup failed (exit N): …`, `runtime not present: …`. Read `stdout.log` before changing the test: it is usually the script, not kane-cli.

**Limits to tell the user**:
- Test Manager marks the test as not runnable in **Classic** test runs (reason `executor`); a Classic run or schedule that includes it is refused. It runs with Evidence Reporting, locally, or with `testrun run --remote`. Removing the `@executor` step and saving a new version clears the mark.
- `kane-cli testmd sync` refuses a test whose executors list `include:` files (the bundle cannot carry them yet); inline scripts sync fine.
- `--remote` preflight refuses `include:` paths that are absolute (`executor_include_absolute`), outside the project (`executor_include_escapes_root`) or missing (`executor_include_missing`).

## Commands

| Command | Use |
|---|---|
| `kane-cli testmd run <path> --agent [flags]` | Run a test |
| `kane-cli testmd list` | List `*_test.md` files under cwd (NDJSON when non-TTY; records include `tags`) |
| `kane-cli testmd status <path>` | Test Manager identity + local-sync state |
| `kane-cli testmd export <path> [--language python\|javascript]` | Write code from existing recordings (no browser launch). An existing export is reused; `--force` writes it again |
| `kane-cli testmd delete <path> --yes` | Local-only delete, on the person's word: removes source + `output-<stem>/`. Does NOT delete from Test Manager. Without `--yes` it refuses (exit 2) |
| `kane-cli testmd sync <path>` | Re-push the test bundle (test + imports + outputs) to the cloud. Rarely needed — it happens automatically after every authored commit; use only to recover a failed auto-sync. |

**Running several tests at once?** Use `kane-cli testrun run` — one execution, one pack, isolated parallel Chromes. Read `references/testrun.md`.

**Flags on `testmd run` that don't exist on §3 `run`:**

| Flag | Default | Description |
|---|---|---|
| `--url <url>` | frontmatter `url:` / config `default_url` | Start URL for the first step. Overrides the `url:` frontmatter key and config `default_url`. |
| `--allow-missing-url` | off | Non-TTY only: start from the browser's current page instead of failing when the first step has no start URL. |
| `--name <name>` | none | Persist the run under this name. Regex `[a-zA-Z0-9_-]+`. |
| `--on-lock-conflict <readonly\|fail\|wait>` | `readonly` | Behavior when another user holds the test's edit lock. `readonly` = runs, but saves no new version of the test (any re-authoring stays local), `fail` = exit 2, `wait` = retry every 30 s until released, with no time limit |
| `--no-adaptive-heal` | healing enabled | Disable adaptive healing after replay failure |
| `--var-env <name>` | the file's `var_env:`, then `ENVIRONMENT_ID` *(0.11.1)*, then the saved default | *(0.11.0)* The environment for this run (`references/test-data.md`) |
| `--geolocation <code>` | none | *(0.11.0)* Real devices: traffic from a country or city (`US`, `US/AL`). Web tests need `testrun run --remote` (`references/testrun.md` §From another country) |
| `--author` | off | Force authorable steps to re-author; replay-only steps still replay |
| `--bug-detection <off\|stop\|continue>` | config (`off`) | Flag suspected product bugs while **authoring** (`stop` halts on a confirmed bug; `continue` records it). Replay failures always investigate regardless. |
| `--policy <file>` / `--policy-id <id>` | none | (0.10.0+) Judge the test's sealed pack against a policy YAML / a Test Manager policy (repeatable). Linted before the run (error = exit 2). A passing run exits `1` on a failing verdict, `3` on an errored one; a `verdict` event precedes `test_md_done`. `references/policy.md` |

Common flags include `--agent`, `--headless`, `--max-steps`, `--timeout`, and `--variables`. Command-specific flags differ; check `kane-cli testmd run --help`.

For step settings such as `max_steps` and `timeout`, a value in the file (frontmatter or a step's `yaml`) wins over the flag; the flag fills only what the file leaves out. Browser flags (`--headless`, `--cdp-endpoint`, `--ws-endpoint`) and `--url` win over the file. The file owns `variables`: you can add new keys via flags but cannot override file-defined ones.

## Output: `output-<stem>/` and `Result.md`

After a run:

```text
amazon_test.md
output-amazon/
  Result.md                      # human-readable run report
  .internal/                     # cached recordings — do not edit
  playwright-python-code/        # only if code_export enabled
```

**`output-<stem>/` is commit-safe and should be committed to git.** That's how teammates and CI replay the same recordings.

For tests using `@import`, each imported file's recordings land next to it in its own `output-<stem>/`. Also commit-safe. Older `helper-output-<helper>-<root>-<step>/` directories are still read, and removed once that file's own recordings are written.

**`Result.md`** opens in any Markdown viewer. It contains:
- Frontmatter — `status`, `started`, `duration_s`, `session_id`
- One entry per root step with one of `✓ passed`, `✗ failed`, `⏭ skipped`, optionally suffixed `(optional)` when a soft-failing step failed but the run continued
- For `@import` steps that failed, a path to the failing sub-step inside the helper

When the user asks "did the test pass?" or "where did it fail?" for a previously-run test, read `Result.md` rather than re-running the test.

**Evidence pack:** every `testmd run` also seals an evidence pack into `<cwd>/.testmuai/evidence/` (screenshots, per-step console/network logs, failure records) — the richer artifact for debugging a failure; see `references/evidence.md`. Packs are run artifacts: do NOT commit `.testmuai/evidence/`.

**Replays are self-sufficient:** a pure replay (all steps cached) needs no project/folder configuration — no picker, no auto-default event, no exit-2 setup dead end. It also publishes its pack to the test's own project automatically (`test_md_evidence_ingest` event, informational), and a failed replay is always investigated — the failure record lands in the pack.

## Recording a `_test.md` from a live session

If the user runs an ad-hoc objective with §3 `run` and decides to keep it:

```bash
kane-cli run "Search for noise-cancelling headphones on amazon.com" --name amazon-search
```

On exit, kane-cli writes `<cwd>/.testmuai/tests/amazon-search_test.md` and its recordings in `output-amazon-search/` beside it. Move the file together with that folder into the user's repo and re-run it with `testmd run`; without the folder, the next run authors again. Without `--name`, an ad-hoc `run` is ephemeral and nothing is written. In a folder linked to a shared project, don't name runs: `shared-projects.md` §9.

## CI invocation

```bash
kane-cli testmd run ./tests/checkout_test.md \
  --agent \
  --headless \
  --on-lock-conflict wait
```

- `--agent` — NDJSON to stdout (auto-enabled when stdin is not a TTY; pass explicitly anyway).
- `--headless` — no window.
- `--on-lock-conflict wait` — wait for a teammate's edit to finish instead of running without saving a new version.
- Adaptive healing repairs a step that can't be replayed by default; `--no-adaptive-heal` opts out.

In non-TTY runs, interactive `ask_user` prompts are disabled — a step that would wait for input fails cleanly instead of hanging forever. Write CI test steps that don't depend on mid-run prompts. (Likewise, supply a start URL via the objective, `url:` frontmatter, or `--url`; a non-TTY run with no resolvable start URL fails unless you pass `--allow-missing-url`.)

Exit codes:

| Code | Meaning |
|------|---------|
| 0 | ✅ Passed |
| 1 | ❌ Failed |
| 2 | ⚠️ Error (auth, setup, infra) — for `testmd`, also includes parse errors, a missing explicit value or environment (0.11.0+), `--on-lock-conflict fail`, and `wait` when the test's saved version moved on meanwhile |
| 3 | ⏱️ Timeout or cancelled (`run`). A `testmd run` stopped at its `--timeout`, which limits the whole test, also exits 3. One that is cancelled ends `failed`, exit 1 |

In a folder linked to a shared project, a designed test's run can also stop before it starts, or exit 1 after passing: `agent-contract.md` §3.7.

## Parse errors (when writing a `_test.md`)

Parse errors abort **before** any browser launch with exit `2`. Common ones and the fix:

| Message | Fix |
|---|---|
| `frontmatter is missing closing '---'` | Add the trailing `---` |
| `invalid YAML in frontmatter` | Re-validate the YAML block |
| `step body must be exactly one of prose / @import` | Split into two steps |
| `@executor must be the step body's first line` / `a step may contain at most one @executor` | Move prose to its own step; one command per step |
| `unknown @executor key executor.<key>` / `assert.<key>` | Use only `id env timeout assert setup include` / `exit stdout_contains stderr_contains` |
| `@executor body after the command must be a fenced script block or empty` | Wrap the script in one fenced block |
| `step config on @import may only contain 'optional' / 'variables'` | Remove other keys from the yaml block |
| `cyclic reference` | Restructure helpers to break the loop |
| `chrome config is global-only` | Move Chrome key to root frontmatter |
| `'<key>' is run-level and cannot be set per-step` | Move `mode` / `tags` / `on_lock_conflict` to root frontmatter |
| `tags must be a non-empty list of non-empty strings` | Give `tags:` at least one non-empty entry, or remove the key |
| `unknown config key` | Remove or fix the key |
| `auth/identity keys are CLI-only` | Pass `username` / `access_key` as CLI flags, not in frontmatter |

When the user reports a parse error, fix the file before retrying — don't loop on the same error.

## Replay policy and completion

Adaptive healing is enabled by default: a step that can't be replayed any more is written again, and so are the steps after it. *(0.11.1)* A false check on a value the author wrote fails instead. `--no-adaptive-heal` turns healing off. What heals, what fails and what each message means: `references/replay-and-heal.md`. Retired `--retry` and `--retry-count` are accepted only to print a notice; they do not enable healing or change the fixed budget.

Headings marked `@db`, `@api`, `@js`, `@smartui`, `@network_query`, `@network_assertion`, or (on a mobile device) `@gps`, `@accessibility`, `@media_injection`, `@network_throttle`, `@deeplink` are replay-only. They still replay under `--author`, downstream divergence and adaptive healing. Missing recordings cannot be re-authored through these markers: restore the recording or recreate it through the originating workflow. Do not delete their tapes to force authoring; adding a marker does not create an operation.

Structured control flow uses balanced heading markers: `@if`, `@elif`, `@else`, `@end-if`, `@while`, `@end-while`. An `@else` must be last in its conditional; end markers must match the opened block type. These are distinct from natural-language conditionals. Markers are excluded from the step body hash. Only one replay-only kind is allowed per step, and an import cannot also be marked replay-only.

Under `--agent`, wait for `test_md_done` (file-level `overall_status`, `duration_s`, `session_id`, optional `share_url`) and process exit. Individual `run_end` events do not complete the file.

### The saved-test stream (what `testmd run --agent` prints)

This stream is **not** the one-shot `run` stream. Every line is typed, and the file-level events wrap a small inner stream per step. Read it for the result card (`references/cards.md` §7). Never show these names to the person.

| Event | Key fields | Use |
|---|---|---|
| `stream_start` *(0.8.17+)* | `cli_version`, `surface: "testmd"` | First line (`references/parsing.md`) |
| `test_md_step_start` | `step_index` (1-based), `heading`, `ref` | A `## ` step began. `heading` is its title |
| inner step events | `bifurcation`, `run_start`, `step_start {index}`, `step_event {index, event, detail}`, `step_end {index, status, summary, kind}`, `describe_trigger`, `run_end` | What happened inside the step. A `step_event` with `event: "replay_started"` means the step is replaying its recording. A `bifurcation` instead means it is being authored. The inner `run_end` closes the step, not the file |
| `test_md_step_end` | `step_index`, `status`, `duration_s`, `failed_sub_step_index`, *(0.11.0)* `how`, `credits`, *(0.11.1)* `reason`, `note` | The step finished. `status` is `passed`, `failed` or `skipped`. `how` is `written` or `replayed`. `reason` says why it failed, `note` what a repair changed (`references/replay-and-heal.md`) |
| `test_md_heal_try` *(0.11.0)* | `try`, `failed_at`, `author_from`, `complete_reauthor` | A replay failed and healing starts again from `author_from`. Say it once, in plain words |
| `test_md_default_dataset` *(0.11.0)* | `status` (`recorded`, `pending`), `testcase_id`, `dataset_id?` | The test's `parameters:` became its default dataset. Informational |
| `test_md_evidence_ingest`, `test_md_bundle_sync` | `status` | Informational, before the summary |
| `test_md_summary` | `overall_status`, `duration_s`, `steps: {total, passed, failed, skipped, replay_decisions, author_decisions}` | The numbers for the card. `replay_decisions` is how many steps replayed, `author_decisions` how many were authored |
| `coverage` | `status` (`written`, `none`, `skipped`, `failed`), `pct?`, `pack` | One per sealed pack, just before `test_md_done` (which repeats it as `coverage`). `skipped`: say nothing (`references/parsing.md`) |
| `test_md_done` | `overall_status`, `reason?` (`Timeout: Ns exceeded` when `--timeout` stopped it), `duration_s`, `session_id`, `share_url?`, `coverage?` | Completion. The last line of a run that started (a linked folder's stop before the start: `agent-contract.md` §3.7). `share_url` is absent on a pure replay. *(0.11.0)* Also `test_id`, `testcase_id`, `project_id`, `evidence_id`, `evidence_path`, `test_file`, `code_export_dir`, and `upload: "failed"` when the result didn't reach Test Manager |

Most lines are inner `step_event`s (screenshots, reasoning, actions). Skip them unless you are diagnosing a failure: for the card you need only the step starts and ends, the summary and the completion event. On a failure, the failing step is the `test_md_step_end` with `status: "failed"`, its title comes from the matching `test_md_step_start`, and the last inner `step_end` or `step_event` before it says what went wrong.
