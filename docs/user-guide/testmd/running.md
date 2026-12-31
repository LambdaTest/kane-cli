# Running test.md files

This page covers the `kane-cli testmd` command family: how to run a test, what the flags do, how replay works, what shows up in the output directory, and what the exit codes mean.

To learn the `_test.md` file format, see [overview.md](./overview.md). To reuse flows across tests, see [composition.md](./composition.md).

## Commands

```bash
kane-cli testmd run <path>          # run a test
kane-cli testmd list                 # list *_test.md files in the current directory
kane-cli testmd status <path>        # show recorded status for a test
kane-cli testmd delete <path>        # delete a test and its output directory
kane-cli testmd export <path>        # regenerate code export from existing recordings
kane-cli testmd sync <path>          # push the test bundle (test + imports + outputs) to the cloud
```

To run **many** tests as one execution — selected by path or `tags:` — use [`kane-cli testrun run`](../testrun.md).

In a TTY, `kane-cli testmd` with no subcommand opens an interactive picker that walks the current directory and lets you pick a `_test.md` to run.

## `kane-cli testmd run`

The main command. Point it at a `_test.md` file and it runs:

```bash
kane-cli testmd run amazon_test.md
```

You can run files anywhere on disk by giving an absolute path or a path relative to your shell's working directory:

```bash
kane-cli testmd run ./tests/e2e/checkout_test.md
kane-cli testmd run /Users/me/project/tests/checkout_test.md
```

### Flag reference

Every flag accepted by `kane-cli testmd run`:

| Flag | Type | Default | Description |
|---|---|---|---|
| `--headless` | flag | off | Launch Chrome without a visible window. Per-run; no persistent setting. Equivalent to `headless: true` in frontmatter. |
| `--max-steps <n>` | integer | `50` | Maximum agent reasoning steps per test step. |
| `--timeout <s>` | integer | none | Time limit for the whole test, browser start included. A test stopped at the limit exits `3`. |
| `--url <url>` | string | frontmatter `url:` / config `default_url` | Start URL for the first step. Overrides the frontmatter `url:` key and the configured `default_url`; bare domains are normalized to `https://`. |
| `--allow-missing-url` | flag | off | Non-TTY only: proceed from the browser's current page instead of failing when the first step has no start URL (`url:` / `--url` are still used if present). |
| `--cdp-endpoint <url>` | string | none | Reuse an external Chrome over CDP. |
| `--ws-endpoint <url>` | string | none | LambdaTest / Playwright WebSocket endpoint. |
| `--global-context <file>` | path | `~/.testmuai/kaneai/global-memory.md` | Override the global context file. |
| `--local-context <file>` | path | `<cwd>/.testmuai/context.md` | Override the local context file. |
| `--variables <json>` | JSON string | none | Inline variables JSON for this run. |
| `--variables-file <path>` | path | none | Load variables from a JSON file. |
| `--dataset-id <id>` / `--dataset-row <_id>` | string | the file's `dataset:`, then the test's default dataset *(0.11.1)* | The Test Manager dataset row that fills the test's `${column}` parameters. See [Dataset rows](../variables-and-context.md#dataset-rows-column). |
| `--var-env <name>` | string | the file's `var_env:`, then `ENVIRONMENT_ID` *(0.11.1)*, then the saved default | *(0.11.0)* The environment that fills `{{environment.name}}` and `{{secrets.env.name}}`, such as `staging`. See [Environments](../test-data.md#environments). |
| `--geolocation <code>` | string | none | *(0.11.0)* Real devices: send the test's traffic through a country or city (`US`, `US/AL`). For web tests use `testrun run --remote`. See [Running from another country](../remote-execution.md#running-from-another-country). |
| `--assertion-failure-mode <mode>` | `stop` \| `continue` | config value (`stop`) | What a failed assertion does while authoring. `continue` marks it failed and runs the later steps; the test still ends failed. Replay always stops. |
| `--override-start-url <url>` | string | none | Open this address instead of the start URL the test recorded, for example a preview build. Later navigations and URL checks aren't rewritten. |
| `--private-device` / `--udid <udid>` | flag / string | saved config | Real devices: run on your organisation's [private devices](../mobile/real-device.md#private-devices). |
| `--session-context <json>` | JSON string | none | Pre-loaded prior-run context for the agent. |
| `--username <user>` | string | profile | Basic-auth username. Skips OAuth for this run. |
| `--access-key <key>` | string | profile | Basic-auth access key. Skips OAuth for this run. |
| `--mode <name>` | `action` \| `testing` | profile or `testing` | Agent behaviour on auth walls and error pages. See [Run mode](#run-mode). |
| `--agent` | flag | auto when stdin not TTY | Plain NDJSON output; no TUI. Use this in CI. |
| `--code-export` | flag | config (`true` by default) | Generate Playwright code after the run. See [Code export](#code-export). |
| `--code-language <lang>` | `python` \| `javascript` | `python` | Code-export target language. |
| `--skip-code-validation` | flag | on | Skip the post-codegen validation pass. |
| `--no-skip-code-validation` | flag | off | Force the post-codegen validation pass. |
| `--name <name>` | string | none | Persist a session name. Must match `[a-zA-Z0-9_-]+`. |
| `--on-lock-conflict <mode>` | `readonly` \| `fail` \| `wait` | none | Policy when another user holds the lock. See [Lock conflicts](#lock-conflicts). |
| `--push` | flag | off | Always commit at the end of the run. |
| `--no-adaptive-heal` | flag | healing enabled | Disable adaptive healing after replay failure |
| `--author` | flag | off | Re-author authorable steps; replay-only marked steps still replay. |
| `--bug-detection <mode>` | `off` \| `stop` \| `continue` | config value (`off`) | Detect product bugs while authoring: `stop` halts the run on a confirmed bug; `continue` records it and keeps going. Overrides `config set-bug-detection`. Authoring steps only — replay failures always investigate. See [Configuration](../configuration.md#bug-detection). |
| `--policy <file>` | path, repeatable | none | *(0.10.0)* Judge the test's sealed evidence pack against this policy YAML. Linted before the run. See [Policies and verdicts](../policies.md). |
| `--policy-id <id>` | string, repeatable | none | *(0.10.0)* Judge it against a policy stored in Test Manager, latest version (`kane-cli policy list`). |

Most flags have a frontmatter counterpart with the same name (with underscores). Where both are set, the CLI flag wins — except for `variables`, which the file owns; see [overview.md](./overview.md#variables).

Before any step runs, every `{{name}}` the authored steps reference is checked against the file's own `variables:` frontmatter, the variable files, `--variables-file` and `--variables`. A name with no value is a warning: the receipt names the variable, the file waiting for its value, and the step, and the run goes ahead, typing the name as written unless a step sets it first. Replayed steps are not checked. See [Before a run](../variables-and-context.md#before-a-run-unresolved-variables).

From 0.11.0, an explicit reference (`{{environment.name}}`, `{{global.name}}`, `{{secrets.user.name}}`, `{{secrets.env.name}}` or `${name}`) that exists nowhere stops the run with exit `2`, before anything is sent and before a browser opens. See [The check before a run](../test-data.md#the-check-before-a-run).

## How a run works

A run proceeds in four phases:

1. **Parse** — kane-cli reads the `_test.md` file (and any helper it imports) and validates frontmatter, step bodies, and the `@import` graph. Parse errors abort here with exit `2`; no browser is launched.
2. **Decide replay vs author per step** — for each step, kane-cli decides whether to **replay** a cached recording or **author** a fresh one. See [Replay vs author](#replay-vs-author).
3. **Execute** — kane-cli launches Chrome and works through every step in order. Each step either replays its cached recording or asks the agent to figure it out.
4. **Finalize** — kane-cli writes `Result.md`, saves recordings, uploads the run to Test Manager, and (if enabled) generates code export.

Each step launches its own runner subprocess. The browser is shared across steps; cookies, login state, and tabs carry over.

## Replay vs author

The first time you run a `_test.md`, every step is **authored**: the agent works out how to satisfy the objective and a recording is saved next to the test. On every subsequent run, kane-cli tries to **replay** the saved recording for each step: the recorded actions run again, much faster and for few credits or none. [How authoring, replay and heal work](../how-it-works.md) explains what to expect from each. This section has the exact rules.

For authorable steps, replay requires all of the following (replay-only marked steps are exempt from this authoring decision):

- A recording exists for it on disk.
- The step's objective text has not changed since the recording.
- The step's `yaml` block has not changed since the recording.
- No earlier step in the same file invalidated it (see below).

If any of those fail, the step authors again.

### Edits cascade to the rest of the file

Editing one step does not just re-record that step — it re-records that step **and every authorable step after it in the same file**; replay-only marked steps still replay. The reason: each step starts where the previous step left off (same browser, same URL, same logged-in state). When you change step 3, the state step 4 expected to find may no longer be there, so it is not safe to replay step 4 from cache.

In practice this means: an isolated text fix at the top of a test can re-author all authorable steps in the file. If you are iterating on a test and want only the last step to re-record, edit that last step.

### Forcing a fresh recording

Two ways to author everything:

- **`--author`** — bypasses the replay decision for one run. Every authorable step authors; replay-only marked steps still replay.
- Preserve output recordings for replay-only marked steps; deleting them cannot force fresh authoring.

### Handling replay failures

A replay can fail if the site changed under you — a button moved, the page is slower than expected, an extra modal appears. Recovery is controlled by the healing policy:

- **Adaptive healing** is on by default. kane-cli starts again in a fresh browser, and the agent writes the broken step, and the ones after it, again. Steps before it run again too, so an order or a form can be sent more than once.
- **Not every failure is healed** *(0.11.1)*. A moved or renamed button is. A check on a value you wrote that is false fails the test, and so does a repair that would no longer test the same thing. When the app is down or asks for a sign-in, the test stops with `Stopped: …`. See [When a replayed step fails](../how-it-works.md#when-a-replayed-step-fails).
- **`--no-adaptive-heal`** turns it off: a replay step that fails, fails the test.

Every failed replay is also **investigated automatically**: a failure record — the error, the page state at failure, and pointers into the step's console/network logs — is written into the run's [evidence pack](../evidence.md#debugging-a-failed-run-from-its-pack), so you can see *why* the replay broke, not just that it did.

kane-cli also remembers the application bugs those diagnoses find, as `BUG-<n>` refs in your project, and tells the next diagnosis about them *(0.10.7)*. `kane-cli bugs list <file>_test.md` shows what a test has hit, and your marks and notes shape the next diagnosis. See [Bug memory and feedback](../bugs.md).

### Replays don't need a project or folder

A pure replay of an already-authored test — every step replays from cache — no longer requires a Test Manager project/folder to be configured. There is no interactive picker, no auto-created project, and no setup dead end: the test already knows where it belongs, and the replay runs with that identity. Authoring runs (first runs, edited steps, `--author`) resolve a project and folder as before.

## Run mode

The `--mode` flag controls how the agent handles authentication walls, blocked pages, and error pages. The same setting can be put in frontmatter as `mode:` (root-only).

- **`testing`** (default) — the agent treats those pages as part of the run and continues. Negative-test cases (e.g., "verify the error message is shown") work because the run does not bail out on the first error page it sees.
- **`action`** — the agent hard-stops on auth, blocked, and error pages so a human can intervene before the run continues.

`testing` is the right default for automated suites; `action` is for one-off authoring sessions where you want manual control.

## The output directory

A successful run writes everything it needs to replay next time into `output-<stem>/` next to the test file, where `<stem>` is the filename without `_test.md`:

```
amazon_test.md
output-amazon/
  Result.md
  .internal/                     # cached recordings — do not edit by hand
  playwright-python-code/        # only if code export is enabled
```

`Result.md` is the human-readable run report. `.internal/` holds the recordings kane-cli replays on the next run. The whole `output-<stem>/` directory is safe — and recommended — to commit to git: it makes your tests reproducibly replayable on any teammate's machine and on CI.

For tests that `@import` helpers, kane-cli also writes one `helper-output-...` directory per call site next to the helper file. See [composition.md](./composition.md#helper-outputs).

### The evidence pack

Besides the output directory, every `testmd run` seals an [evidence pack](../evidence.md) — screenshots, per-step console/network logs, and failure records for the whole run — and copies it into `<cwd>/.testmuai/evidence/`. In a terminal you're offered to open it in the browser viewer at the end of the run; replayed runs also publish their pack to your project's execution history in Test Manager. Do **not** commit `.testmuai/evidence/` to git — packs are run artifacts, not test sources.

## `Result.md`

`Result.md` is generated on every run. It is intended to be read in a browser or editor — drop it into any Markdown viewer.

The file begins with frontmatter:

```yaml
---
test: ../amazon_test.md
status: passed
started: 2026-05-13T06:22:43.641Z
duration_s: 78
session_id: 1de66066-fc38-4ed4-9427-f28b2e081171
---
```

Followed by one entry per root-level step:

```markdown
## Open Amazon ✓ passed (3s)
Open https://www.amazon.com.

## Search ✓ passed (15s)
Type "wireless headphones" into the search box and submit.

## Add to cart ✗ failed (12s)
Click "Add to Cart" on the product page.
```

Step status icons:

| Icon | Meaning |
|---|---|
| `✓ passed` | The step completed successfully. A step that healed has a `Note: Passed after repair: …` line *(0.11.1)*. |
| `✗ failed` | The step failed and the run did not continue. The `Reason:` line says why: see [What the messages mean](../how-it-works.md#what-the-messages-mean). |
| `⏭ skipped` | The step did not run because an earlier non-optional step failed. |
| `(optional)` | Suffix added when a step marked `optional: true` failed but the run continued. |

When an `@import` step fails, the badge points at the failing leaf inside the helper, e.g. `✗ failed (via @import ./helpers/login.md — at sub-step 2 → 3, 8s → ./helpers/helper-output-login-checkout-3)`. The sub-step chain walks from the import down to the actual failing step.

## Exit codes

| Code | Meaning |
|---|---|
| `0` | Run passed (or the file had no steps). |
| `1` | At least one non-optional step failed. |
| `2` | Error before or during the run: parse error, auth error, organisation mismatch, Chrome launch failure, invalid flag, a missing explicit value or environment *(0.11.0)*, lock conflict with `--on-lock-conflict fail`. |
| `3` | Cancelled (Ctrl+C confirmed) or timed out (including `--on-lock-conflict wait` timing out). |

Use these to gate downstream CI steps.

With `--policy` or `--policy-id` *(0.10.0)*, a bad policy is exit `2` before any step runs, and a run that passed exits `1` on a failing verdict and `3` on an errored one. See [Policies and verdicts](../policies.md#judging-at-run-time).

## Lock conflicts

Each test in Test Manager has a single-writer lock so two engineers cannot author the same test at the same time. When you run a test and someone else already holds the lock, `--on-lock-conflict` decides what to do:

| Policy | Behaviour | Exit |
|---|---|---|
| `readonly` | Run without saving a new version in Test Manager. Healing still works, and the recording on your machine is still updated. Useful when you just want to verify a test still passes. | `0` on success |
| `fail` | Abort immediately. Use this in CI to flag contention rather than waiting. | `2` |
| `wait` | Block until the lock releases or times out. Use this for serialised CI lanes. | `0` on success, `3` on timeout |

The lock is acquired before Chrome launches, so a `fail` policy aborts with zero side effects.

## Code export

`kane-cli testmd run` can generate runnable Playwright code from a successful run. Enable it via frontmatter:

```yaml
code_export: true
code_language: "python"   # or "javascript"
```

…or for a single run, with flags:

```bash
kane-cli testmd run amazon_test.md --code-export --code-language python
```

The generated project lands at `output-<stem>/playwright-<lang>-code/`. Code export requires a successful Test Manager upload to run, and only meaningful when a project and folder are configured.

For the configurable options (default language, validation toggle, persistent enable from the TUI), see [configuration.md](../configuration.md#code-export).

## Running in CI

A CI-friendly invocation:

```bash
kane-cli testmd run ./tests/checkout_test.md \
  --agent \
  --headless \
  --on-lock-conflict wait
```

- `--agent` — plain NDJSON to stdout, no TUI redraws. Auto-enabled when stdin is not a TTY, but pass it explicitly for clarity.
- `--headless` — Chrome runs without a window.
- `--on-lock-conflict wait` — block instead of failing if a teammate is editing the same test.
- Adaptive healing recovers replay failures by default; `--no-adaptive-heal` opts out.

In a non-interactive run (stdin is not a TTY), there is no one to answer an interactive `ask_user` prompt, so kane-cli disables it: a step that would otherwise wait for input fails cleanly instead of blocking forever. Write test steps that do not depend on mid-run prompts when running in CI.

If the runner cannot have Chrome at all, run the tests as a suite on the cloud grid instead: `kane-cli testrun run --match '^tests/' --remote` executes every `testmd run` on HyperExecute and returns the recordings and evidence pack. See [Remote runs on the cloud grid](../remote-execution.md).

Capture exit code in a shell script:

```bash
kane-cli testmd run ./tests/checkout_test.md --agent --headless
status=$?
if [ "$status" -eq 0 ]; then
  echo "passed"
elif [ "$status" -eq 1 ]; then
  echo "failed; check Result.md"
  exit 1
else
  echo "error or cancellation (exit=$status)"
  exit 1
fi
```

The runner streams NDJSON events to stdout in `--agent` mode. Each line is a JSON object you can parse in a downstream step.

## `kane-cli testmd list`

Walks the current directory and prints every `*_test.md` file it finds:

```bash
kane-cli testmd list
```

Useful for sanity-checking that your tests live where you think they do, and for piping into other commands.

## `kane-cli testmd status <path>`

Shows the Test Manager identity of a recorded test: the project, the folder, the testcase ID, and whether the local recordings are in sync with the last upload.

```bash
kane-cli testmd status amazon_test.md
```

If you have never run the test, status reports it as not yet recorded.

## `kane-cli testmd delete <path>`

Removes the test source and its `output-<stem>/` directory:

```bash
kane-cli testmd delete amazon_test.md
```

This is a local-only delete — it does not remove the test from Test Manager. Use it when you have abandoned a test or want to start over from scratch.

## `kane-cli testmd export <path>`

Regenerates the code export from existing recordings without re-running the test:

```bash
kane-cli testmd export amazon_test.md --language python
```

This is faster than a full run because the browser is not launched; it reuses what was recorded last time.

## `kane-cli testmd sync <path>`

Pushes a test's replay bundle to the cloud: the `_test.md` itself, every helper it `@import`s, and the replay-required outputs (`Result.md`, recordings). The bundle is tied to the test's last commit.

```bash
kane-cli testmd sync ./tests/checkout_test.md
```

| Flag | Description |
|---|---|
| `--username <user>` | Basic-auth username (skips OAuth) |
| `--access-key <key>` | Basic-auth access key |

A test whose [`@executor`](./executor.md) steps list `include:` files is not pushed: the bundle cannot carry those files yet. It still runs locally and with `--remote`.

You rarely need to run this by hand: after every successful authored commit, kane-cli pushes the same bundle **automatically**. The manual command exists for re-syncing a test whose automatic push failed (for example, a network drop at the end of a run).

## Next steps

- [Writing test.md files](./overview.md) — file format, frontmatter, steps, variables.
- [Batch runs with testrun](../testrun.md) — run many tests as one execution with one evidence pack.
- [Evidence packs](../evidence.md) — what every run captures and how to view it.
- [Composition with @import](./composition.md) — reusable helpers across tests.
- [Configuration](../configuration.md) — persistent settings: Chrome profile, window size, code export defaults.
- [Test Manager integration](../test-manager-integration.md) — what happens during the upload.

## Replay policy and completion

Adaptive healing is on by default, and `--no-adaptive-heal` turns it off: see [Handling replay failures](#handling-replay-failures). Retired `--retry` and `--retry-count` are accepted only to print a notice; they do not enable healing or change the fixed budget.

Headings marked `@db`, `@api`, `@js`, `@smartui`, `@network_query`, or `@network_assertion` are replay-only. They still replay under `--author`, downstream divergence and adaptive healing. Missing recordings cannot be re-authored through these markers: restore the recording or recreate it through the originating workflow. Do not delete their tapes to force authoring; adding a marker does not create an operation.

Structured control flow uses balanced heading markers: `@if`, `@elif`, `@else`, `@end-if`, `@while`, `@end-while`. An `@else` must be last in its conditional; end markers must match the opened block type. These are distinct from natural-language conditionals. Markers are excluded from the step body hash. Only one replay-only kind is allowed per step, and an import cannot also be marked replay-only.

Under `--agent`, wait for `test_md_done` (file-level `overall_status`, `duration_s`, `session_id`, optional `share_url`; from 0.11.0 also `test_id`, `testcase_id`, `evidence_path` and `code_export_dir`) and process exit. Individual `run_end` events do not complete the file.
