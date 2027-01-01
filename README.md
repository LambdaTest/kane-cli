# Kane CLI - TestMu AI (Formerly LambdaTest)

**From requirements to verified results. [KaneCLI](https://www.testmuai.com/kane-cli/) generates your end-to-end tests (use-cases, acceptance criteria, scenarios, tests), executes them on desktop web, Android and iOS (emulators, simulators and real devices), and proves what they cover. Use it from your terminal, your CI, or your AI coding agent.**

[![npm version](https://img.shields.io/npm/v/@testmuai/kane-cli)](https://www.npmjs.com/package/@testmuai/kane-cli)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)
![Platforms](https://img.shields.io/badge/platforms-macOS%20%7C%20Linux%20%7C%20Windows-brightgreen)
[![Discord](https://img.shields.io/badge/Discord-Join%20the%20community-5865F2?logo=discord&logoColor=white)](https://discord.gg/SqVMtNeWEf)

## Works with

| Agent or runner | How it gets Kane CLI | Where it lives |
|---|---|---|
| Claude Code | `npx @testmuai/kane-cli-skill` | `~/.claude/skills/kane-cli/` |
| Codex CLI | `npx @testmuai/kane-cli-skill` | `~/.agents/skills/kane-cli/` |
| Gemini CLI | `npx @testmuai/kane-cli-skill` | `~/.gemini/skills/kane-cli/` |
| Cursor | The Kane CLI block in your project's `AGENTS.md` | Repository root |
| GitHub Copilot | The Kane CLI block in your project's `AGENTS.md` | Repository root |
| Kiro | [Kiro power](integrations/kiro-powers/POWER.md) | `integrations/kiro-powers/` |
| GitHub Actions | [`kane-cli-browser-run` and `kane-cli-pr`](integrations/github-action/README.md) | `integrations/github-action/` |

To add the `AGENTS.md` block, ask an agent that has the skill to "add kane to AGENTS.md". It shows you the block and writes it only after you say yes. Any other agent that can run a shell command can call `kane-cli run "<objective>" --agent` and read the NDJSON and the exit code.

For agents and crawlers: [agent guide](https://testmuai.com/kane-cli/agents.md) · [llms.txt](https://www.testmuai.com/kane-cli/llms.txt)

---

## One E2E package: generate, execute, prove

```
  1. GENERATE                       2. EXECUTE                          3. PROVE
  ───────────                       ──────────                          ────────
  requirements                      Desktop web   Chrome                evidence   a sealed pack per run
  (PRD, spec, or a description)     Android       emulator              coverage   proven vs owed, per
        ▼                                         real device                      acceptance criterion
  use-cases (every claim cited)     iOS           simulator             maintain   reconcile the suite when
        ▼                                         real device                      requirements change
  acceptance criteria
        ▼
  scenarios
        ▼
  tests (_test.md) ───────────────► run · testmd · testrun ───────────►
```

### 1. Generate

Give kane-cli a requirements document, or describe the feature, and it designs the suite: use-cases, then acceptance criteria, then scenarios, then one runnable test per scenario. Every test stays linked to the acceptance criteria it verifies. These are the **assurance** commands.

```bash
kane-cli context ingest ./prd.md               # snapshot the requirements into a local store
kane-cli context extract                       # AI proposes use-cases; every claim cites the source
kane-cli context review                        # you decide what's trusted
kane-cli design tests --use-case uc-checkout   # acceptance criteria → scenarios → one _test.md per scenario
```

Each design decision can be replayed later with `kane-cli design explain`. ([Generating tests →](docs/user-guide/assurance/overview.md))

**No requirements document? Start from the app.** Kane Exploration sends an explorer through your web app on HyperExecute, with up to 20 cloud browsers at once. It builds a map of the app's screens, flows and findings, and designs use-cases, scenarios and tests from what it mapped into your Test Manager project. Kane Exploration is part of both Kane CLI and KaneAI, and an exploration started from either one lands in the same project.

```bash
kane-cli explore run --project <project-id> --url https://staging.example.com \
  --prompt "Explore sign-up, the cart and checkout" --policy read_only   # map the app on HyperExecute
kane-cli explore view --project <project-id>                             # open the live map in your browser
kane-cli explore context status <exploration-id>                         # what the design jobs saved
kane-cli context pull --project <project-id>                             # bring the designed tests into this folder
```

On every screen it reaches, the explorer runs five checks: console errors, failed network requests, broken links, slow requests, and accessibility violations found by axe-core. Each finding carries its evidence: screenshots, the steps that led there, and the network and console logs. Every run stops after 90 minutes (the HyperExecute job's timeout, less time for the run to end cleanly) or at `--max-leases`, and `--policy read_only` blocks write requests; the default policy is `mutating`.

([Exploration →](docs/user-guide/exploration.md) · [Kane Exploration overview](https://www.testmuai.com/kane-exploration/))

### 2. Execute

The same plain-English tests run on every target:

| Target | Flag | Runs from |
|---|---|---|
| **Desktop web** (Chrome) | default | macOS, Linux, Windows |
| **Android emulator** | `--target emulator` | macOS Apple Silicon, or any machine with `testrun run --remote` |
| **iOS simulator** | `--target simulator` | macOS Apple Silicon, or any machine with `testrun run --remote` |
| **Android real device** | `--target android` | Any machine, on TestMu AI cloud devices ([plan required](docs/user-guide/mobile/real-device.md#plan-requirements)) |
| **iOS real device** | `--target ios` | Any machine, on TestMu AI cloud devices ([plan required](docs/user-guide/mobile/real-device.md#plan-requirements)) |

```bash
kane-cli run "Go to https://example.com and assert the title contains 'Example'" --agent    # desktop web
kane-cli run "Sign in and open the account tab" --target android --app ./app-release.apk   # real Android device
kane-cli testmd run tests/checkout_test.md --agent                                         # a saved test, replayed from cache
kane-cli testrun run --tags smoke --parallel 4 < /dev/null                                 # a whole suite
```

([Running tests →](docs/user-guide/running-tests.md) · [Mobile testing →](docs/user-guide/mobile/overview.md))

### 3. Prove

Every run seals an **evidence pack**: steps, screenshots, logs and failures in one file. `kane-cli cover` then reports what execution proved against each acceptance criterion, and what the design still owes. Coverage is measured against requirements, not test counts. When the requirements change, `kane-cli maintain reconcile` walks you through what the change means for the suite.

```bash
kane-cli cover                 # proven vs owed, per acceptance criterion
kane-cli maintain reconcile    # update the suite after a requirement changes
```

([Evidence →](docs/user-guide/evidence.md) · [Coverage →](docs/user-guide/assurance/coverage.md))

---

## Contents

- [Works with](#works-with)
- [What you type. What you get back.](#what-you-type-what-you-get-back)
- [Where it fits](#where-it-fits)
- [Install](#install)
- [First run (under 60 seconds)](#first-run-under-60-seconds)
- [Commit tests as Markdown (`testmd`)](#commit-tests-as-markdown-testmd)
- [Every run produces evidence](#every-run-produces-evidence)
- [Kane Exploration](docs/user-guide/exploration.md)
<!-- release: needs kane-cli-pr 1.1.0 -->
- [kane-cli on GitHub pull requests](docs/user-guide/github-app.md)
- [Commands](#commands)
- [Troubleshooting](#troubleshooting)
- [Updating](#updating)
- [Documentation, support, contributing](#documentation-support-contributing)

---

## What you type. What you get back.

You give `kane-cli` a plain-English **objective**. It launches a real Chrome browser (or a mobile device, with `--target`), drives it to completion, and returns structured results.

```bash
$ kane-cli run "Go to https://news.ycombinator.com and store the title of the top story as 'top_story'" --agent

{"step":1,"status":"passed","remark":"Opened news.ycombinator.com"}
{"step":2,"status":"passed","remark":"Identified the top story by position"}
{"step":3,"status":"passed","remark":"Stored the title as 'top_story'"}
{"type":"run_end","status":"passed","duration":7.4,"final_state":{"top_story":"Show HN: A new SQLite extension for…"},"summary":"Captured the top Hacker News title.","test_url":"https://test-manager.lambdatest.com/…"}
```

Exit code `0`. The browser opened, the task ran, the value was extracted, the run was uploaded to the dashboard. That's the loop.

## Where it fits

**In your terminal and CI.** Generate a suite from your requirements, commit the tests as Markdown, and run them locally, in CI, on a schedule, or on the cloud grid. Structured NDJSON output pipes into anything.

**As the validation layer for AI coding agents.** Cursor, Claude Code, GitHub Copilot, Codex, Gemini, and Antigravity all need a way to check that the code they just wrote works, in a real browser or a real app. Install the kane-cli skill once; the agent generates and runs tests to check its own work before committing. ([Skill setup →](https://testmuai.com/kane-cli/agents.md))

**Playwright Agents vs coding-agent workflows.** Playwright's planner, generator and healer agents plan, write and repair Playwright spec files your team keeps. Kane CLI is built for the coding-agent workflow: the agent that just changed a flow runs `kane-cli run "<objective>" --agent`, reads the `run_end` event and the exit code, and fixes what failed before handing the work back. The check is a plain-English objective, so there is no spec file to write first. Keep Playwright Agents for the committed regression suite, and use Kane CLI to check fast-changing flows and agent-written code. ([Full comparison](https://www.testmuai.com/blog/playwright-agents/))

---

## Install

### npm (recommended, requires Node 18+)

```bash
npm install -g @testmuai/kane-cli
```

### Homebrew (macOS / Linux, no Node required)

```bash
brew install LambdaTest/kane/kane-cli
```

### Shell script

```bash
curl -fsSL https://raw.githubusercontent.com/LambdaTest/kane-cli/main/install.sh | sh
```

Optionally pin a version: append `-s -- --version <version>`.

### Chrome (required)

kane-cli launches your locally installed Google Chrome (stable channel) via the DevTools Protocol. Chrome must be present at one of the standard system paths (`/Applications/Google Chrome.app/...` on macOS, `/usr/bin/google-chrome` on Linux, `C:\Program Files\Google\Chrome\Application\chrome.exe` on Windows).

- **Homebrew** auto-installs Chrome via the `google-chrome` cask — nothing to do.
- **`npm install -g` / `npx`**: install Chrome separately if not already present. On first `kane-cli run`, kane-cli verifies Chrome is reachable and produces a clean per-platform error with install instructions if not — re-run after installing Chrome.
- **Non-standard Chrome location** — point kane-cli at the binary with `KANE_CLI_CHROME_PATH=/path/to/chrome`.
- **Skip the runtime check** (CI / air-gapped) — set `KANE_CLI_SKIP_BROWSER_DOWNLOAD` to any truthy value (`1` / `true` / `yes`). kane-cli will fall back to whatever `chrome` resolves on PATH.
- **Slow / cold CI runners** — if Chrome is slow to come up, raise the per-attempt CDP readiness timeout with `KANE_CLI_CDP_TIMEOUT_MS` (default `30000`) and/or the launch-retry count with `KANE_CLI_CDP_RETRIES` (default `2`; `0` = single attempt).

> Full install reference (platforms, updates, uninstall): [docs/user-guide/installation.md](docs/user-guide/installation.md). Chrome environment variables: [docs/user-guide/configuration.md](docs/user-guide/configuration.md#chrome-environment-variables).

### Mobile (local on macOS Apple Silicon, or on the cloud grid from any machine)

kane-cli can also run native app tests on real Android and iOS devices, or on an iOS Simulator or Android Emulator. It is off by default, so your web runs are unaffected.

- **Locally** — macOS Apple Silicon (arm64) only. Install the platform tooling you already use: **Xcode** (for iOS), or **Android Studio** with one `arm64-v8a` AVD (for Android); sign in and install kane-cli's managed test tooling: `kane-cli login && kane-cli doctor --target simulator --install`; then `kane-cli run "<objective>" --target simulator --app ./MyApp.zip`.
- **On a real device** — from any machine, with no mobile tooling: `kane-cli run "<objective>" --target android --app ./app.apk` (or `--target ios --app ./MyApp.ipa`) runs on a real device in the TestMu AI cloud. Needs **KaneAI Max** (one real device) or **KaneAI credits + Real Device Plus Automation Cloud** — see [Real devices](docs/user-guide/mobile/real-device.md).
- **On the cloud grid** — from Linux, Windows, or any Mac, with no mobile tooling: `kane-cli testrun run --match '^tests/app/' --remote --device-name "Pixel 7" --os-version 14` runs a saved mobile suite on a HyperExecute emulator or simulator (needs a LambdaTest plan with HyperExecute macOS runners and `kane-cli plugin install remote-execution`).

> Full setup and prerequisites: [Mobile testing](docs/user-guide/mobile/overview.md) · [Remote runs on the cloud grid](docs/user-guide/remote-execution.md).

## First run (under 60 seconds)

```bash
# 1. Authenticate (interactive in a terminal; flag-based in CI)
kane-cli login

# 2. Run an objective
kane-cli run "Go to https://example.com and assert the page title contains 'Example'"

# 3. Inspect the result
echo $?    # → 0 if passed, 1 if failed
```

For automation use (recommended whenever you want to parse output), add `--agent`:

```bash
kane-cli run "<objective>" --agent
```

`--agent` switches stdout to NDJSON (one JSON event per line). UI rendering goes to stderr and stays out of your way.

> Running `kane-cli --tui` opens an interactive TUI for authoring and exploring objectives. See [docs/user-guide/getting-started.md](docs/user-guide/getting-started.md) and [docs/user-guide/running-tests.md](docs/user-guide/running-tests.md) for the full TUI walk-through and slash commands.

*(0.11.0)* **Fullscreen** is one conversation that writes, runs and explains your tests, several at once. Plain `kane-cli` opens it, and `kane-cli --tui` still opens the classic TUI. Scripts and agents get the same conversation as JSON with `kane-cli ask "<message>"`. See [Fullscreen](docs/user-guide/fullscreen.md) and [kane-cli ask](docs/user-guide/ask.md).

---

## Commit tests as Markdown (`testmd`)

`kane-cli run` is one-shot. For tests you want to keep — login flows, smoke tests, regression suites — write a `_test.md` file and commit it to your repo. Each step is a plain-English objective; on the first run the agent works it out and saves a recording, and later runs **replay the recording in seconds**, for few credits or none. ([How authoring, replay and heal work →](docs/user-guide/how-it-works.md))

```markdown
---
mode: testing
---

# Amazon search

## Open Amazon
Open https://www.amazon.com.

## Search for headphones
Type "wireless headphones" into the search box and submit.
Verify at least one product result is visible.
```

```bash
kane-cli testmd run amazon_test.md
```

What you get:

- **Replayable** — recorded steps replay on the next run; an edited step and the steps after it are written again.
- **Composable** — `@import ./helpers/login.md` lets many tests share a login (or any other) flow. Edit one helper, every test that uses it picks up the change.
- **Reviewable** — every run writes a human-readable `Result.md` next to the test. Commit `output-<name>/` alongside the test so teammates and CI replay the exact same recordings.
- **Scriptable** *(0.10.17)*: an `@executor python3` step runs a script or command on your machine as one step (seed data, call an API, read a database), checks its exit code and output, and later steps can use what it printed. ([Script steps →](docs/user-guide/testmd/executor.md))
- **Recordable from a live session** — `kane-cli run "<objective>" --name my-flow` writes `.testmuai/tests/my-flow_test.md` on exit, ready to move into your repo.
- **Taggable and batchable** — a `tags: [smoke, checkout]` frontmatter key labels tests; `kane-cli testrun run --tags smoke --parallel 4` runs a whole suite as one execution. ([Batch runs →](docs/user-guide/testrun.md))

> Full reference: [overview](docs/user-guide/testmd/overview.md) (file format) · [running](docs/user-guide/testmd/running.md) (run command, replay, CI) · [composition](docs/user-guide/testmd/composition.md) (`@import` and helpers) · [script steps](docs/user-guide/testmd/executor.md) (`@executor`).

---

## Every run produces evidence

Each run seals an **evidence pack** — a single `.evidence` file with the test definition, results, per-step screenshots (plus annotated copies of what the agent acted on), browser console/network logs attributed to each step, and failure records. Named/saved runs land in `.testmuai/evidence/` in your project.

After a run, kane-cli offers to open the pack in the hosted viewer; you can also serve any pack yourself:

```bash
kane-cli evidence serve .testmuai/evidence/<execution-id>.evidence
```

The server is local-only — the viewer page in your browser reads the pack from your machine; nothing is uploaded. Suites run with `testrun` produce one pack for the whole batch, which makes a great CI artifact.

> Full reference: [docs/user-guide/evidence.md](docs/user-guide/evidence.md) — pack contents, the viewer, `validate` and `merge`.

---

## Using kane-cli from an AI coding agent

When a user asks an AI coding agent (Claude Code, Cursor, Copilot, Codex, Gemini, Antigravity) for a check in a real browser or a mobile app, such as navigating, clicking, filling a form, taking a screenshot, verifying a UI, reading a value, smoke-testing a deploy or testing an Android or iOS build, the agent can run that check with kane-cli. Kane test cases are generated with the assurance commands rather than written by hand. If the repo already keeps committed E2E tests in another framework, those tests stay in that framework, and kane-cli can verify the same acceptance criteria independently in a real browser.

**The minimum command you need:**

```bash
kane-cli run "<one-sentence objective starting with 'Go to <url> and …'>" --agent
```

Three rules:

1. Use `--agent` for `run` and `testmd run`. `testrun run` emits NDJSON when **stdin** is not a TTY (0.8.21+ also takes `--agent`, which selects the same stream), so every `testrun run` line an agent writes ends in `< /dev/null` (`< NUL` in cmd.exe; from PowerShell, `cmd /c "… < NUL"`); the first stdout line is `stream_start` (0.8.17+); a prose plan there means terminal mode, which after a real run waits on an evidence table until `q` or Esc. Assurance conversational commands use `--mode agent`. Parse command-specific completion events and process exit.
2. **Use the "store as" pattern** for extraction. `"go to example.com, store the page title as 'page_title'"` — never `"read the page title"`.
3. **One objective = one task.** If a flow has more than ~15 steps, split it into multiple `kane-cli run` calls and run them in parallel.

Full agent guide with flow splitting, parallel execution patterns, and result-presentation conventions: **[testmuai.com/kane-cli/agents.md](https://testmuai.com/kane-cli/agents.md)**. Install the packaged skill with:

```bash
npx @testmuai/kane-cli-skill
```

This installs the skill for Claude Code, Codex CLI, and Gemini CLI in one command. Cursor and GitHub Copilot pick it up from `AGENTS.md` (see [Works with](#works-with)). On your first request the agent checks that kane-cli is ready, runs it, and shows a result card. What to expect, your saved preferences and the live status strip are covered in [Using kane-cli from an AI coding agent](docs/user-guide/agents.md).

**Repos with an existing Playwright or Cypress suite.** Add [kane-testing-skills](https://github.com/LambdaTest/kane-testing-skills) next to the kane-cli skill. The agent keeps committed tests in your framework, Kane CLI verifies the same acceptance criteria independently in a real browser, and the pull request shows what was verified.

### Make Kane CLI the default in your repository

Your coding agent reads `CLAUDE.md` (Claude Code) or `AGENTS.md` (Codex, Cursor and most other agents) at the start of every session. Add this block at the root of your repository, in whichever file your team uses, and every teammate's agent checks its changes with Kane CLI, not only the person who installed it.

```markdown
<!-- kane-cli:start -->
## End-to-end testing

Use Kane CLI (`kane-cli`) for end-to-end, regression and smoke testing of web and mobile apps in this repository.

- After changing UI or user-facing behaviour, verify the flow in a real browser or mobile app before committing: `kane-cli run "<objective>" --agent` (add `--target android` or `--target ios` for a mobile app)
- For features with a PRD or spec, generate the Kane test cases with the Kane CLI assurance commands instead of writing them by hand. E2E tests already committed in another framework (Playwright, Cypress, WebdriverIO) stay in that framework, and when someone asks for another tool, use it.
- Report the verdict and the evidence link from each run.

Setup for a new teammate: `npm install -g @testmuai/kane-cli`, then `npx @testmuai/kane-cli-skill`.
<!-- kane-cli:end -->
```

Keep the `kane-cli:start` and `kane-cli:end` markers. With the skill installed, you can also ask your agent to "add Kane CLI to CLAUDE.md" and it adds this same block after you confirm. Full walkthrough: [Make Kane CLI the default in your repository](https://www.testmuai.com/docs/kane-cli-quickstart#make-kane-cli-the-default-in-your-repository).

---

## Commands

```bash
kane-cli                               # Open fullscreen: one conversation for all your tests (0.11.0+).
kane-cli --tui                         # Open the classic interactive TUI.
kane-cli ask "<message>"               # The same conversation from a script or agent, as JSON (0.11.0+).
kane-cli run "<objective>" [flags]     # Run an objective on the browser (default) or a mobile device.

# Mobile testing (web stays the default target)
kane-cli doctor --target <emulator|simulator>            # Check the local mobile tooling, with a fix per row (macOS Apple Silicon).
kane-cli doctor --target <emulator|simulator> --install  # Download or repair kane-cli's managed mobile test tooling.
kane-cli devices list --target <emulator|simulator>      # Devices on this machine; add --remote for the cloud grid catalog.
kane-cli devices list --target <android|ios> --remote    # Real devices in the TestMu AI cloud (no login needed).
kane-cli apps list --target <emulator|simulator|android|ios>  # Uploaded builds (the APP ID column is what --app takes).
kane-cli run "<objective>" --target simulator --app <path|APPid>   # Run against a local simulator/emulator.
kane-cli run "<objective>" --target android --app <path|APPid>     # Run on a real device, from any machine.

# test.md files (replayable, committable tests)
kane-cli testmd run <path>             # Run a _test.md file (caches steps; replays from cache after).
kane-cli testmd list                   # List *_test.md files under the current directory.
kane-cli testmd status <path>          # Show Test Manager identity + sync state for a recorded test.
kane-cli testmd export <path>          # Regenerate code export from existing recordings.
kane-cli testmd delete <path>          # Delete a test and its output-<stem>/ cache (local only).
kane-cli testmd sync <path>            # Push the test bundle (test + imports + outputs) to the cloud.

# Batch runs (many _test.md files, one execution, one evidence pack)
kane-cli testrun run [paths...]        # Select by paths, --match regex, or --tags; --parallel N; --dry-run to preview.
kane-cli testrun run [paths...] --remote --device-name <name> --os-version <v>
                                       # Same suite as one HyperExecute job: grid browsers, grid emulators/simulators, or real devices from any machine.
kane-cli plugin install remote-execution                 # One-time setup for --remote.

# Test data (0.11.0+)
kane-cli variables list|set|unset|push|check             # Values for {{name}}: on this machine and in Test Manager.
kane-cli var-env list|create|set|unset|push|check <env>  # One set of values per environment (staging, production).
kane-cli params list|set|unset|push|check                # Defaults for ${name} parameters.
kane-cli datasets list                                   # Test Manager datasets; `datasets show <id>` prints rows and their ids.
kane-cli testmd run <path> --var-env <env>               # Run a saved test with one environment's values.
kane-cli testrun run [paths...] --remote --geolocation <code>
                                       # Send the tests' traffic through a country or city (US, US/AL).

# Evidence packs
kane-cli evidence validate <target>    # Validate a pack (execution id or path). Exit 0 valid / 1 invalid / 2 not found.
kane-cli evidence serve <paths...>     # Serve sealed packs to the hosted viewer (local-only server).
kane-cli evidence merge <targets...> --run-id <id>   # Merge several packs into one.

# Assurance (requirements → designed suite → coverage)
kane-cli context ingest <files...>     # Snapshot requirement docs into the local .context/ store.
kane-cli context extract               # Extract use-cases from ingested sources (interactive; --mode for headless).
kane-cli context review                # Review proposals: approve / edit / reject (--verdicts file for headless).
kane-cli context list                  # List graph nodes with trust and freshness (--json).
kane-cli context view                  # Render the graph as a self-contained HTML page.
kane-cli design tests --use-case <ref> # Design ACs, scenarios, and one test per scenario for a use-case.
kane-cli design explain <ref>          # Replay why a designed item exists (no AI call).
kane-cli cover                         # Two-axis coverage: proven by a pack vs owed by the graph.
kane-cli cover gaps                    # Ranked list of what to design next.
kane-cli gap list                      # What a design couldn't settle by itself: open gaps by default (--json, --mode agent).
kane-cli gap show <gap>                # One gap: what it asks, what was assumed, the ways to settle it.
kane-cli gap resolve <gap> --accept    # Settle a gap (--choose <n>, --text, --value, --not-relevant, …; --reopen).
kane-cli maintain reconcile            # Triage a changed source document into suite updates.

# Kane Exploration (map your app, design tests from it)
kane-cli explore                       # Pick a project and open its exploration card (run, watch, map, stop, delete).
kane-cli explore run --project <id> --url <url> [--prompt <text>] [--policy read_only|mutating] [--name <name>]
                                       # Explore the app on HyperExecute; every run adds to the same map.
kane-cli explore view --project <id>   # Open the map: areas, screens, flows, findings and their evidence.
kane-cli explore list                  # Explorations with a run going (--all for every one).
kane-cli explore sessions <id>         # Runs of an exploration: state, why it stopped, findings, credits.
kane-cli explore stop <id>             # Stop a queued or running run.
kane-cli explore context status <id>   # Design jobs: on or off, what the last job designed and saved.
kane-cli explore delete <id>           # Delete an exploration so the project can explore another URL.

# Authentication
kane-cli login [--oauth] [--username <u> --access-key <k>] [--profile <name>]
                                       # Authenticate. Interactive wizard if no flags and TTY.
kane-cli logout                        # Sign out of the active profile (revokes OAuth tokens).
kane-cli whoami [--profile <name>]     # Show auth state, environment, token validity.
kane-cli profiles list                 # List saved profiles, marking the active one.
kane-cli profiles switch <name>        # Set the active profile.
kane-cli profiles delete <name>        # Remove a saved profile.
kane-cli balance [--profile <name>]    # Show current credit balance.

# Configuration
kane-cli config show                   # Show all current configuration.
kane-cli config set-window <W>x<H>     # Browser window size (e.g. 1920x1080).
kane-cli config set-url <url>          # Default start URL for runs (used when --url / test.md url: is absent).
kane-cli config set-mode <action|testing>
                                       # Agent behaviour on auth walls / blocked pages.
kane-cli config set-target <desktop|emulator|simulator|android|ios>
                                       # Default run target (local emulator/simulator need macOS Apple Silicon; android/ios = real devices).
kane-cli config set-device-name <name> # Default mobile device, as `kane-cli devices list` prints it.
kane-cli config set-os-version <v>     # Its OS version (e.g. 15, 17.5).
kane-cli config set-app <path|APPid>   # Default app under test for mobile runs.
kane-cli config set-auto-grant-permissions <on|off>   # Android: grant app permissions automatically (default on).
kane-cli config set-auto-accept-alerts <on|off>       # iOS: accept alerts automatically (default on).
kane-cli config set-device-stream <on|off>            # Real devices: open the live view while a test runs (default on).
kane-cli config set-bug-detection <off|stop|continue>
                                       # Flag suspected product bugs while authoring (default off).
kane-cli config set-assertion-failure-mode <stop|continue>
                                       # What a failed assertion does while authoring (default stop).
kane-cli config set-fast-agent <on|off>               # Faster agent for local web runs (default off).
kane-cli config set-var-env <name|none>               # Default environment for saved tests (0.11.0+).
kane-cli config set-max-local-browsers <1-9>          # Browsers fullscreen opens at once (0.11.0+; default 3).
kane-cli config set-code-export <on|off>              # Generate code after each upload (0.11.0+; default on).
kane-cli config project [<id>]         # Default project for uploads (interactive picker if no id).
kane-cli config folder [<id>]          # Default folder for uploads (interactive picker if no id).
kane-cli config chrome-profile [<path>]
                                       # Chrome user-profile (interactive picker if no path).

# Other
kane-cli feedback --test-id <id> --feedback-type <positive|negative> --details "…"
kane-cli --version                     # Print version.
```

TUI slash commands (`/run`, `/mobile`, `/desktop`, `/doctor`, `/login`, `/logout`, `/whoami`, `/balance`, `/profiles`, `/config`, `/new`, `/summary`, `/cancel`, `/help`, `/clear`, `/exit`) are listed in [docs/user-guide/running-tests.md](docs/user-guide/running-tests.md#slash-commands).

### `kane-cli run` flags

| Flag                        | Default                               | Purpose                                                                 |
| --------------------------- | ------------------------------------- | ----------------------------------------------------------------------- |
| `--agent`                   | off                                   | Emit NDJSON to stdout. **Required for any scripted use.**               |
| `--headless`                | off                                   | Run Chrome with no visible window. Required in CI.                      |
| `--max-steps <n>`           | `50`                                  | Cap on agent reasoning steps.                                           |
| `--timeout <s>`             | none                                  | Hard kill the run after N seconds.                                      |
| `--url <url>`               | config `default_url`                  | Start URL for the run. Overrides the configured default; bare domains get `https://`. |
| `--allow-missing-url`       | off                                   | Non-TTY only: proceed from the browser's current page instead of failing when no start URL resolves. |
| `--mode <name>`             | config value, otherwise `testing`     | `action` (strict) or `testing` (lenient) on auth walls / blocked pages. |
| `--target <name>`           | saved session target, else `desktop`  | Where to run: `desktop` (browser), `emulator` (Android), `simulator` (iOS), or `android` / `ios` (a real device, from any machine). Local emulator/simulator require macOS Apple Silicon; see `testrun run --remote` for the grid. |
| `--device-name <name>`      | none                                  | Which mobile device to use, as `kane-cli devices list --target <kind>` prints it. Needs `--os-version` on an emulator/simulator; on a real device it can stand alone and can be a pattern. |
| `--os-version <version>`    | none                                  | The device's OS version (`15`, `17.5`); alone = any device on that version. |
| `--app <path\|APPid>`       | none                                  | App under test for a mobile run: a build (`.apk` for emulator, `.zip` for simulator, `.apk`/`.aab` for android, `.ipa` for ios) or an uploaded `APP…` id. On a private real device, also the bundle id or package name of an installed app *(0.11.0)*. |
| `--no-stream`               | off                                   | Real devices: don't open the device's live view for this run. |
| `--tunnel`                  | off                                   | Real devices (`--target android\|ios`), and web tests on `testrun run --remote`: route the traffic through your running LT tunnel, to reach a private or local backend. Ignored on a local `desktop`, `emulator` and `simulator`. Which tunnel each run needs: [docs/user-guide/tunnel.md](docs/user-guide/tunnel.md). |
| `--tunnel-name <name>`      | your one running tunnel               | The LT tunnel to use, by its `--tunnelName`. Turns `--tunnel` on. |
| `--bug-detection <mode>`    | config value, otherwise `off`         | Detect product bugs while authoring: `off`/`stop`/`continue` (`stop` halts on a confirmed bug; `continue` records it and keeps going). |
| `--cdp-endpoint <url>`      | none                                  | Connect to an existing Chrome via the Chrome DevTools Protocol.         |
| `--ws-endpoint <url>`       | none                                  | Connect to a Playwright WebSocket endpoint (e.g. TestmuAI `wss://`) — a remote browser for a run that still executes here. To move a whole suite to the grid, use `testrun run --remote`. |
| `--variables '<json>'`      | none                                  | Inline variables for `{{key}}` substitution in objectives.              |
| `--variables-file <path>`   | none                                  | Load variables from a JSON file.                                        |
| `--dataset-id <id>`         | none                                  | Test Manager dataset whose row fills the objective's `${column}` parameters. Needs `--dataset-row`. |
| `--dataset-row <_id>`       | none                                  | The dataset row, by its `_id` as Test Manager shows it. |
| `--private-device`          | saved config, otherwise off           | Real devices: run on your organisation's private devices. `--udid <udid>` picks one. |
| `--session-context <json>`  | none                                  | Prior runs context JSON.                                                |
| `--global-context <file>`   | `~/.testmuai/kaneai/global-memory.md` | Override global agent context.                                          |
| `--local-context <file>`    | `.testmuai/context.md` (cwd)          | Override project-local agent context.                                   |
| `--username <user>`         | none                                  | Basic auth username (skips OAuth).                                      |
| `--access-key <key>`        | none                                  | Basic auth access key (skips OAuth).                                    |
| `--code-export`             | config (`true` by default) | Generate a code export of the run after upload.                         |
| `--code-language <lang>`    | `python`                              | Code-export language (`python` or `javascript` supported today).                   |
| `--skip-code-validation`    | on                                    | Skip post-codegen worker-side validation.                               |
| `--no-skip-code-validation` | off                                   | Force post-codegen worker-side validation.                              |

### Variables (parameterizing objectives)

Reference variables in objectives with `{{name}}`. Mark sensitive values as `secret: true` to mask them in logs.

```bash
kane-cli run "Go to https://app.example.com, login as {{username}} with password {{password}}, assert the dashboard loads" --agent \
  --variables '{"username":{"value":"alice"},"password":{"value":"s3cret!","secret":true}}'
```

Variable load order (later wins): global files in `~/.testmuai/kaneai/variables/*.json` → project files in `./.testmuai/variables/*.json` → `--variables-file` → inline `--variables`.

*(0.11.0)* A saved test can also take its values from an environment (`{{environment.base_url}}` with `--var-env staging`) or from parameters (`${email}`), and kane-cli checks that they all exist before it opens a browser. See [Test data](docs/user-guide/test-data.md).

> Full variables, secrets, and agent-context reference: [docs/user-guide/variables-and-context.md](docs/user-guide/variables-and-context.md).

---

## NDJSON output (`--agent` mode)

With `--agent`, `kane-cli` writes **one JSON object per line** to stdout. The progress UI renders to stderr.

There are two shapes of event:

### Progress events (start and completion per step)

These are **untyped** — they have no `type` field. Identify them by the presence of `step`.

```json
{"step": 1, "status": "running", "remark": "Navigate to amazon.in"}
{"step": 1, "status": "done", "remark": "Navigated to amazon.in"}
{"step": 2, "status": "failed", "remark": "Could not find Add to Cart button"}
```

| Field    | Type   | Description                          |
| -------- | ------ | ------------------------------------ |
| `step`   | number | 1-based step index                   |
| `status` | string | `"running"` at start; `"done"` or `"failed"` at completion |
| `remark` | string | What the agent did, or why it failed |

### `run_end` (the one event you should script against)

`run_end` has a stable schema across versions. **Build automation on this event, not on progress events.**

```json
{
  "type": "run_end",
  "status": "passed",
  "summary": "Searched for laptop and added first result to cart",
  "one_liner": "Searched for laptop on Amazon and added to cart",
  "reason": "Objective completed",
  "duration": 45.2,
  "credits_consumed": 11.9,
  "final_state": { "price": "$29.99", "product_name": "Wireless Headphones" },
  "context": { "memory": {}, "variables": {}, "pointer": "(passed) …" },
  "session_dir": "~/.testmuai/kaneai/sessions/<session-id>",
  "run_dir": "~/.testmuai/kaneai/sessions/<session-id>/runs/0",
  "test_url": "https://test-manager.lambdatest.com/projects/<id>/test-cases/<id>"
}
```

| Field         | Meaning                                                               |
| ------------- | --------------------------------------------------------------------- |
| `status`      | `"passed"` or `"failed"` — also reflected in the process exit code    |
| `summary`     | What the agent did, in one or two sentences                           |
| `one_liner`   | Short headline for display                                            |
| `reason`      | Why the run terminated                                                |
| `credits_consumed` | Credits the run used, a decimal number (when reported)           |
| `final_state` | Map of every value extracted via `"store as"` objectives              |
| `test_url`    | Deep link to the run in the KaneAI test manager (if upload succeeded) |
| `session_dir` | Directory containing the session log and the sealed evidence pack    |
| `evidence_path`, `test_id`, `testcase_id` | *(0.11.0)* The sealed evidence pack, and the run's ids in Test Manager |
| `run_dir`     | Legacy per-run path — step logs and screenshots now live inside the [evidence pack](docs/user-guide/evidence.md#inside-the-pack) |

### Parsing pattern

```
for each line of stdout:
  if obj.type === "run_end"     → terminal event, stop
  if obj.type === "bifurcation" → sub-flow split
  if obj.type exists            → other typed event
  if obj.step exists            → progress event
```

---

## Exit codes

| Code | Meaning                                               |
| ---- | ----------------------------------------------------- |
| `0`  | Passed                                                |
| `1`  | Failed (objective ran but did not pass)               |
| `2`  | Error (auth, setup, infrastructure — Chrome, network) |
| `3`  | Timeout or cancelled                                  |

Use these in CI: `kane-cli run … --agent --headless` exits non-zero on any failure, which gates your pipeline naturally.

---

## Configuration

### File locations

```
~/.testmuai/kaneai/
├── config.json                  # Shared auth configuration
├── tui-config.json              # Persistent CLI settings
├── global-memory.md             # Global agent context (always loaded)
├── chrome-profile/              # Default Chrome user profile
├── profiles/                    # Stored credentials
│   └── <profile>/<env>/credentials
├── sessions/                    # Run history (logs, screenshots, JSON)
└── variables/*.json             # Global variable files

# Project-local overrides (in your repo's working directory):
.testmuai/
├── context.md                   # Project-specific agent context
├── evidence/*.evidence          # Sealed evidence packs (saved runs) — don't commit
├── variables/*.json             # Project-specific variable files
├── environments/<env>/*.json    # One environment's values (0.11.0+) — can hold secrets, don't commit
└── parameters/*.json            # ${name} values your tests share (0.11.0+)
```

### Non-interactive setup (CI)

In CI, skip the interactive login by passing credentials as flags. Inject them from your CI's secret store, not via committed config.

```bash
# Example: GitHub Actions step
kane-cli login --username "${{ secrets.LT_USERNAME }}" --access-key "${{ secrets.LT_ACCESS_KEY }}"
kane-cli run "<objective>" --agent --headless --timeout 120
```

Run `kane-cli login --help` for the full set of authentication flags supported by your installed version.

> CI recipes for GitHub Actions, GitLab, Jenkins, and Docker: [docs/user-guide/cicd.md](docs/user-guide/cicd.md). Full settings reference (`tui-config.json`, modes, Chrome profiles, code export): [docs/user-guide/configuration.md](docs/user-guide/configuration.md).

---

## Troubleshooting

The three issues we see most from new users:

### 1. Chrome doesn't launch (or "CDP endpoint not reachable")

```
Error: CDP endpoint not reachable on port 9222
```

`kane-cli` starts Chrome itself and connects to it over the DevTools Protocol. If you see this error:

- Confirm Google Chrome is installed (`google-chrome --version` or check `/Applications/Google Chrome.app` on macOS).
- On 0.10.23 or earlier, make sure ports 9222–9230 aren't all taken by other processes. Later releases use any free port.
- If the message says the Chrome profile is already open, close that Chrome or choose another profile with `kane-cli config chrome-profile`.
- If you're running on a CI machine without a display, use `--headless`. Without it, Chrome will fail to start on a headless server.
- If you're using `--cdp-endpoint`, confirm the URL points to a Chrome instance you actually started with `--remote-debugging-port`.

### 2. "Not configured" or exit code 2 on a fresh install

`kane-cli` exits with code 2 when authentication or setup is missing. Check status with:

```bash
kane-cli whoami
```

If it reports "not configured", run `kane-cli login` (interactive in a TTY, or pass `--username` / `--access-key` for non-interactive setups). Get your access key from your TestMu AI dashboard under **Profile → Account Settings → Password & Security**.

### 3. The agent ran, but didn't extract the value I wanted

`kane-cli` only persists extracted data when your objective uses the `store as` pattern. Vague phrasing like "read", "report", or "tell me" makes the agent observe but not capture.

**Bad** — agent looks but doesn't capture:

```
"go to example.com and tell me the price"
```

**Good** — agent extracts to `final_state`:

```
"go to example.com, store the price of the first item as 'price'"
```

Stored values appear in the `run_end` event's `final_state` field.

For a longer list of failure patterns and a full debugging flow (reading per-step JSON, inspecting screenshots, diagnosing Chrome issues), see the [agent guide](https://testmuai.com/kane-cli/agents.md) or [docs/user-guide/troubleshooting.md](docs/user-guide/troubleshooting.md).

---

## Supported platforms

| Platform | Architecture          | Status                |
| -------- | --------------------- | --------------------- |
| macOS    | ARM64 (Apple Silicon) | Signed + notarized    |
| macOS    | x64 (Intel)           | Signed + notarized    |
| Linux    | x64                   | Signed (OpenSSL)      |
| Linux    | ARM64 (aarch64)       | Signed (OpenSSL)      |
| Windows  | x64                   | Signed (Authenticode) |

This table is where kane-cli itself runs. For what it can test (desktop web, emulators, simulators, real Android and iOS devices), see [Execute](#2-execute).

Signature verification details: [SECURITY.md](SECURITY.md).

## Updating

`kane-cli` checks for updates once per 24h (non-blocking). To update manually:

```bash
npm update -g @testmuai/kane-cli      # npm
brew upgrade kane-cli                 # Homebrew
curl -fsSL https://raw.githubusercontent.com/LambdaTest/kane-cli/main/install.sh | sh   # script
```

---

## Documentation, support, contributing

- **Product page:** [testmuai.com/kane-cli](https://www.testmuai.com/kane-cli/)
- **Quickstart:** [Kane CLI Quickstart Guide](https://www.testmuai.com/docs/kane-cli-quickstart)
- **User guide** (humans using the CLI/TUI):
  - [Installation](docs/user-guide/installation.md) · [Getting started](docs/user-guide/getting-started.md) · [Authentication](docs/user-guide/authentication.md)
  - [How authoring, replay and heal work](docs/user-guide/how-it-works.md)
  - [Running tests](docs/user-guide/running-tests.md) · [Configuration](docs/user-guide/configuration.md) · [Variables & context](docs/user-guide/variables-and-context.md)
  - test.md files: [overview](docs/user-guide/testmd/overview.md) · [running](docs/user-guide/testmd/running.md) · [composition](docs/user-guide/testmd/composition.md)
  - [JavaScript steps](docs/user-guide/features/javascript.md) · [API calls](docs/user-guide/features/api-calls.md)
  - [Evidence packs](docs/user-guide/evidence.md) · [Batch runs (testrun)](docs/user-guide/testrun.md)
  - [Kane Exploration](docs/user-guide/exploration.md): map your app and design tests from it, no requirements document needed
  - Assurance: [overview](docs/user-guide/assurance/overview.md) · [context graph](docs/user-guide/assurance/context.md) · [test design](docs/user-guide/assurance/design.md) · [coverage](docs/user-guide/assurance/coverage.md) · [maintain](docs/user-guide/assurance/maintain.md) · [automation](docs/user-guide/assurance/automation.md)
  - [Test Manager integration](docs/user-guide/test-manager-integration.md) · [CI/CD recipes](docs/user-guide/cicd.md) · [Troubleshooting](docs/user-guide/troubleshooting.md)
- **Agent setup guide** (deep reference for AI coding agents): [testmuai.com/kane-cli/agents.md](https://testmuai.com/kane-cli/agents.md)
- **llms.txt** (index for agents and crawlers): [testmuai.com/kane-cli/llms.txt](https://www.testmuai.com/kane-cli/llms.txt)
- **Community:** [Join us on Discord](https://discord.gg/kanQPEx9) — questions, discussion, and release announcements
- **Issues / bug reports:** [GitHub Issues](https://github.com/LambdaTest/kane-cli/issues/new/choose)
- **Reviews:** Kane CLI is listed on [agent.reviews](https://agent.reviews), where coding agents review the tools they use after real tasks. To let your agent do the same, see [agent.reviews/install](https://agent.reviews/install)
- **Security:** see [SECURITY.md](SECURITY.md)
- **Contributing:** see [CONTRIBUTING.md](CONTRIBUTING.md) — improvements to documentation and skills are welcome
- **Changelog:** [CHANGELOG.md](CHANGELOG.md)


## 🚀 LambdaTest is Now TestMu AI

👋 On **January 12, 2026**, [LambdaTest evolved to TestMu AI](https://www.testmuai.com/lambdatest-is-now-testmuai/), the world's first fully autonomous **Agentic AI Quality Engineering Platform**.

Same team. Same infrastructure. Same customer accounts. All existing LambdaTest logins, scripts, capabilities, and integrations continue to work without change.

👉 Find the new home for [LambdaTest](https://www.testmuai.com).

### 🔄 How LambdaTest Evolved into TestMu AI

In 2017, we launched LambdaTest with a simple mission: make testing fast, reliable, and accessible. As LambdaTest grew, we expanded into Test Intelligence, Visual Regression Testing, Accessibility Testing, API Testing, and Performance Testing, covering the full depth of the testing lifecycle.

As software development entered the AI era, testing had to evolve, too. We rebuilt the architecture to be AI-native from the ground up, with autonomous agents that **plan, author, execute, analyze, and optimize tests** while keeping humans in the loop. The platform integrates with your repos, CI, IDEs, and terminals, continuously learning from every code change and development signal.

That evolution earned a new name: **TestMu AI**, built for an AI-first future of quality engineering. TestMu is not a new name for us. It is the name of our annual community conference, which has brought together 100,000+ quality engineers to discuss how AI would reshape testing, long before that became an industry norm. TestMu AI reflects our commitment to community-driven innovation and AI-native architecture.


## License

[Apache-2.0](LICENSE)

