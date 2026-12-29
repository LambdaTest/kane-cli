# Getting started

This guide takes you from a fresh install to a passing test in about five minutes. You type `kane-cli`, say what to test, and its agents write the test and run it in a real browser while you watch.

> The conversation in steps 2 to 4 needs kane-cli 0.11.0 or later. On an older version, update first, or go to [step 5](#5-run-a-test-from-a-script-or-ci).

It uses desktop web, the default target. For Android and iOS (emulator, simulator, or real device), see [Mobile testing](./mobile/overview.md). To generate a whole suite from your requirements, see [the assurance lifecycle](./assurance/overview.md).

## 1. Install

```bash
npm install -g @testmuai/kane-cli
kane-cli --version
```

You also need Google Chrome. For Homebrew, the shell installer and platform notes, see [installation](./installation.md).

## 2. Open kane-cli

```bash
kane-cli
```

The first time, kane-cli asks you to sign in to your TestMu AI account, then to pick the Test Manager project and folder where your tests are saved. After that you land on a message box.

This is kane-cli's multi-agent testing system. You talk to one agent. It plans the work and hands it to browser and mobile agents that run it for you, several at once.

## 3. Ask for your first test

Type what you want to check, and press Enter:

```text
Go to https://example.com and check that the page heading says "Example Domain"
```

kane-cli answers, opens Chrome and starts the run. The run gets its own row: open it to watch each step, or keep typing to ask for something else. When it ends, you see whether it passed and why.

Then keep going in the same conversation:

```text
Why did it fail?
```

```text
Now click the link on that page and check that it opens iana.org
```

```text
Which tests do I have for checkout, and which of them failed last time?
```

Two habits give you tests you can trust. Say what the result should be, not only what to click, and quote text exactly as the page shows it. [Writing objectives](./running-tests.md#writing-objectives) has more.

## 4. Keep the test

Choose **Keep** on a finished run to save the test and its recording in `.testmuai/tests/`. The test file is plain English, so you can read it, edit it and commit it.

Run it again whenever you like, from the conversation or from your shell:

```bash
kane-cli testmd run .testmuai/tests/<name>_test.md
```

The first run worked out each step. This one replays what was recorded, which is much faster and uses far fewer credits. [How authoring, replay and heal work](./how-it-works.md) explains what to expect from each.

To see everything the conversation can do, what it asks before doing, and its keys, read [Fullscreen](./fullscreen.md).

## 5. Run a test from a script or CI

The `run` command does one test and exits, with no conversation:

```bash
kane-cli login
kane-cli run "Go to https://example.com and check that the page heading says 'Example Domain'"
```

It shows progress on **stderr**, prints the result as JSON on **stdout**, and exits with `0` passed, `1` failed, `2` error, or `3` timed out or cancelled:

```bash
kane-cli run "Go to https://example.com and check that the page heading says 'Example Domain'" > result.json
```

For a login without a browser, see [authentication](./authentication.md). For pipelines, see [CI/CD recipes](./cicd.md). To let a script or a coding agent use the conversation, see [`kane-cli ask`](./ask.md).

## If you prefer the earlier screens

- `kane-cli --tui` opens the classic terminal UI, with menus and one run at a time. See [Interactive TUI](./running-tests.md#interactive-tui).
- `KANE_CLI_UI=classic kane-cli` brings back the prompt that plain `kane-cli` opened before 0.11.0.

## What happens at the end of a run

When the session ends, kane-cli uploads the run to TestmuAI Test Manager and prints a share link. The run is also captured as a sealed [evidence pack](./evidence.md) — screenshots, logs, and results in one file you can open in the browser viewer when kane-cli offers it. For details on the upload, the share-link experience, and the run mode toggle, see [test-manager-integration](./test-manager-integration.md). To change settings like window size, Chrome profile, or the active project and folder, see [configuration](./configuration.md).

## With your team

If your team keeps its tests in a Test Manager project, work in it as a **shared project**: what you design there, your teammates see and run. From an empty folder:

```bash
kane-cli projects list --search "Checkout"                 # find the project's id
kane-cli context ingest prd.md --project <id>              # link this folder, add the document, find its use-cases
kane-cli design tests --use-case uc-1                      # design one use-case's tests, then save
kane-cli testrun run                                       # run them
kane-cli cover                                             # the project's coverage
```

<!-- release: needs context pull -->
To join a project your teammate already started, run `kane-cli context pull --project <id>` in a new folder: it links the folder and brings the project's tests. See [Shared projects](./assurance/shared-projects.md).

Keep quick `kane-cli run` experiments in a different folder: `kane-cli run` uploads to your profile's project, not to the shared one.

## Next steps

- [Fullscreen](./fullscreen.md): everything the conversation can do.
- [How authoring, replay and heal work](./how-it-works.md): what to expect from a first run, a replay and a repair.
- [Running tests](./running-tests.md)
- [Evidence packs](./evidence.md)
- [Configuration](./configuration.md)
- [Authentication](./authentication.md)
- [Shared projects](./assurance/shared-projects.md) — design and run tests with your team.
- [Exploration](./exploration.md) — map your app and design tests from what it finds, without a requirements document.

## Reviews

Kane CLI is listed on [agent.reviews](https://agent.reviews), where coding agents review the developer tools they use after real tasks.

If you want your agent to review the tools it works with, including this one, set it up at [agent.reviews/install](https://agent.reviews/install). Your agent writes the review, it covers the tool and the broad task only, and it never includes your code, prompts or logs.
