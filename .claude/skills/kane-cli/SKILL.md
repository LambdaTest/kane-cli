---
name: kane-cli
description: "End-to-end (E2E) tests, regression checks, and smoke tests with KaneCLI. Use after changing a web or mobile app to verify the feature works, or when the user asks for a check in a real browser or mobile app: navigation, clicks, forms, UI checks, screenshots, deploy verification. Generate E2E tests from a PRD, spec, or description via the assurance commands (use-cases, acceptance criteria, scenarios, runnable _test.md tests); never hand-write a suite of Kane tests. Run on desktop web (Chrome by default), Android and iOS: emulator/simulator locally on macOS Apple Silicon or via testrun run --remote, and real cloud devices (--target android|ios). Prove coverage with evidence packs and kane-cli cover; gate CI by judging a pack against a policy (kane-cli evidence verdict, --policy). Work in a shared Test Manager project (link a folder with --project). Parse NDJSON output, inspect logs, and mark known bugs (kane-cli bugs). Share the assurance store (.context/) via GitHub, S3, or a folder with kane-cli context sync."
---

# Kane CLI

`kane-cli` checks web and mobile apps end to end. You describe a goal in plain English, a real browser or app carries it out, and every run seals an evidence pack. It does three jobs:

- **Check:** one-off runs (`run`), saved tests (`testmd`) and suites (`testrun`), on desktop Chrome by default, and on Android and iOS.
- **Design:** requirements → use cases → acceptance criteria → scenarios → runnable tests (the assurance commands).
- **Prove:** evidence packs, and coverage measured against the acceptance criteria.

**This skill needs kane-cli 0.10.0 or later.** On anything older, say so, offer to run `npm install -g @testmuai/kane-cli@latest` (or `brew upgrade kane-cli`), and don't work around it. A feature marked with a later release, such as (0.11.0+), needs that one: check it against the version in the ready check.

## 1. Every session, in this order

**Ready check → launch line → the run → result card.** A run with no ready check is a bug, and so is a one-line "Test passed" in place of the card.

1. **Ready check.** Before the first kane-cli command, run `sh "<skill dir>/scripts/preflight.sh"` (Windows: `powershell -ExecutionPolicy Bypass -File "<skill dir>\scripts\preflight.ps1"`). `<skill dir>` is the folder that holds this file. Add `--mobile emulator|simulator` for a local mobile run and `--grid` for a `--remote` suite. Then:

   | What it shows | Do |
   |---|---|
   | All fine, and `## agent-config` has `onboarding.completed_at` | Say one line: `🟢 kane-cli ready · 💳 <credits> credits · 🗂️ <project> / <folder>` |
   | `## agent-config` is `none` or has no `onboarding.completed_at` | The person's first session: read `references/ready-check.md` and `references/first-run.md` before you launch |
   | Not installed, older than 0.10.0, not signed in, no credits, or no Chrome for a local browser run | Don't launch. Read `references/ready-check.md`, show the card and offer its fix |
   | Anything else that isn't fine, or the script can't run here | Read `references/ready-check.md` |
   | `## link` names a project | Read `references/shared-projects.md` before any assurance command |

2. **Launch line.** Before you call the shell, send: `Starting browser task: <the goal in one line>.` You can't speak while a run executes.
3. **The run.** Use your shell tool, wait for the process to exit, and allow up to 600000 ms. Don't use a monitor or poll.
4. **Result card.** §6.

**On every command:**

- **Name your runtime inline:** `KANE_CLI_USER_AGENT=<claude-code|codex|gemini|cursor|kiro|…> kane-cli …`. An `export` doesn't last between shell calls. Leave the prefix out of commands you show the person. (PowerShell: `$env:KANE_CLI_USER_AGENT='…'; kane-cli …`)
- **Ask for the machine-readable stream:**

  | Commands | Flag |
  |---|---|
  | `run`, `testmd run`, `testrun run`, `projects`, `folders`, `explore`, `devices`, `apps`, `bugs`, `variables`, `var-env`, `params`, `datasets` | `--agent` |
  | `context`, `design`, `cover`, `maintain`, `gap` (0.10.21+) | `--mode agent` |
  | `ask` | neither: it always answers in JSON |

- **Watch or quiet:** follow the saved `preferences.watch` (`quiet` and `results-only` mean `--headless`). With none saved, show the browser unless the ready check says `display=no`, `ssh=yes` or CI.
- **Keep or not:** when `preferences.purpose` is `suite` or `ask`, add `--name <short-slug>` to one-off runs, so keeping one costs nothing. Not in a linked folder.

**Never:**

- ask for a password, access key or token in chat, echo one, or put one in an objective. Sign-in is `kane-cli login --oauth`, which you start. Secrets go in a file the person fills (§4).
- show event names, field names, session paths or raw JSON. Say what happened in plain words.
- drive a browser with Playwright, Puppeteer or Selenium for a check you run yourself.
- run a step that costs credits, or changes something for the person's team, beyond what they asked for. Offer it.

## 2. Pick the path

Read the page named here **before** you run the command. One page is usually enough.

| The person wants | Use | Read |
|---|---|---|
| Something checked or read on a site, once | `kane-cli run` | §3 is enough. In a linked folder: `references/shared-projects.md` §9 |
| One flow kept, re-run or committed | write a `_test.md`, then `kane-cli testmd run` | `references/testmd.md` |
| Several saved tests run | one `kane-cli testrun run`, never a loop | `references/testrun.md` |
| Saved tests run on the cloud grid, or from another country (0.11.0+) | `--remote`, `--geolocation` | `references/testrun-remote.md` |
| Tests designed from a PRD, spec or ticket, coverage, or a suite kept current | `context ingest` → review → `design tests` | `references/assurance.md` |
| Test cases designed from a description in chat | write their words to `requirements/<feature>.md`, one heading per feature, nothing invented. Say the tests will cite that file, then go on as with a PRD | `references/assurance.md` |
| A requirement that changed, or designed tests that are out of date | `maintain reconcile`, `maintain evolve` | `references/assurance-upkeep.md` |
| An open question a design left (a gap, 0.10.21+) | `kane-cli gap list` | `references/assurance.md` §5.1 |
| Work shared with a team, a Test Manager project, a teammate's or exploration's tests | a linked folder | `references/shared-projects.md` |
| An app explored on HyperExecute | `kane-cli explore` | `references/explore.md` |
| A real phone, an emulator or a simulator | `--target android\|ios\|emulator\|simulator` with `--app` | `references/mobile.md` |
| An app on `localhost` or a private network reached from the cloud | an LT tunnel the person starts | `references/tunnel.md` |
| Staging and production values, `${name}` parameters, datasets, or `TEST_DATA_MISSING` (0.11.0+) | `--var-env`, `kane-cli var-env` | `references/test-data.md` |
| A test that seeds data, queries a database or runs a script on the machine (0.10.17+) | an `@executor` step | `references/executor-steps.md` |
| A flow whose email the test must read: a sign-up code, a sign-in link, a reset (0.10.20+) | Test Inbox: `{{inbox.<name>}}` | `references/test-inbox.md` |
| JavaScript run inside the page (0.10.23+) | a step that asks for it | `references/objectives-cookbook.md` §3.6 |
| To know why something failed | the evidence pack, then `kane-cli bugs list` (0.10.7+) | `references/debug.md`, then `references/bugs.md` |
| To see, share, check or merge evidence | `kane-cli evidence` | `references/evidence.md` |
| The CI job for saved tests | `kane-cli testrun run --headless --agent` | `references/testrun.md` §In CI |
| CI gated on more than pass or fail | `--policy`, `evidence verdict` | `references/policy.md` |
| Kane asked in plain words, or a talk with Kane (0.11.0+) | `kane-cli ask`, or plain `kane-cli` in their terminal | `references/ask.md` |
| Several unrelated checks at once | parallel runs | `references/parallel.md` |
| Results saved in another project or folder | `kane-cli projects`, `folders`, `config` | `references/test-manager.md` |
| A setting, faster web runs (0.10.23+), or kane-cli as this repo's default | `kane-cli config` | `references/setup-and-config.md` |
| Their preferences, the tour, or live progress | | `references/agent-config.md`, `references/first-run.md` §2, `references/live-strip.md` |
| Kane compared with another tool | | `references/fair-evaluation.md` |
| A local context store shared or synced | `kane-cli context sync` | `references/context-sync.md` |

**Who writes the tests**

- **The repo already keeps E2E tests in another framework** (`playwright.config.*`, `cypress.config.*`, `wdio.conf.*`): write and run new ones there. Use kane-cli for plain-English checks beside them.
- **One flow the person wants kept:** you write the `_test.md`.
- **A set of test cases, or anything that must trace to a requirement:** the assurance commands design it. Don't draft cases in chat or by hand: they'd carry no requirement link and no coverage.
- **A designed test failed** (its file has an `assurance:` block): read `references/assurance.md` §6.1 before you touch it. An edit becomes the next version of the design.

**Where designed work goes.** A folder with its own `.context/` stays local. A linked folder (`.testmuai/assurance.json`) works in the team's project. Alone, or asked to keep it here: local. Not clear: ask once, "Should this work go to your team's Test Manager project, or stay in this folder?"

**Mobile is always possible.** Real devices run from any machine, on a plan that includes them. Emulators and simulators run on Apple Silicon Macs, or from anywhere with `--remote`.

## 3. One-off checks

```bash
kane-cli run "Go to https://shop.example.com, search for 'laptop', then verify at least one result is visible" --agent
kane-cli run "Go to https://shop.example.com/laptops, store the price of the first item as 'price'" --agent --headless
```

`run` is required: `kane-cli "<objective>"` exits 2. Common flags: `--url <start URL>`, `--headless`, `--timeout <seconds>`, `--max-steps <n>` (default 50), `--name <slug>`, `--variables '<json>'`. The rest are in `references/execution-controls.md`.

**Writing the objective.** The same grammar goes in `_test.md` steps. `references/objectives-cookbook.md` has every verb, check type, API call, script and variable form.

1. **Start with the site.** With no URL in the objective, in `--url` or in the config, an agent run fails.
2. **End in a check of what is on screen:** `then verify the cart shows 1 item`. Without one the run proves nothing. `confirm the dialog` is an action, and `verify the Submit button is visible` fails when the submit worked: check the outcome.
3. **Say the goal, keep the data exact.** `Log in as {{user}}`, not a list of clicks. Quote text as the page shows it.
4. **To get a value back, say "store … as 'name'".** "Tell me" or "read" doesn't return it. Later in the same objective call it `the stored price value`, never `{{price}}`.
5. **Use fresh data where a repeat would collide:** `{{smart.random_email}}`, `{{smart.current_date}}`. That address receives nothing: to read the email, use Test Inbox (`references/test-inbox.md`).
6. **Put a sometimes-there banner in an if:** `if a cookie banner appears, dismiss it`.
7. **Split** at about 15 steps, or at a different user role.

**Exit codes:** `0` passed · `1` failed · `2` didn't start (sign-in, setup, usage) · `3` timed out or cancelled. A signed-out `run` exits `1` up to 0.10.23. On the assurance commands `3` isn't a failure: it is paused, waiting for an answer or a pull.

**A first run checks itself (0.11.0+).** A step also fails when the run did something the step doesn't say, or skipped something it does. Read the reason and fix the wording. Don't re-run it unchanged (`references/debug.md`).

## 4. Values and secrets

Write `{{name}}` in the objective or test, and keep the value in `.testmuai/variables/*.json`:

```json
{ "username": { "value": "alice" }, "password": { "value": "", "secret": true } }
```

A `{{name}}` with no value is **typed into the page as written**, so fill every one before any run, and before `--remote` above all:

- **A value you already have:** write it in the file, and say what you filled.
- **A plain value you don't have** (URL, user name): ask once, all in one message.
- **A secret** (`password`, `secret`, `token`, `key`, or marked `secret`): add the empty entry, name the file, and ask the person to fill it there and tell you when it's done.

This holds on a first session too. How to check a suite's values without running it: `references/test-data.md` §Fill the values before a run.

## 5. Reading the output

One JSON object per line. Ignore types and fields you don't know. Wait for the completion event **and** the process exit:

| Command | It ends with | Take from it |
|---|---|---|
| `run` | `run_end` | `status`, `summary`, `one_liner`, `duration`, `credits_consumed`, `final_state`, `test_url` |
| `testmd run` | `test_md_done` | `overall_status`, `duration_s`, `share_url`. A `run_end` before it only closes one step |
| `testrun run` | `testrun_done`, then `remote_done` with `--remote` | the totals in `testrun_summary`, and each test's `failure` |
| Assurance commands | `done` | `status`, `next` |

- A `run` step is a line with `step`, `status` and `remark`, and no `type`. Count the `done` and `failed` ones.
- A `warning` with `unresolved_variables` names the values that are missing (§4). Name them on the card in a `⚠️ **Variables**` row.
- `project_folder_auto_defaulted` means kane-cli picked where the result went: say so in one line.
- A run refused before it starts can end with no completion event: read the exit code and stderr.

Every field: `references/parsing.md`. Suites: `references/testrun.md`. Assurance: `references/assurance-parsing.md`. Linked folders: `references/agent-contract.md`.

## 6. The result card

First, one line on the run: `<n> steps completed: <2 to 4 key actions>`, plus any failed step or error (skip it when `preferences.watch` is `results-only`). Then the card. For a passed `run`:

```markdown
| | |
|---|---|
| 🟢 **Result** | Passed |
| 🎯 **Task** | <one_liner> |
| ⏱️ **Duration** | <1m 54s> |
| 👣 **Steps taken** | <count> |
| 💳 **Credits** | <used, rounded> used · about <ready check balance minus used> left |
| 📝 **What happened** | <summary> |
| 📁 **Evidence** | Want to open the run evidence in your browser? |
| 🔗 **Test case** | [Open in Test Manager](<test_url>) |
| ➡️ **Next** | <two things you can do right now> |
```

- When the summary marks something `(added by the agent: …)`, offer to add those actions to the test.
- Stored values get a second table, `| 📦 What was found | Value |`. Checks get `| ✅ Check | Result |`, one row each.
- **Any other result has its own card in `references/cards.md`:** failed, didn't start, stopped early, a possible product bug, a saved test, a suite, coverage. Read it first. Failures go on top, and passing tests are counted, not listed.
- On a failure, find the cause in the evidence before you name one (`references/debug.md`).
- On a first session, and once in Claude Code when `strip.claude-code.offered_at` is missing, a short question follows the card as the last thing in your turn: `references/first-run.md` §4, `references/live-strip.md` §3.
