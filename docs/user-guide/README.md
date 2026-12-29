# kane-cli user guide

kane-cli is one end-to-end testing package with three pillars:

1. **Generate**: point it at your requirements (a PRD, a spec, or a description) and it designs the suite: use-cases, acceptance criteria, scenarios, and one runnable `_test.md` test per scenario.
2. **Execute**: run plain-English tests on **desktop web** (Chrome), the **Android emulator**, the **iOS simulator**, and **real Android and iOS devices** in the TestMu AI cloud: one-shot objectives, committed `_test.md` files, or whole suites.
3. **Prove**: every run seals an evidence pack, and coverage reports what execution proved against each acceptance criterion and what is still owed.

```
  GENERATE                                              EXECUTE                          PROVE
requirements ──► use-cases ──► acceptance ──► scenarios ──► tests ──► runs ──────────────────► evidence ──► coverage ──► maintenance
  (ingest)       (extract       criteria                  (_test.md)  (web, emulator,           (sealed      (cover)     (reconcile)
                  + review)     (design)                               simulator, real device)   packs)
```

## Start here

Type `kane-cli` and say what you want to test. It opens a multi-agent testing system in your terminal: ask about your project, write tests, and run them side by side, all from one view.

- [Installation](./installation.md) — npm, Homebrew, shell script; Chrome requirements.
- [Getting started](./getting-started.md) — from a fresh install to a passing test in five minutes, in one conversation.
- **[Fullscreen](./fullscreen.md)** *(0.11.0)*: everything that conversation can do, what it asks before doing, and its keys.
- **[How authoring, replay and heal work](./how-it-works.md)**: what a first run checks, when a test replays, what a repair changes, and what kane-cli won't do.
- [Authentication](./authentication.md) — OAuth, username/access-key, profiles, CI logins.
- [Using kane-cli from an AI coding agent](./agents.md): what your agent does on a first run, your preferences, and the live status strip.

Every page is standalone, so you can also start wherever your job starts.

## 1. Generate tests

- **[The assurance lifecycle](./assurance/overview.md) — start here**: the journey, the vocabulary, and when to use it instead of `generate`.
<!-- release: needs context pull -->
- **[Shared projects](./assurance/shared-projects.md)** *(0.10.0)*: work in your team's Test Manager project. Link a folder, join a teammate's project, bring the project's tests into your folder, and see the project's coverage.
- [Building the context graph](./assurance/context.md) — ingest sources, extract use-cases, review what's trusted.
- [Designing tests](./assurance/design.md) — acceptance criteria, scenarios, and one runnable test per scenario.
- [Generate test cases](./generate-test-cases/overview.md) — scenarios and cases from a plain-language description ([workflow](./generate-test-cases/workflow.md)).
- **[Exploration](./exploration.md)**: no requirements to start from? An explorer walks your app on HyperExecute, maps its screens, flows and findings, and designs tests from what it found into your Test Manager project.
- [Sharing a local store](./assurance/sharing.md): for a local store only. One shared location (GitHub, S3-compatible, or a folder); publishing, taking your teammates' records, cloning, and decisions when two people change the same thing. For a team in Test Manager, use [Shared projects](./assurance/shared-projects.md).
- [Automation](./assurance/automation.md) — the headless contract: modes, NDJSON streams, exit codes, CI shapes.

## 2. Execute tests

| Target | Flag | Runs from |
|---|---|---|
| Desktop web (Chrome) | default | macOS, Linux, Windows |
| Android emulator | `--target emulator` | macOS Apple Silicon, or any machine with `testrun run --remote` |
| iOS simulator | `--target simulator` | macOS Apple Silicon, or any machine with `testrun run --remote` |
| Android real device | `--target android` | Any machine ([plan required](./mobile/real-device.md#plan-requirements)) |
| iOS real device | `--target ios` | Any machine ([plan required](./mobile/real-device.md#plan-requirements)) |

### Web and every target

- [Running tests](./running-tests.md) — writing objectives, the `run` command and its flags, the classic TUI.
- [kane-cli ask](./ask.md) *(0.11.0)*: the same conversation from a script or an agent, as JSON.
- [JavaScript steps](./features/javascript.md) *(0.10.23)*: run your own code in the page, or describe what you want.
- test.md files: [overview](./testmd/overview.md) (the file format) · [running](./testmd/running.md) (replay, caching, CI) · [composition](./testmd/composition.md) (`@import` and shared helpers) · [script steps](./testmd/executor.md) (`@executor`: run a command or script as a step).
- [Batch runs (testrun)](./testrun.md) — many tests, one execution, one evidence pack.
- [Remote runs (`--remote`)](./remote-execution.md) — the same suite as one HyperExecute job: grid browsers, grid emulators/simulators, and real devices from any machine.
- [Reaching localhost or a private app](./tunnel.md) — the LT tunnel each kind of run needs, from your machine or on HyperExecute.

### Mobile

- **[Mobile testing overview](./mobile/overview.md)**: start here for the real-device, local, and cloud-grid paths and what each needs.
- [Real devices](./mobile/real-device.md): real Android and iOS devices in the TestMu AI cloud, from any machine (`--target android|ios`).
- [iOS Simulator setup](./mobile/simulator.md): install Xcode, then let kane-cli install its tooling (local runs).
- [Android Emulator setup](./mobile/emulator.md): install Android Studio and an arm64 AVD, then let kane-cli install its tooling (local runs).

## 3. Prove and maintain

- [Evidence packs](./evidence.md) — the sealed proof every run produces: screenshots, logs, results, the viewer.
- [Policies and verdicts](./policies.md) *(0.10.0)*: judge a pack against quality gates (no broken tests, a pass-rate floor, every test asserting something) and fail CI on a failed verdict.
- [Bug memory and feedback](./bugs.md) *(0.10.7)*: the application bugs failed tests run into, remembered as `BUG-<n>`; mark them, add notes, and shape the next failure diagnosis.
- [Coverage](./assurance/coverage.md) — what execution proved vs what the design still owes.
- [Maintaining the suite](./assurance/maintain.md) — reconcile the suite when a requirement document changes.

## Checks and assertions

- [Checkpoints overview](./features/checkpoints/overview.md) — every assertion type: [visual](./features/checkpoints/visual.md), [textual](./features/checkpoints/textual.md), [URL](./features/checkpoints/url.md), [title](./features/checkpoints/title.md), and [DevTools](./features/checkpoints/devtools/overview.md) (network, console, performance, cookies, storage, clipboard).
- [API calls in objectives](./features/api-calls.md) · [Browser state](./features/browser-state.md).
- [Email testing with Test Inbox](./features/test-inbox.md): give a run a real address with `{{inbox.<name>}}`, then read a code or a link from the email that arrives.

## Reference

- [Configuration](./configuration.md) — settings, modes, [fast agent](./configuration.md#fast-agent), Chrome profiles, environment variables.
- [Variables & context](./variables-and-context.md) — `{{variables}}`, secrets, agent context files.
- [Test data](./test-data.md) *(0.11.0)*: environments such as staging, parameters, datasets, and the commands that manage and check values.
- [Test Manager integration](./test-manager-integration.md) — projects, folders, uploads.
- [CI/CD recipes](./cicd.md) — GitHub Actions, GitLab, Jenkins, Docker.
<!-- release: needs kane-cli-pr 1.1.0 -->
- **[kane-cli on GitHub pull requests](./github-app.md)**: comment `@kane-cli` on a pull request and kane-cli runs the tests the change affects against the PR's own build, then answers with results, evidence and merge checks. Setup with the Kane GitHub App, comment examples, and configuration.
- [Troubleshooting](./troubleshooting.md) — failure patterns and the debugging flow.
