# Changelog

All notable changes to kane-cli will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.11.1] - 2026-12-29

### Stricter healing
- **A repair fixes how a step is done, not what it has to prove** — moved and renamed buttons still heal. A check on a value you wrote that is false on the page now fails, with the expected and the actual value.
- **Some tests that passed before can fail now** — up to 0.11.0, a false check could be repaired too. Look at the values before you change the test.
- **A repair can't weaken a test** — one that does less, or checks less strictly, than the recording is refused, with the reason. The saved recording stays as it was.
- **You can see what was repaired** — a step that passed only after a repair says `Passed after repair`, with what changed.
- **Recordings made before 0.11.0 replay and heal as before** — run a test once with `--author` to record it again under the new rules.
- **Turn healing off** with `--no-adaptive-heal`. Real devices don't heal.

### Clearer failures
- **Replays stop and name the cause** — when the app can't be reached, answers with a server error or shows an unexpected sign-in page, or when credits run out, the test stops with `Stopped:` and the reason.
- **502, 503 and 504 get one more try** — a page that answers with one of these is loaded once more before the test stops.
- **Pages that don't load are reported as failures** — a reload, back, forward or new tab that fails is reported with the browser's own error, instead of counting as done.
- **An inbox that can't be read says so** — an email step no longer reports it as "no email matched".

### Test data and environments
- **Cloud jobs keep their environment** — `testrun run` no longer stops before the first test when the job supplies the environment through `ENVIRONMENT_ID`.
- **Default datasets work without a flag** — a saved test that uses `${name}` takes its values from the first row of its default dataset in Test Manager. These win over values under `parameters:` in the file.

### Fewer wrong results
- **Text you type isn't mistaken for a check** — a step such as `Type Verify the page header is shown into the title field` no longer fails its first run.
- **Drag, hover, file upload and long-press count as actions** — a step that only does one of these no longer fails its first run.
- **Lost decimal points and empty lists are caught** — a field that turns 151.08 into 15108 no longer passes. On mobile, neither does a check that only compares two empty lists.
- **Replayed API steps show this run's response** — not the one from the recording.

### Explorations
- **An exploration that couldn't try anything now fails** — with the reason and exit code 1, instead of ending as completed.
- **Self-signed certificates work on remote browsers by default** — `--no-ignore-cert-errors` checks them again, and `--ignore-cert-errors` accepts them on a local browser.
- **A page that can't load says why** — with the browser's own error. On a run through a tunnel, the tunnel is no longer always named as the cause.

### Security
- **Secrets are masked in more places** — they show as `***` in a test run's events and in the session summary. Files from earlier runs aren't changed.

## [0.11.0] - 2026-12-28

### A multi-agent testing system in your terminal
- **One conversation, a team of agents** — type `kane-cli` and describe the goal. A conversation agent plans the work and hands it to browser and mobile agents that run it for you.
- **Ask about your project** — your tests, past runs and results, settings, test data and the files in your repo, answered in plain language.
- **Generate tests by asking** — describe a flow and get a ready `test.md` to review, or have an agent record the test by running it in a real browser.
- **Run them side by side** — up to 3 local browsers at once by default, and you can raise it to 9. Keep typing while they work.
- **Everything in a single view** — chat, live runs, charts, setup and a page for each run, `test.md` and testrun, without leaving the terminal.
- **You stay in charge** — file changes wait for your Write, Edit or No, and cloud runs always wait for your yes. **Enter** or **Esc** aimed at the input box never answers a decision for you.
- **Asks before it fails** — missing test data is requested up front instead of failing mid-run.
- **At home in any terminal** — light-terminal colours, narrow windows, correct redraw on resize, a two-pane `/config` screen, and a session that keeps its state after a restart.
- **Prefer the old prompt?** — this view is now what `kane-cli` opens. Set `KANE_CLI_UI=classic` to bring the old prompt back; `kane-cli --tui` still opens the classic terminal UI.

### New: `kane-cli ask`
- **The same conversation agent, from a script or a coding agent** — `kane-cli ask "Check that the login page loads"` sends one message and prints the answer as JSON.
- **You decide what runs** — `ask` hands you the exact commands for tests and file changes, and never starts a test or saves a change by itself.
- **Carry on where you left off** — add `--conversation <id>` to follow up or to answer a question.
- **Proposals say what they need** — a proposed test lists the values it requires before it runs.
- **Clear output for scripts** — bad input comes back as JSON too, and resume commands are kept exact.
- **The chat manages more for you** — saved tests, policies and settings.

### Test data, variables and datasets
- **New `variables`, `var-env` and `params` commands** — list, set, unset, push and check the values your tests need.
- **`--var-env` picks the variable environment for a run** — test data is checked before the run starts, and parameters now reach `--remote` jobs too.
- **Values live in `.testmuai/variables`** — and a saved test can be re-run with its variables.
- **Datasets** — `datasets list` and `datasets show`, with a test's declared `${x}` defaults sent on commit.
- **Everything says "set" or "not set"** — one consistent way to see whether a variable has a value.

### Secrets never leave by accident
- **Secrets are masked everywhere** — step recordings, file reads, standalone sync and the whole `--remote` payload, including nested folders and environment secrets, on the grid and locally.
- **`--remote` refuses to upload secret values** — it scans the repository diff, blocks a committed recording that contains a secret, refuses secret files, and tells you per file what to do (including committing a removal you already made).
- **Tokens stay hidden in the chat** — they are masked wherever they appear in a file it reads.
- **Tests never store a secret's value.**

### Mobile, geolocation and private devices
- **Run tests from another country** — `--geolocation` works on `testmd run` and `testrun run`, and you can ask for it in the chat.
- **Launch an installed app by bundle id** — `--app` works on private devices and hub devices; if the app isn't there, the run fails at start instead of hanging.
- **Clearer session failures** — an agent run that can't start a session now says why.

### New defaults and other changes
- **Stricter checks while a test is recorded** — a run fails when a step's action was never done, a quoted text isn't on the page, or a check read nothing. On by default.
- **Signed-out runs exit with code 2** — the auth error, not a generic `1`.
- **Projects are easier to set** — `config project <name>` takes a name and stores the id Test Manager returns; a missing project tells you what to do.
- **Runs started by another program** — they get their own Chrome, their questions reach you, and the run is recorded in Test Manager with its test case, links, failures and bugs. A run killed early still finishes its report, and a stopped run reads as cancelled.
- **Only an `application_issue` verdict is reported as a bug.**

## [0.10.23] - 2026-12-24

### JavaScript steps (web)
- **Run your own code** — put JavaScript in a step and it runs exactly as you wrote it. Or describe what you want and kane-cli writes the script.
- **Act on one element** — a script can run on a specific element of the page, available in your code as `el` (for example `el.click()`).
- **Use the result later** — a value the script returns can be stored in a variable for later steps.
- **Failures are visible** — if your script throws an error, the step fails and shows it.

### Email steps
- **Email steps replay** — a `Read email {{inbox.<name>}}` step in a `_test.md` file now replays: it waits for the email and saves its values for later steps.
- **Email steps survive an upload** — uploading a test keeps its email step and the inbox it reads.
- **Inbox names are checked first** — a name that breaks the naming rule is reported, with a suggested fix, before a browser opens.
- Test Inbox is off by default. Turn it on with `kane-cli config set-test-inbox on`.

### Fast agent (opt-in)
- **A faster agent for web runs** — opt in with `kane-cli config set-fast-agent on`, or in the TUI under Config → Fast Agent.
- It applies to web runs on your own machine. Mobile runs, `explore` and `testrun run --remote` keep using the standard agent.

### Changed: "not present" checks are stricter
- **Hidden content is looked at first** — before a check that something is *not* on a web page can pass, kane-cli now accounts for collapsed sections, open dialogs and content that is still loading. A check that used to pass too early may now fail.

## [0.10.22] - 2026-12-24

### iOS testing on current tooling
- **iOS simulators now run on Xcode 27** — the newest simulator and OS images are supported, so recent iPhone and iPad targets are available without pinning an older toolchain.

### More predictable capture timing
- **Capture starts at `DOMContentLoaded`** — this is a default change: kane-cli no longer waits for network activity to settle before settling on a capture cadence.
- **Pages that keep a connection open no longer stall a run** — sites with websockets, long-polling, analytics beacons, or streaming requests used to delay capture indefinitely while waiting for network quiet. Capture now begins as soon as the DOM is ready.
- **Timing is consistent between runs** — because the cadence is anchored to a fixed page lifecycle event rather than variable network conditions, repeat runs of the same flow line up more closely.

## [0.10.21] - 2026-12-21

### Gaps you can see and answer
- **New gap commands** — `gap list`, `gap show`, and `gap resolve` let you see what a design couldn't determine, read the details, and answer it directly.
- **Answering is forgiving** — type a free-form answer next to an option and the option is kept; a bare-word answer to a decision keeps your exact wording; answers are checked against that gap's own options.
- **Resolve tells you what happens next** — the resolve line says whether your answer needs an update, and running `gap resolve` with no flag lists the flags that gap actually accepts.
- **Readable output** — `gap show` puts the date of an answer before the answer itself, list output says why each gap is shown, and durations or amounts always state their unit.

### Gaps work the same in local folders and shared projects
- **Same commands in both places** — `gap list` and `gap resolve` work the same in a local folder and in a shared project.
- **Folder history is kept** — a folder records what was done to each gap.
- **Every design reports its gaps** — designs are handed the project's known gaps at the start and say what they did with each one.

### Answers that stick
- **A settled gap stays settled** — once decided, a project-level gap is never raised again by a later design; it can only be explicitly reopened, and a reopen is offered only when it would actually be taken.
- **Conflicting updates are refused** — an update that would undo something you settled is sent back instead of silently applied.
- **Nothing gets lost mid-flight** — an answer given during a design that didn't complete is saved as waiting rather than dropped, an answer that never landed is named, and a save tells you which answers it couldn't record.
- **Stable identifiers** — a gap id you were given keeps finding that gap after updates.

### Linked runs can hold changes
- **Changes to existing use cases are held, not lost** — a linked run can hold a change to an existing use case of any shape, and finishing the session applies those changes.
- **Finishing approves what's new** — completing a held change approves its new use cases while keeping the summary visible and the original citations intact.
- **Waiting answers don't block updates** — a use case that isn't approved yet can be updated while one of its answers is still waiting.

### Clearer "is this design done?"
- **Finished means finished** — a design reads as finished only when what's saved has nothing left to design; a redesign that stopped partway still reports a phase remaining, while a finished design with a gap does not.
- **Continue names the next step** — resuming a design at rest in a linked folder or web session tells you which phase comes next.

### New defaults
- **No default limit on actions or model calls** — runs are no longer capped by a built-in number.
- **No default per-screen cap** — `--depth-caps` is now the only cap.
- **Wall clock follows your job** — a run's default wall clock now matches the HyperExecute job timeout.

### Fixes
- **Local updates after an answer** — a local update that follows an answer no longer requires an approved use case.

## [0.10.20] - 2026-12-17

### Email testing with Test Inbox
- **Tests can use a real email address** — write `{{inbox.signup}}` in a step and kane-cli resolves it to a live session address. No unresolved-variable warning, and the address becomes a run variable other steps can reuse.
- **The agent can make its own inbox** — steps can call `list_inboxes` and `create_inbox`, and an address the agent picks mid-run is available to every step after it. Reusing an inbox gives the run a fresh address, and the name check runs while authoring.
- **Phones get Test Inbox too** — phone sessions can create and read inboxes, and a phone step typing `{{inbox.x}}` reaches the executor correctly. A retried phone step types its own address instead of the failed attempt's.
- **Email reads are bounded and predictable** — a read waits at most 60 seconds, polls for the newest messages, and the email tool tells the agent to open the message before reading it.
- **Opt-in** — Test Inbox sits behind a config switch, is never enabled for explore runs, and the session's inbox is released when the session ends.
- **Clearer failures** — a network error on an inbox call now surfaces as an `InboxError` instead of crashing the run, and an email rule with no sender and no subject is asked about again rather than silently accepted.

### Replaying email steps
- **Email reads replay deterministically** — the recorded rule is reused on replay, email elements carry stable test ids so no healing is needed, and a phone tape replays its email read on the email browser.
- **Replay only claims an email once the read passes** — no more runs that look successful on an email step that never actually matched.
- **Replay fails clearly on email steps it can't handle** — including `vision_query` reads, instead of failing in a confusing way.
- **Fixed inboxes behave sensibly** — a fixed inbox is accepted on replay and refused while authoring, and replay outputs no longer leak a Test Inbox address.
- **The email page uses the right browser** — device runs launch the Chrome on the local machine for the email page, and only when that executable actually exists.

### Android live view in frame sessions
- **Android keeps its live view inside frame sessions** — the scrcpy v3 stream keeps the device visible instead of going dark.
- **Frame screenshots explain themselves** — screenshots accept `1`, require an explicit target, and tell you why Android live view is off when it is.
- **Rollout is controlled** — a frame-stream flag gates the new behavior, so Android live view can be switched off independently.

### Better evidence when a run fails
- **A failed `@executor` step leaves a trail** — you get a `failure.yaml` plus a root-cause analysis instead of just a stack trace.
- **Every `@if` / `@while` check is recorded** — the evidence now shows which conditions were evaluated and what they resolved to.
- **Failed runs are marked failed** — the evidence result is sealed as a failure rather than reporting an ambiguous outcome.
- **Fewer flaky replay screenshots** — the pre-step replay screenshot is retried when it times out.

### Database steps you can inspect
- **DB query steps record where they ran** — the step now captures which database it executed against.
- **Results are attached to the run** — the query result shows up in the uploaded blob, and mobile DB query steps record their result as JSON.

## [0.10.19] - 2026-12-15

### Start without an account
- **Free one-hour trial** — `kane-cli --help --free-onboarding` explains how to get one.
- **Sign in with the trial token** — use `kane-cli login --token <token> --identity <name>`, or set `KANE_CLI_ACCESS_TOKEN` and `KANE_CLI_IDENTITY` to use the trial without saving it.
- **Your own login stays safe** — a trial is saved to its own `trial` profile. Signing in to your account later replaces the trial.
- **See where your trial stands** — the terminal shows that you're on a trial and reminds you 10 and 2 minutes before it ends. After that, no new run starts.

### Saved tests replay more reliably
- **Clicks that open a new tab** — the switch to the new tab is now saved with the test, so replays and exported code continue on the right page.
- **Values that change** — when a test stores a value from the page, it now finds it by its label, so a later run picks up the new value instead of a wrong one.

### Lighter long tests
- **No more repeated history** — long tests no longer send the same earlier results again and again, which made each step cost more as the test grew.

## [0.10.18] - 2026-12-15

### Remote web tests run on cloud browsers
- **Cloud browsers for `--remote`** — `kane-cli testrun run --remote` now runs web tests on cloud browsers, from a Linux machine.
- **Reach localhost and private apps** — `--tunnel` and `--tunnel-name` now work for web tests with `--remote`, as they already did for real devices. Start your LambdaTest tunnel with `--env ht-prod` first.

### Retries start with a clean browser
- **Nothing carries over from the failed attempt** — when kane-cli heals a failed web test and tries again, it first clears the browser's cookies, storage and open tabs. This now covers `testrun` tests, cloud browsers and `--ws-endpoint`.
- **Your own Chrome is left alone** — a browser you connect with `--cdp-endpoint` keeps its cookies and tabs.

## [0.10.17] - 2026-12-12

### Run shell commands as a real test step
- **`@executor` is a first-class testmd step** — authored, parsed, resolved and run deterministically alongside your browser steps, on web and mobile.
- **Runs wherever your test runs** — the interactive terminal path, the runner, and `--remote` grid sessions all dispatch `@executor` steps, and env variables reach the grid intact.
- **Replay actually re-runs it** — a pure replay executes the `@executor` step instead of silently marking it passed, and a replayed step gets the variables its `env` block names.
- **Env sees what earlier steps stored** — values captured by previous steps are visible to an `@executor` command's environment.
- **Tapes are lossless** — `pre_setup` and assertions survive replay and export, and a mobile `@executor` step now exports instead of vanishing.

### When an executor step goes wrong, you can tell why
- **Clear failures instead of silent passes** — an unparseable, empty, or unstartable command fails the step, and a non-zero `pre_setup` exit fails it too.
- **Evidence you can read** — each step gets an `stdout.log`, an executor block with outcome, per-check results and timeout output; failed steps stay in the authored execution blob.
- **Tape errors explain themselves** — an `@executor` tape error states why the step failed.
- **Timeouts clean up after themselves** — a timed-out command takes its child processes with it.
- **Logs never collide** — each runner process keeps its executor logs in its own directory, and a crashed replay keeps its log.
- **Correctly labeled** — `@executor` steps show up as *executor*, not *import*, in `Result.md` and events.

### Safer executor configuration
- **Include paths can't escape your repo** — an `@executor` include that points outside the repo root is refused.
- **Sync tells you up front** — testmd sync refuses a test whose `@executor` steps need included files; the refusal belongs to sync, so `--remote` still runs the test.
- **Executor ids stay ids** — an id that isn't a plain name can never be turned into a log path.

### Locators that hold up
- **Clicks land on the right element** — a ref on a child of a button clicks that child, and a retargeted click is scoped to the child only if the child actually takes it.

### One-time codes are treated as secrets
- **`{{totp.x}}` is minted at type time** — `kane-cli explore` types a freshly generated code and keeps only the reference on the tape.
- **Never typed into a pop-up fill** — a one-time code is a secret, so pop-up fills won't type it.
- **Missing seed stops the run** — an exploration with `{{totp.x}}` and no seed halts as `secrets_missing` instead of typing garbage.
- **Passed through as written** — `{{totp.x}}` in `--deps` and `--prompt` goes through unmodified.

### Confluence and Jira on self-hosted
- **No more scraped sign-in pages** — a failed self-hosted lookup is refused outright, an Atlassian sign-in page is never saved, and Jira reads no longer report as "not connected".
- **Links resolve correctly** — a Confluence link's reader is decided before its id, self-hosted attachments keep their route in linked folders, and a page re-read stays unchanged.
- **Reconcile names the real page** — a `/display` refusal points at the page's `/pages/<id>` link.

### Smaller behavior changes you'll notice
- **Continue mode continues** — with `--assertion-failure-mode continue`, `kane-cli testmd` keeps authoring past a failed assertion, including a failed final check. Replay still stops at the first failure.
- **Scheme-less URLs open** — a navigation URL held in a variable with no scheme now opens.
- **Lighthouse on grid sessions** — a replayed web `/scan` step requests Lighthouse when running on the grid.
- **Network queries match by URL pattern** — a network query step now honors the URL pattern you give it.
- **iOS scrolling is more precise** — a window scroll targets only a list that names itself.
- **Clearer unrunnable tests** — Test Manager now shows when a test can't run in classic mode.

## [0.10.16] - 2026-12-08

### New timeout defaults
- **Pages get 60 seconds to load** — the default Playwright navigation timeout is now 60s, so heavy apps, cold starts, and slow staging environments stop failing on the first hop.
- **Actions get 60 seconds to land** — clicks, typing, and waits for elements now default to a 60s action timeout, which cuts down on flaky failures when a component renders late.

## [0.10.15] - 2026-12-07

### Finding the right folder is easier
- **Nested Test Manager folders show up as a tree** — the folder picker, the folder setting in your config, and the folders list all reflect the real nesting instead of a flat list, so deep structures are navigable.

### More control in mobile runs
- **Kill and relaunch the app mid-run** — mobile runs can now stop and start the app under test, which makes cold-start flows and post-crash recovery testable end to end.

### Context off no longer changes behavior
- **A failed check at run start is retried either way** — when the Lattice check fails as a run begins, kane-cli retries it whether or not context is enabled, so runs don't die on a transient startup failure.
- **Exploration runs still tag unshared projects** — an exploration marks its unshared project correctly even with context off, keeping project state consistent between modes.

## [0.10.14] - 2026-12-01

### Blank pages get a real diagnosis
- **The first page is judged by what's on screen** — instead of applying per-site rules, kane-cli looks at the rendered page and names what it found.
- **Empty results are labeled honestly** — a run that lands on nothing now reports a blank page or a bot wall, rather than falling back to the catch-all "unreachable."

### Re-run commands you can actually paste
- **Copy, paste, run** — suggested re-run commands come out of the terminal cleanly, with no stray wrapping or characters to strip out.
- **Variables show their source** — each value in a re-run command says where it came from, so it's clear what's from your environment versus the run itself.

### Quieter error output
- **No empty error read-backs** — when there's nothing meaningful to show about a run error, kane-cli stays quiet instead of printing a hollow section.

### Runs survive a bad section
- **One blocked area doesn't end the run** — a fenced-off section is skipped rather than aborting everything, and several areas can be fenced together in a single run.

## [0.10.13] - 2026-11-30

### Run errors you can act on
- **Failures say why, in plain words** — a read-back that finds nothing explains what it looked for, and a failed sign-in reports the walk's own error instead of a generic failure.
- **Every failure carries a re-run command** — shown on the terminal, on the end screen, and in `kane-cli sessions --run`, in the correct form for remote runs and without the command repeating itself.
- **Errors surface in the explore view** — a failed run shows its error directly on its Activity row, so you don't have to dig into logs to find out what happened.
- **Out-of-date controller is called out locally** — kane-cli tells you on your machine, naming the release you're on, and never reports it upstream.
- **Errors arrive with context** — the stop reason and what the worker actually saw are reported as one error code, together with the screenshot from the moment of failure.

### The prompt is the brief
- **`--focus` is gone** — the prompt you write is the run's brief, and it's printed back at the start of the run so you can see exactly what the run was told to do.
- **Named sections are hard fences** — call out a section in the prompt and the run stays inside it; prompts without a named section behave exactly as before. The brief tells you which mode you're in.

### Functional findings runs
- **Runs clean up only after themselves** — cleanup deletes the record the run created, and nothing else.
- **Create screens are found by URL or heading** — no more guessing which page the form lives on.
- **No personal data in `run.log`** — values used during a run stay out of the log file.
- **Form filling follows rules, then reads back** — values are planned from the form's own rules, and the run confirms what it entered before marking the task complete.

### Sessions that hold up
- **A slow session restore no longer loses the session** — kane-cli waits it out instead of starting over.
- **Your app's `localStorage` survives the session seed** — state your app stores locally is kept intact.
- **Landing on a sign-in page is reported as a lost session** — instead of the run quietly continuing as a signed-out user.

### Clicks that land
- **Vision clicks use the row's real text** — opening an item targets what's actually on screen rather than an assumed label.
- **Replayed vision clicks re-locate themselves** — a replayed click finds its target again from that step's description, so replays survive small layout shifts.

### Values and secrets
- **Plain values are only substituted as whole tokens** — a value is never spliced into the middle of a longer string.
- **Values written plainly in dependencies or the prompt are used as written** — and if setup can't complete with them, the run ends with a clear `setup_failed` instead of continuing in a broken state.
- **Validation messages never echo your values** — both validators run through a single review gate, and no source value appears in any message.

## [0.10.12] - 2026-11-30

### Mobile replay evidence is cleaner
- **One screenshot per step** — each replay step captures its own screenshot instead of bundling several, so evidence lines up one-to-one with what happened.
- **Asserts no longer duplicate captures** — an assert reuses the screenshot from the step just before it rather than taking a redundant one.

### Knowing which app is on screen
- **App detection that keeps up with navigation** — the app on screen is read once per replay and re-read whenever the app changes, so evidence is attributed to the right app.
- **Taps reset stale app names** — after a tap, the previously held app name is discarded instead of being carried over into the next step.
- **Unknown app on first read is retried** — if the first read comes back empty, kane-cli tries again instead of recording an unknown app.
- **App name is used only where it belongs** — it feeds the evidence URL and nothing else, so an incorrect read can't affect replay behavior.

## [0.10.11] - 2026-11-26

### Use cases file themselves under entities
- **Saved use cases file themselves** — after a save in a linked folder, kane-cli files the session's new use cases under the project's entities, and creates a new top-level entity when none fits.
- **Explorations file theirs too** — the use cases an exploration saves are filed the same way.

### Variables and secrets follow the file
- **`{{global.x}}` and `{{secrets.user.x}}` work the same everywhere** — `kane-cli testmd run` and `kane-cli testrun run --remote` both use the variables file's value when it holds one, create a global Test Manager doesn't have yet, and treat a test's own `{{secrets.user.x}}` as a secret.
- **An empty entry no longer erases a Test Manager global** — for a variable your test writes as `{{global.x}}`, an empty entry in the variables file leaves Test Manager's value as it is.
- **Designed tests write prefixed names** — in a linked folder, a design names globals as `{{global.x}}` and secrets as `{{secrets.user.x}}`, and lists both among what its tests need.

### Saves that collide explain themselves
- **Name already taken?** — a save refused because another save used the same name says so and starts again instead of failing silently.
- **Renumbered saves list the new ids** — the receipt, the summary and agent mode all name the ids a save was given anew, and a refusal caused only by numbers taken first says so, grouped by kind then number.

### Secrets stay redacted
- **Redacted in more places** — masking applies first, recorded tests name secrets without their values, sealed evidence packs carry none, and evidence HARs redact the app's auth headers.
- **Failure triage shows real values** — a failed check reports the value it actually compared, not the `{{store_key}}` template.

### Evidence
- **More complete evidence packs** — page traffic between steps is kept, and the browser closes before the pack is sealed and uploaded.

### Fixes
- **Names with emoji and joined characters survive** — a zero-width joiner between two characters is preserved.
- **A second Ctrl+C while exiting exits at once.**

## [0.10.9] - 2026-11-24

### Clearer device targeting
- **The tunnel is for real devices only** — both the help text and the TUI now say so outright, instead of leaving you to discover it mid-run.
- **Private devices appear in the TUI** — your organization's dedicated devices show alongside the shared pool.
- **A curated catalog with a TIP badge** — recommended targets are called out visually so you can pick a sensible device without scanning the full list.

### A tidier run view
- **One-line Run bar and richer Session details** — the run status collapses to a single line, with the full context moved into Session details.

### Fixes you may have hit
- **DevTools queries work on Windows** — runs that inspect page internals no longer fail on Windows machines.
- **A test that ran zero steps still produces a valid pack** — empty runs no longer leave you with an unusable artifact.

## [0.10.8] - 2026-11-21

### Failures you can actually read
- **Every failed run ends with one red step** — instead of scattered or missing failure output, each failed exit produces a single red `AGENT_INFO` step that marks exactly where the agent gave up.
- **Error codes are written in English** — generated steps carry a readable label as their error code rather than an internal enum name.
- **Step history stays honest** — the failing step is flagged in place, and the surrounding steps, their IDs, and their titles are left exactly as they were recorded.

### Improvements in replay stability
- **Recorded budgets never shrink your defaults** — a re-read budget captured during recording can extend, but no longer shortens, the binding's default budget.

## [0.10.7] - 2026-11-20

### Bug tracking that feeds back into analysis
- **Mark the bugs a test hits** — the new `kane-cli bugs` commands record known bugs against a test, and the next RCA run reads them instead of starting from scratch.
- **Your org's own RCA categories** — `kane-cli bugs categories` lists the available root-cause categories and lets you add and manage the ones specific to your organization.
- **Known bugs and categories show up in results** — the known bug ID and the org category name are carried through to `failure.yaml`, so triage output matches what you recorded.
- **Take back feedback the same way you gave it** — `kane-cli bugs retire` now makes it clear that feedback can be withdrawn regardless of how it was submitted.

### Named explorations
- **Name an exploration when you start it** — `kane-cli explore run --name <name>` labels the exploration it creates, and the name follows through to the export so runs are easy to find later.
- **Retries keep their identity** — retrying an exploration without passing a name no longer loses track of it.

### Remote runs on Windows
- **`testrun --remote` works from Windows** — kane-cli starts HyperExecute and sends the grid POSIX-style paths, so remote runs no longer break on Windows path separators.

### Requests go out the way you configured them
- **Custom headers are sent on test runs** — headers configured for a test are now included in `kane-cli test` runs.
- **Header problems never kill a run** — a bad or unusable custom header is handled gracefully instead of failing the whole run.

### More trustworthy TLS and clearer replay evidence
- **Corporate and self-signed certificates work everywhere** — background worker threads now use the same OS certificate store trust as the main thread, so runs behind a proxy or custom CA behave consistently.
- **Assertion details survive into triage** — passed assertions carry their checks into the evidence, and failed assertions carry both the expected and observed values into the verdict.

## [0.10.6] - 2026-11-17

### Scrolling that tells you the truth
- **A scroll that moves nothing now fails** — authoring scrolls, coordinate (vision) scrolls, and scrolls that never ran are reported as failures, the same way a locator click that misses one is, instead of passing quietly.
- **Until-scrolls fail when the condition is never met** — no more runs that scroll forever and then move on as if they succeeded.
- **Scroll detection reaches further** — scrollable regions inside cross-origin (out-of-process) iframes, dialogs in front of the page, and `<body>` scrolling under a locked `<html>` are all detected and tagged, including horizontal scrollers.
- **Text-mode page output shows what scrolls** — the page document lists scrollable containers, so you can see what the agent has to work with.
- **Scroll results are judged on scroll offsets** — the screenshot comparison is gone, so a visually similar page no longer hides a scroll that never happened.

### Remote runs handle variables and secrets properly
- **Pool variables per member** — a `--remote` job names each member's pool variables and carries their secrets from the vault, so remote runs behave like local ones.
- **Secrets keep their bare names** — remote member secrets are pushed under the same plain names your laptop runs use, stored under a vault key kane-cli owns.
- **Global vs. secret is decided by your authoring run** — on the grid, the authoring record determines which bare names bind as globals and which as secrets, and bindings are carried through replays.
- **Empty seeded globals resolve correctly** — a global seeded with no value on the grid now resolves through the binding instead of dropping out.
- **Variable scoping is clearer** — variables are step-scoped, environment names follow one rule, and globals stay laptop-only.

### Coverage without the extra flags
- **Coverage comes from your Test Manager project** — the final evidence merge and the pack shipped by a task ask the project for coverage directly; no `--coverage-project` flag needed in a Test Manager job.
- **`--remote` jobs name the project by id** — Test Manager job output identifies its project by id, and both the flag and the job skip a project with no use cases.
- **Logs stay clean** — job login details and failure details stay out of the printed log, and coverage comments and test names no longer carry triage ids.

### Mobile replay of API responses
- **Stored API response values replay on mobile** — a mobile `api_response` extraction keeps its Python extraction code, replay carries the extracted outputs through to the binding, and hand-off follows the tape's platform.
- **Missing extraction code is named** — replay tells you which extraction is missing its code instead of failing opaquely.

### Fixes and defaults
- **Self-healing runs on every web replay** — page-code healing runs on each web replay, and heals now warn and bind rather than silently rewriting.
- **Dropdown options stay targeted** — when selector resolution retargets to a parent `<select>`, the original option locator is preserved.

## [0.10.5] - 2026-11-16

### Run stats you can trust
- **Heal counts come from the real heal chain** — the number of self-healing attempts in a run is read directly off the heal call chain, so the totals shown match the steps kane-cli actually took.
- **Replayed runs report the same stability numbers** — telemetry for stability and self-healing is carried through replay, so a replayed run no longer shows different stats than the original.

### Exported code that matches your test
- **If/else branches compare the right value** — exported automation code now compares the operand from your step instead of an empty string, so conditional branches behave the same in exported code as they do in the run.

## [0.10.4] - 2026-11-12

### Every run is now traceable
- **Commands report their own lifecycle** — every command emits a start and end event, including `run`, `testmd run` and `explore`, so a run's shape is visible even if it dies early.
- **Sessions say what they are and how they ended** — session start records the surface and target; session end records the outcome, including sessions that exit without finishing.
- **Failures carry an error code, a domain and the actual error** — no more guessing from a bare stack trace, and a `testmd` run that throws now logs why before closing its session.
- **Ctrl+C is recorded as a signal exit, not a crash** — interrupting a run no longer pollutes your history with phantom crashes.
- **Telemetry is always on** — there is no opt-out, and usage before login is attributed by machine id.

### Exit codes you can trust
- **A failed test is not a CLI error** — test failures and CLI failures are now reported on separate lanes, so scripts and CI can tell them apart.
- **A command that needs a login says so** — instead of a generic failure, kane-cli reports the missing login explicitly.
- **A run that produces no result still fails** — an empty result no longer slips through as a success.

### Replay that repairs itself
- **Reads heal instead of giving up** — screenshot and page-code reads run through a repair loop before failing, and a heal that finds nothing is reported as a failed read rather than a silent pass.
- **Screenshot reads record the question they asked** — and are checked the same way replay asks it, so verification matches intent.
- **Pages are re-read after hover and drag** — actions that change the page no longer leave replay working from stale content.
- **`query_js` handles code that evaluates to a function** — snippets that return a function now execute instead of erroring.
- **New `@manual` marker** — tag steps that need a human and replay treats them as replay-only, not as something to automate.

### Remote and multi-test runs make sense in the logs
- **`testrun --remote` reports dispatch, outcome and failures** — and every HyperExecute VM session names the job that sent it.
- **A test run coordinator is its own session** — each member run names the run it belongs to and is tagged with its run type, so a parallel suite reads as one tree instead of scattered sessions.
- **`explore` has its own lifecycle events** — start, end and error are logged like any other command.

### Quieter, more useful output
- **Per-item success spam is gone** — repeated success lines collapse into one summary, and normal states no longer emit warnings.
- **Every pipeline stage reports how long it took** — stages end with a duration, making slow steps easy to spot.
- **Debug detail appears only when it matters** — debug lines are held back and released when a run fails, and a passing `test.md` run drops its held step output.
- **Nothing is dropped at the edges** — log lines before attach, after finish and at exit are all kept.

## [0.10.3] - 2026-11-07

### Added
- Real devices can now reach private backends through your LT tunnel. Pass `--tunnel` or `--tunnel-name <name>` to `run`, `testmd run` or `testrun run`. For `testrun run --remote`, start LT tunnel with `--env ht-prod`.
- On web, a type step can ask for a delay, so fields that ignore a normal fill are typed key by key. The delay carries through replay, upload and code export.

### Fixed
- Android vision taps now map to full-display pixels.
- Mobile API calls keep their timeout in milliseconds.
- A session that can't be saved now says why, instead of "No test_id available".
- When a test can't be created, Test Manager's own message is shown.
- A bundle sync failure at save is no longer reported as a commit failure.
- A refused tunnel now lists what to check.

## [0.10.2] - 2026-11-05

### Certificates that follow your runs
- **Python steps trust what kane-cli trusts** — the certificate bundle is handed to Python programs as `SSL_CERT_FILE`, so runs behind a TLS-inspecting proxy or corporate network no longer fail with certificate errors.
- **A broken trust file can't poison a run** — if the configured trust file is missing or invalid, it is never passed along to Python programs instead of being handed over and failing mid-run.

### Failures that explain themselves
- **Locator actions say why they failed** — instead of a bare "action failed", the error names the reason, so you can tell a missing element from a blocked click without digging through logs.
- **Vision-based select no longer claims false success** — if a dropdown selection didn't actually take, the step reports it as a failure.

### More reliable dropdowns
- **Reworded labels don't throw off selection** — when a dropdown option's label is only rephrased (same option, different wording), kane-cli keeps the existing select instead of discarding it and retrying a different way.

### Evidence packs
- **Evidence is sealed as captured** — secret redaction no longer runs over the evidence pack before sealing, so the sealed pack matches exactly what was recorded during the run. Treat evidence packs as sensitive artifacts and store them accordingly.

### Security and runtime updates
- **Bundled Node updated to 24.22.2** — picks up the fix for CVE-2026-111497.
- **Refreshed browser automation bindings** — the bundled Playwright bindings (browser-agent and v16-runner) move to 0.1.54b1 with the latest fixes.

## [0.10.0] - 2026-10-28

### Exploration, end to end
- **`explore run` is remote by default** — runs are pushed, checked and launched on HyperExecute; local-only flags say so in `explore run --help`. `--claim-run` is what the VM uses.
- **Up to 20 cloud browsers at once** — `explore --browser remote` drives LambdaTest Chrome over CDP, opening browsers only as the explorer asks for them, and never leaves a VM running after release.
- **One clean stop** — `explore stop <id>` aborts a queued run and stops a running one cleanly. At the terminal, the first **Ctrl+C** stops, the second acknowledges, the third kills immediately.
- **Scope the run** — `--focus <screen>` starts from one screen of an existing map, `--depth-caps` sets per-depth lease caps, and `--max-parallel N` bounds concurrency.
- **Run policy is explicit** — `explore run --policy read_only|mutating`. Mutating is now the default for `explore run`; read-only blocks writes at the route and browser level and refuses secret controls.
- **`--allow-post`** — name the read-only POST endpoints the gate should let through, or pass `*` for every POST to the run's own domains.

### Seeing what an exploration found
- **`explore view` is a live map** — a React Flow graph of the exploration, paged for maps of thousands of screens, with zoom levels, search, a legend, a findings drawer with filters, and map badges.
- **Watch a run as it happens** — the live view streams each browser's picture through the controller at up to 15 fps, from any replica. The run card's **Watch** opens it.
- **Finding evidence packs** — every finding carries a clip player, Network and Console tabs, before/after screenshots with the acted control boxed, the cause chain, and a verdict. Clips stream as they draw and can be re-requested if one fails.
- **Finding status lifecycle** — open, bug, resolving, resolved, discarded, with a full History that names who changed what and when, including undos.
- **Detectors** — console, network, broken link, slow-request and accessibility (axe-core) findings, plus performance categories and re-check leases that mark results reproduced or not_reproduced.

### Explore from the terminal
- **Bare `explore` opens a project picker and the exploration card** — from there you can run again, open the setup form, view the map, inspect assurance context, or delete with a confirm that **Esc** backs out of.
- **A compact live bar** — polled progress for a running exploration; **Ctrl+C** detaches or stops.
- **Help that reads like help** — `explore --help` explains what explore is instead of calling it "(agent mode)", groups flags with their values and defaults, and moves depth caps, slow budget and recheck into an Advanced group.
- **`explore sessions --run <prefix>`** — a run prefix is matched across every page of results.

### Secrets never leave the worker
- **The content fence** — anything a page displays as a secret is masked before it leaves the worker: bare passwords and card numbers in step text, PINs, CVVs, placeholders, RFC emails, "set password to x" phrasings, and base64 or Basic `user:password` forms.
- **Secret values never hit disk or stdout** — not in `events.ndjson`, not in `tui.log`, not in evidence packs. `explore view` redacts every shape the fence masks, and short bearer tokens in free text read as REDACTED.
- **Login is protected** — the sign-in screen belongs to the setup flow alone, a pop-up never receives a secret, and managed Chrome launches with password leak detection and the password manager off.

### Policies and evidence gates
- **`kane-cli policy`** — list, create and inspect Test Manager policies, plus `kane-cli policy metrics-list` for the metric catalog.
- **Judge a pack against a policy** — `--policy-id` works on `evidence merge` (judges the sealed merged pack), `testrun run` (the published pack, local or remote) and `testmd run` (seals, judges, and ingests the verdicts).
- **`evidence verdict` and `evidence lint-policy`** — read and lint policies over the evidence-cli verdict API. A lint finding's location prints once, and a policy file's path is reported as given.
- **Summaries carry gate totals by severity**, and the metric catalog is snapshotted into every sealed pack so a verdict stays reproducible.
- **A refused or unwritable verdict no longer costs the run its upload** — and failures from evidence-cli are reported as faults instead of crashing the command.

### Working in a shared project
- **Linked folders work across the CLI** — `context ingest`, `context list`, `context pull`, `design tests`, `maintain reconcile`, `maintain evolve`, `cover`, `testrun run` and `testmd run` all run against the shared project. Only paths the assurance store can't serve are refused.
- **`context ingest` takes more** — URLs, references, Jira/Confluence/Linear items and several files in one session, all-or-nothing, with the project's converted sources landing on save.
- **Reviews you can drive** — decide cards on screen, or answer on the agent stream with `--approve` / `--skip` / `--defer`. `--mode override` and `--json` work in a linked folder; a question with no recommended option fails as `NO_DEFAULT_ANSWER` in both override and ci.
- **Sessions survive interruption** — **Ctrl+C** mid-child pauses the session with its resume, a resumed session comes back on the check-in it paused on, and credits count what was already spent.
- **Saves say what Test Manager took** — which scenarios couldn't be covered and why, which test files were written, which values the tests still need, and which cases will update on their next run.
- **Nothing left empty-handed** — an empty linked folder's next step is the pull; a fresh folder is told how to join; a folder with nothing designed leads with the design.

### The assurance job
- **`kane-cli explore assurance-job`** runs the whole design chain unattended, logging progress on stderr so the HyperExecute log says what it did.
- **Clear outcomes** — `MARK_REFUSED` / `PROJECT_NOT_MARKED` when it can't share a project, `LATTICE_UNAVAILABLE` after a retried read, `INGEST_FAILED` with its cause, and `INPUT_INVALID` where it applies.
- **Resumes are honest** — a run that saved nothing says what became of the session, and a resume hint only appears when the session can actually be resumed.
- **`KANE_AJ_CURSOR_FROM`** bounds the job's cut from below; a cut with nothing new counts as handled.

### Agent mode and traceability
- **`--agent` everywhere** — one NDJSON rule across every command, plus `--mode agent` as an alias on `run` and `testmd run`, and `--json` on `extract`, `design tests` and `maintain reconcile`.
- **Every next item is runnable as printed** — agent refusals name the commands you'd run next, with the flags you actually typed preserved.
- **Support ids that lead somewhere** — every support id a person sees reaches the remote log under that id, errors are spooled and sent at exit, and each Lattice call carries its request id, the command's support id and the CLI version.
- **Richer traces** — one trace per session run including its save, each landed design phase traced with its time, and a remote run's log naming its Lattice session and project.

### Tests, designs and files
- **Replaced tests are named, not silently dropped** — a replaced test's file is left in place and labelled with what replaced it and what that new test verifies.
- **Redesigns keep lineage** — a rewritten scenario names the one it replaces via `reuse_of`, the test pair and criteria carry across, and an orphaned criterion is retired only by a forced redesign of its own use case.
- **Start pages and variables** — a design marks the variable a test's first step opens as its start page, under one rule for every test; a save lists the values its tests still need, writes their stubs, and names any test with no start page.
- **Emulator and simulator runs fail fast** — a run with no app to install stops before the case, the replay checks and any device (and before dispatch when remote), and says where the app should come from.
- **Coverage is visible on every run path** — `context view` shows the coverage figure beside designed, `cover gaps` counts criteria not yet run, and a pack sealed on the grid says plainly that it has no coverage rather than promising it later.

## [0.9.0] - 2026-10-15

### Real-device runs
- **Run on real devices from `kane-cli run` or the TUI** — real devices are selectable in both, and a live device window shows the session as it happens.
- **Real-device runs work from any machine** — no local device setup required, and `--remote` now picks sensible device defaults.
- **You're told exactly which plan a real device needs** — when the hub refuses a request on plan grounds, the message names the required plan instead of a generic failure.
- **Clean refusals instead of confusing hangs** — if the hub has no devices for a platform, or a saved app can't run on the chosen device, kane-cli says so and why.
- **Evidence matches the device you actually got** — the run record keeps the hub-allocated device name and slug, the device profile names that device, and the session's alert/permission setting is recorded on the mobile test.

### Variables that resolve at runtime
- **`{{global.…}}`, `{{smart.…}}` resolve when the objective starts** — the agent gets real values, not raw placeholders.
- **Templates with two references work, and captures survive** — multi-reference strings resolve correctly and captured values stay available for later steps.
- **Smart variables now work on Windows** — timezone data ships with kane-cli, so date and time variables resolve instead of erroring.

### Working with uploaded files
- **Reference uploads by alias anywhere in a test** — `{{file.<alias>}}` resolves to the session's cached copy of the file.
- **Aliases are yours for the whole session** — a local alias is reserved up front and can't collide with another file mid-run.

### Control and privacy
- **Each testmd objective can set its own step cap** — `max_steps` applies per objective, with a defined fallback when it isn't set.
- **Live view addresses stay private** — the live view address is no longer exposed, and Chrome profiles created for a run are cleaned up afterward.

## [0.8.23] - 2026-10-12

### Changed

- Maintenance release — packaging/pipeline fixes only, no user-facing changes.

## [0.8.22] - 2026-10-09

### Mobile runs match web runs
- **Replay parity across platforms** — mobile replay now handles hub settings, until loops,and empty steps the same way web replay does.
- **`prefer_intent` works on mobile too** — the mobile executor accepts the same option as the web executor.
- **App launches no longer sink a run** — `activate_app` runs off the main loop and won't fail the run, and the label guard that blocked it is gone.
- **Cleaner mobile recordings** — each step keeps its own label, and no stray navigate step gets inserted.
- **Appium logs where you expect them** — the Appium binding's log now lands in the run log next to the web binding's.

### Imports resolve the way you'd expect
- **An imported file sees its importer's variables** — no more surprise unresolved references.
- **`@import` bindings resolve in the importing file's scope** — and a bare reference in an `@import` row resolves as a bare reference, nothing more.

### Exports that mirror the run
- **`until` inside a taken branch stays inside that branch** — it exports as a loop in the branch rather than being hoisted out.
- **Platform-aware lowering** — the export oracle lowers an `until` op using the tape's platform.

### Account and config commands
- **`kane-cli balance` is unambiguous** — it reports available credits only.
- **`kane-cli config reset-url`** — clears the configured default URL.

## [0.8.21] - 2026-10-05

### Steadier iOS simulator runs
- **No more screenshot crash on off-screen elements** — an element centred far outside the visible screen used to fail the screen read with `IndexError: list index out of range` and end the run on its first step. It is now read normally.
- **Mobile sub-steps use the test's planner** — a login or setup step handed to a sub-agent now runs on the same planner as its parent test, instead of always falling back to the older one.
- **A passed mobile assertion is saved as passed** — assertion results no longer get downgraded in the saved run.
- **A binding that rejects your session options** is now reported as a lost device, not an unexplained crash.

### Mobile replay you can trust
- **Grid-hook steps replay** — the mobile tape now plays back the grid-hook steps instead of skipping them.
- **Output variables flow forward** — every output variable from a mobile step is handed to the next one during replay.
- **`@deeplink` is marked replay-only** — deeplink and grid-hook steps are tagged so replay treats them correctly instead of re-executing them as fresh actions.

### One word for devices and apps
- **`target` replaces `target_kind`** — one device word (`emulator`, `simulator`) is used everywhere, including in the evidence pack, with the old fallbacks removed.
- **App names are consistent** — one helper names the app, so the announce line and the pack always agree.
- **A run with no target says so** — instead of guessing, kane-cli reports that no target was named.

### Web actions that reach hidden elements
- **Clicks land on elements the accessibility tree hides** — kane-cli now acts on DOM-clickable elements that never appear in the AX tree.
- **The AX document is never blank** — actionable timing can no longer wipe it out, and the ref keys are documented.

### Working with agents and automation
- **`testrun run --agent`** — the same stream selected when stdin is not a TTY, so piped and agent-driven runs behave predictably.
- **Piping no longer collides with the command stream** — the command stream is detached from `sys.stdin`.
- **`maintain evolve` is clearer to review** — one batch exit rule, the design agent is told which entity it started on, refusals disclose nothing, dead entities are named honestly, and the checkpoint warning carries its cause.
- **`maintain evolve --mode agent`** — the blast-radius question now rides the pause protocol instead of interrupting the run.

### Smaller things you may notice
- **Project listing is filtered to the KTM product** — fewer irrelevant projects to scroll past.

## [0.8.20] - 2026-10-01

### Mobile and WebView runs behave
- **WebView perception works the same everywhere** — mobile WebView runs now use the same Appium bindings as the rest of the mobile stack, so what the agent sees matches what's on screen.
- **Exports pick the right platform automatically** — the export platform is derived from the session target you locked in, so a mobile run no longer produces desktop code.
- **No more spurious export errors on mobile** — code export validation is skipped for mobile runs instead of failing them.
- **Exiting and resetting match your target** — quitting or resetting a session now cleans up the right state whether you were running locally or against the grid.

### Agents that handle forms better
- **Clearing a field is one action** — web agents get a `clear_input` tool that empties a field outright, instead of simulating a pile of keystrokes.

### Secrets stay out of your logs
- **Typed values are redacted before extraction** — anything the agent types is scrubbed before page content is pulled, so passwords and tokens don't end up in run data.

### Runs land in the right project
- **Your TMS project ID travels with the run** — kane-cli passes it through as `x-project-id`, and reads configuration fresh per request so a project switch takes effect immediately.

## [0.8.18] - 2026-09-25

### Migrated tests replay on solid ground
- **Replay sticks to supported actions** — clear separation of which actions replay, so runs reauthor on unsupported steps rather than producing confusing mid-run behavior.

### A tidier identity check
- **`kane-cli whoami` is shorter** — the Identity panel no longer shows an misleading Expires row.

## [0.8.17] - 2026-09-23

### Output you can parse
- **Non-TTY output is now a versioned NDJSON stream** — every run and `testmd` execution emits structured events with a version stamp at the front, so tooling can depend on the shape of what it reads.
- **Events are also written to `events.ndjson`** — the stream is teed to a file alongside the terminal, so you get a durable record even when the terminal output is dropped.
- **A live run is findable from disk** — an active-run pointer lets a separate process or file reader attach to a run that's already in progress.
- **The wire contract is documented** — the NDJSON event format now has its own reference in the docs, so you can build against it instead of guessing.

### Following a test run, member by member
- **Per-member event logs** — each member of a `kane-cli testrun` writes its own event log instead of everything landing in one interleaved stream.
- **Progress events** — `testrun_progress` events report how far along a run is, making progress bars and CI status reporting straightforward.

### Remote test runs
- **The job URL shows up right away** — `kane-cli testrun --remote` prints the job URL early, so you can open it while the run is still starting.
- **`--remote` no longer changes TTY behavior** — output formatting stays consistent whether you run locally or remotely.

### Windows installs
- **Skill tarballs extract correctly on Windows** — archives are now extracted with relative paths so GNU tar on Windows handles them, fixing failed skill installs.
- **The regression is guarded in CI** — the Windows tar path is covered by tests, so this can't quietly break again.
- **Skill versions are validated, not pasted into URLs** — a bad version is caught up front instead of turning into a confusing fetch error.

## [0.8.16] - 2026-09-20

### Replays that use this run's data
- **Stored values resolve at run time** — a step that stores a parameter now records what this run actually produced, including an empty string, instead of falling back to the author-time value.
- **Replayed API and JavaScript steps feed the next step** — the response from a replayed API call and the result of a replayed JS step reach the operation that depends on them, so downstream steps see real data.
- **`JS` results are recorded as JSON** — no more Python-style reprs in results, so values are directly usable and comparable.
- **JavaScript reaches the page exactly as written** — `JS` scripts are sent verbatim with no substitution, and script matching ignores surrounding whitespace so formatting changes don't break a match.
- **Pure replays carry their own results** — the replay's result bundle reflects that run only, and overlays keep applying correctly even after an instruction is swapped.

### Browser behavior that matches what you configured
- **Your window size is the actual page viewport** — when kane-cli attaches to an existing browser, the configured size applies to the page, with browser chrome measured once rather than through another override.
- **Key combinations use the platform's main modifier** — Cmd on macOS, Ctrl elsewhere, so shortcuts work without per-OS test variants.
- **A disabled playground degrades gracefully** — it drops to read-only instead of aborting the session.

## [0.8.15] - 2026-09-17

### Data-driven runs
- **Feed a test from a Test Manager dataset row** — pass `--dataset-id` and `--dataset-row` and every column in that row becomes a `${col}` parameter inside the run.
- **Rows are addressed by ID, never by position** — a dataset row is identified by its `_id`, so reordering or inserting rows upstream doesn't silently change which row a run picks up.
- **Clear errors when the flags don't line up** — the grid runner checks `--dataset-id` / `--dataset-row` before starting instead of failing mid-run.

### Uploads that find the right file
- **`file_upload` resolves recorded files by alias or name** — a step that referenced an uploaded file during recording now maps to the stored copy at run time, so uploads work on machines that never had the original path.
- **Media travels with the test** — the media map is carried on every write and sent when a run starts, so a test moved between machines or shared with a teammate still has its attachments.

### Variables that warn instead of blocking
- **An unresolved name no longer stops a run** — kane-cli emits a single warning per run and continues, rather than refusing to start.
- **One warning per run, on every run path** — the same message appears whether the run is launched from the CLI, the TUI, or a grid run.

### Replay that heals itself
- **Scroll steps survive page changes** — a scroll-into-view step is now described by what it scrolls to, so replay can re-find the target when the layout shifts.
- **Model instructions stick through grounded scrolls** — the instruction is carried along the grounded scroll path, and stale page context is no longer reused mid-run.

## [0.8.14] - 2026-09-15

### Share a context store with your team
- **Set up sharing in one guided flow** — `kane-cli context sync setup` walks you through sharing over GitHub, an S3-compatible bucket, or a plain folder, or joining a team's existing context.
- **Refusals read like sentences, not stack traces** — an unreachable location, a denied account, or an empty location each come back as a named refusal with the remedy, and bucket or Git output is never echoed back.
- **Setup keeps what you typed** — after a refusal your address and credentials survive, a changed bucket re-asks only for keys, and the closing line gives you an address you can paste.
- **Credentials are handled carefully** — key pairs are validated before they are saved, a rejected pair is handed back, files are written `0600`, and a failed clone restores origin's keys.
- **Conflict?** — status, the behind advisory, and the refusal all name the location and point you at `pull --rebase` (or `clone` for the first position).
- **Scriptable end to end** — every sync command takes `--mode agent` with typed events, `--json` output, exit code 2 on usage errors, and no echoed option values.

### Deciding what wins during a rebase
- **A decision panel you can read** — one panel per walk, each side labeled by what actually tells them apart, with field-level diffs for edits.
- **Answer decisions inline or ahead of time** — `sync` and `pull` finish an open rebase, `status` and `doctor` look without changing anything, and `--answer` resolves a card directly.
- **Writes are fenced while a rebase is open** — the store only accepts writes from the walk, so nothing lands behind your back mid-decision.
- **Quieter output** — no notices on context verbs, one line per decision, a summary block at the end, and **Ctrl+C** pauses instead of tearing the walk down.

### Tests can branch and loop
- **Branches survive export** — local mobile export records the whole if/else structure, not just the branch that happened to run, and picks the taken branch from the recorded run.
- **Healing keeps your structure** — a block that produced no runs is kept in the healed draft instead of being dropped.

### Attach to existing appium sessions
- **Attach to an Appium session you already have** — `run --appium-session-id` joins a live session, and an attached session never launches the app, so the opening action stands in for the launch.
- **Clear refusals on conflicting flags** — a conflict names only the flags you actually passed, in plain language.

### New store housekeeping
- **`.context/` is gitignored automatically** — creating a store inside a Git repository adds it, and a store exported by `sync doctor --export` gets the entry in its own folder's `.gitignore` too.
- **First landings report what happened** — a first landing from a URL tells you the `.gitignore` outcome, across every URL provider family.

## [0.8.13] - 2026-09-14

### Testing a build you just compiled
- **Upload a local app build straight from your laptop** — point kane-cli at the build sitting on your machine and it gets uploaded for you, no separate upload step or dashboard trip.
- **The uploaded build is wired into the run automatically** — the resulting app id is forwarded to the test, so the run uses exactly the build you just sent.

### Running mobile tests remotely
- **`--remote` sends emulator and simulator tests to HyperExecute** — the same command that runs locally can now execute on remote Android emulators and iOS simulators.

### A simulator / emulator list you can trust
- **Only simulators / emulators that actually exist are offered** — the simulator / emulator catalog is trimmed to the devices and runtimes shipped on the HyperExecute mac images, so you no longer pick a simulator that fails to boot.

## [0.8.12] - 2026-09-10

### Unresolved variables are caught before the run starts
- **A run refuses to start on an unresolved variable** — `kane-cli run`, `kane-cli testrun`, and `kane-cli testmd run` scan the resolved test for `{{name}}` references before anything is dispatched. A name with no value stops the run there, instead of failing partway through a session.
- **The receipt says what to do** — unresolved names are grouped by the action they need, each pool file is named once, and the entry file is the one you gave on the command line. There is no flag to bypass it: fill the value or remove the reference.
- **What is never gated** — values a test produces while it runs (`store … as 'x'`), replay-only steps, and runs dispatched to the HyperExecute grid go through as before.
- **Numbers in a pool file count as values** — a numeric value no longer reads as missing; it loads as its string.

### Test design knows your variables
- **Design sessions declare the variables a test needs** — the design context shows each variable and whether it already has a value, an existing name is reused before a new one is created, and the finalized test carries a normalized variables list.
- **Stubs are written beside the minted test** — every declared variable gets a slot in the pool file so there is something to fill in, and merging never overwrites a value you already set.
- **Variables are validated before commit** — a design that references a `{{name}}` it did not declare, or declares one it never uses, is called out before the test is committed.

### Values captured mid-test carry forward
- **A value stored in one section is available in the next** — a capture like "read the count and store it as 'product_count'" reaches the following section whether you refer to it as `{{product_count}}`, by its quoted name, or in plain English. Previously it was dropped unless the next section used the `{{name}}` syntax.
- **Replay compares against the live value** — the recorded expectation keeps the `{{product_count}}` token instead of baking in the number seen at authoring time, so the tape does not replay against a stale constant.

### Screenshots from device runs show up again
- **Device-target runs upload their screenshots** — the upload queue now runs for tests targeting real devices, so every step has its capture instead of "No screenshot available". Only `--local` runs skip the queue, as for web.

## [0.8.11] - 2026-09-09

### `--author` re-authors in place
- **`--author` keeps the test's identity** — every step is re-authored on the existing test and the run commits a new version on the same test case, instead of minting a brand-new test on each `--author` run. To fork a test on purpose, delete its `output-<stem>/` directory and run again.
- **`testrun run --author` reaches every member** — the flag is forwarded to members locally and on `--remote`, where the grid now installs the same kane-cli version you dispatched from. `--no-adaptive-heal` is forwarded on `--remote` too; it was silently dropped before.
- **A mid-run lock conflict no longer abandons a heal** — under the readonly policy the heal keeps shrinking and re-authoring locally, the result is not committed, and stderr points at `--push`. The readonly state sticks for the rest of the run instead of re-entering the lock API on every shrink.
- **Locks are released on every early exit** — a bad `--name`, a tenant mismatch, a Chrome or device launch failure, or a missing runner used to leave the test's lock held for up to 15 minutes, degrading every later run on that test to readonly. An imported unit whose commit fails after the root committed releases its lock as well.
- **Evolve commits report correctly** — the `test_md_summary` event and the TTY box now agree on whether a commit landed (the event said `not_committed` for a commit that had landed), the box says "commit did not land" when a scheduled commit fails, and the evidence pack keeps the known test case id so cloud ingest of a `--author` run no longer fails.
- **`result.yaml` describes the heal** — the `adaptive_heal` block gains `shrink_count`, `complete_reauthor`, `author_boundary`, `total_steps`, `reauthored_steps` and `credits_consumed`, is emitted for a forced `--author` run too, and `external_id` carries the HyperExecute test-instance, job and task ids.

### Cloud modules as import units
- **`*_module.md` is a third import kind** — it runs like a helper (import-only, never committed, no lock) but carries the cloud module's identity from its `meta.json`, and the bundle ships that identity beside the module's tape so a grid rebuild keeps it. Step events and the summary's imports rollup report `unit_kind: "module"`.
- **Each `@import` of a module becomes a module block in the uploaded execution** — importing a module twice yields two occurrences, a module inside a module nests, and an occurrence is flagged dirty only when its tape existed before the run and a step inside it was authored this run. A test with no modules uploads exactly what it did before.
- **A `*_module.md` without a cloud identity never folds** — it still runs as a module, warns once on stderr, and is no longer uploaded under an empty shared module id.
- **Module-importing pure replays keep their skipped tail** — a module block is treated as a linear container, so a pure replay of a test that imports a module no longer withholds the skipped tail.

### Replay-only steps survive adaptive heal
- **Heading markers pin a step to its tape** — `## Step 3 @db` (also `@api`, `@js`, `@smartui`, `@network_query`, `@network_assertion`) marks a cloud-generated step the agent cannot author. It always replays from its recording, even inside a re-authored tail, and adaptive heal never promotes it to author. The marker composes with `@verifies` in either order and can be added to an already-recorded step without invalidating its tape.
- **A marked step that cannot replay refuses the run up front** — the run exits 2 naming every such step before anything spawns; a marked step that breaks during replay ends the run with a `🩹 step N … broke on replay` notice instead of spending heal budget or stopping silently.
- **A heal commit keeps the original instruction** — the regenerated execution re-emits the cloud's DB query, API request, script, SmartUI and network instructions verbatim, refreshing only status, timestamps and this run's result, so those steps no longer render as junk in the evidence viewer.

### Variables resolve through paths
- **`{{var.path}}` and `{{rows[0].id}}` reach the analyzer with their value** — a variable consumed only through a dotted or bracketed path (in `{{x}}` or `${x}` form) was dropped before the agent saw it and reported as unknown; `assert {{api_var.status}} equals 200` after a replayed API step now passes. A longer name that merely shares the prefix is not treated as a reference.
- **JS snippets see API and DB results as objects** — `return api_var.status` after a replayed `@api` step returned null because the runner re-seeded the value as a JSON string; it now keeps the typed object, and parses a string-only value on grid retries and `--remote`.
- **One row per variable in Test Manager's Variables panel** — a re-assignment (`set X = a`, then `X = b`) updates the persisted row in place instead of adding a row per store; the instructions, the tape and the code export still carry every store.

### Cloud sync for inline and TUI runs
- **`kane-cli run … --name x` and TUI sessions push their testmd bundle** — a persisted test now syncs its `{commit_id}-testmd.zip` after upload (exit and `/new` included), the same as `testmd run` already did; a skipped sync logs its reason in the session log.
- **The bundle is pushed before every commit** — a committed version whose bundle never uploaded could not be rebuilt on the grid; a failed root push now stops the commit and releases the lock, and a failed unit push skips only that unit's commit.

### Reliability on Windows, macOS and the grid
- **The runner is UTF-8 on every platform** — stdin, stdout and stderr are forced to UTF-8 and the frozen binary is built in UTF-8 mode, so a macOS grid host without a UTF-8 locale no longer fails every step with `'utf-8' codec can't encode characters … surrogates not allowed` once a prior flow's summary carries a non-ASCII character.
- **A passing heal no longer keeps the failed attempt in `execution.json`** — Windows refused to archive a failed attempt's `logs/` while the runner still held the tape open, and the error was swallowed. The runner now releases its tape and run-log handles when an author run ends, and a refused rename is logged and falls back to copy-and-truncate, so the archived attempt and the canonical pack are both complete.
- **Healed selectors on repeated rows are unique** — a heal on a list whose rows share one `data-testid` now yields a locator that resolves to a single element instead of failing Playwright's strict mode on the very element the heal found (testmuai-playwright-bindings 0.1.37).

## [0.8.10] - 2026-09-04

### Mobile code export is here (Python only)
- **Code export now works on mobile runs** — test runs against mobile targets generate exportable Python automation code, the same way web runs do.
- **JavaScript export is blocked on mobile** — passing `--language javascript` on a mobile export now fails immediately with a clear message instead of silently producing broken output.
- **The Python-only constraint is visible** — the export UI surfaces the mobile limitation so you know what to expect before you run.

### More accurate mobile exports
- **Drag gestures now export correctly** — a mobile drag's end point and timing values were missing from the export blob; they're now persisted and show up in generated code.
- **Typed text no longer has trailing garbage** — the mobile text schema was appending junk characters at the end of typed strings; generated scripts now reproduce exactly what was typed.

### Scroll and until-loop fixes
- **Until-loop scroll behavior is consistent** — the scroll unit is now honored by default inside until-loops, so recorded scroll-until steps replay the way they were captured.
- **Scroll unit is only set when it makes sense** — the unit key is now stamped only on distance-based scroll events, avoiding ambiguity on other scroll kinds.

### Mobile replay reliability
- **If/else branches replay correctly on mobile** — same-tape literal analyzers inside mobile if/else blocks now resolve properly during replay instead of failing or skipping.

## [0.8.9] - 2026-09-02

### Changed

- Maintenance release — packaging/pipeline fixes only, no user-facing changes.

## [0.8.8] - 2026-09-01

### Full control in agent mode
- **`--mode agent` now pauses on every question** — kane-cli no longer auto-accepts recommended actions; every decision waits for your explicit input, so nothing runs without your approval.

### Typing variables works correctly
- **Variable placeholders no longer produce trailing garbage** — typing into a `{{var}}` field no longer appends stray characters after the substituted value.

### Conditional branches that actually run
- **`if_else` steps with no sub-checks are now anchored correctly** — branches authored without nested checks previously could be skipped or mis-executed; they now behave as expected.

### Fatal exits deliver complete logs
- **Logs are fully flushed before kane-cli exits on a fatal error** — the remote log buffer is now drained and spooled so nothing is lost when the process terminates unexpectedly.

### Cleaner installs
- **`package.json` engines field removed** — a stale version constraint was causing npm to silently install an older release of kane-cli instead of the latest; that trap is gone.

## [0.8.7] - 2026-08-27

### Mobile testing is now fully wired in
- **Address devices by name and OS version** — test runs now resolve devices by their human-readable name and OS version (e.g. `iPhone 15 · iOS 17`), and that address is recorded into the `.testmd` for future replay.
- **Mobile members work in local test runs** — mobile participants are no longer limited to remote runs; they can join and execute in local test runs.
- **Evidence publishes on every mobile replay** — mobile replay now emits evidence on each step, matching the behavior already in place for web runs.
- **Device session logging is selective** — irrelevant noise (UiAutomator tag family, iOS identity chatter, sub-error framework bookkeeping) is filtered from device logs, leaving only the signal that matters.

### Viewport extraction is recordable and exportable
- **Record and export viewport extractions** — viewport extraction steps are now captured in the `.testmd` and included in exports, so they round-trip through record and replay without manual reconstruction.
- **Drifted viewport extractions self-heal** — a viewport extraction that drifts during replay now heals through its own sub-node rather than failing the run.

### Assurance is more reliable
- **Malformed verdicts can no longer sneak through** — a malformed per-action-check verdict in a parked replay is rejected outright and never laundered into un-resolved state.
- **One dead fact no longer quarantines its siblings** — fact replay now partitions per fact, so a single failed fact no longer blocks valid facts in the same batch from committing.
- **Thrown lock failures no longer lose the batch** — `facts commit` now correctly parks on `THROW`, preventing silent batch loss on thrown lock failures.
- **Same-turn retractions are respected at review** — the final-review fold no longer allows rebless to resurrect an edge that was retracted in the same turn.

### Analyzer and variable handling are more predictable
- **Store key casing is preserved** — the analyzer no longer lowercases variable names; a store key you name explicitly keeps the casing you gave it.
- **`{{var}}` substitution uses the authored key** — action parameters now look up the key exactly as authored, rather than re-deriving it from step text in a way that could produce a mismatch.
- **Textual analyzer records as code and baseline capture for mobile** — `textual_analyzer` steps now record and replay as `code` + `capture_baseline`, giving them a stable, exportable representation.

### Assurance window robustness
- **Assurance-window keys are YAML-trimmed before comparison** — keys like `base:`, `id:`, and `assurance:` with surrounding whitespace now parse as their canonical forms, preventing duplicate pin insertion.
- **CRLF and stray CR in assurance windows are tolerated** — a regression that caused the shared scanner to misparse Windows-style line endings is fixed.
- **Edge revival is gated on live endpoints** — an edge can only be revived if both its source and destination are live and a free slot exists; rebless and fsck both enforce this.

### Smaller fixes and polish
- **Arrow keys step through filtered rows** — in filtered list views, up/down arrows now move through the filtered result set, not the full unfiltered list.
- **iOS log stream no longer flaps** — identity chatter from iOS no longer causes the log stream to start and stop repeatedly; recovery evidence from iOS is also preserved correctly.
- **Appium command lane released before logger round-trip** — a sequencing issue that could hold the Appium command lane open during the logger round-trip is resolved.

---

## [0.8.6] - 2026-08-24

### Linear as a native source
- **Paste a Linear URL and kane-cli does the rest** — Linear issues and documents are now recognized sources. kane-cli fetches the issue body, comments, attachments, and images directly via the Linear API rather than screen-scraping.
- **Workspace login pages are rejected clearly** — if a Linear URL points to a gated workspace page that requires a login, kane-cli refuses loudly with a plain error message instead of silently scraping an empty shell.
- **Attachments and images are extracted from issue bodies** — inline images and linked media in Linear issues are pulled out and made available to the run, not silently dropped.

### Variable targets that actually survive replay
- **`${variable}` targets are now recognized** — action targets written as `${variable}` are treated the same as `{{variable}}` — both forms work end to end.
- **Variable-named targets are re-probed at replay** — if an action targets a variable element, kane-cli re-resolves and re-probes the element at replay time via autoheal instead of failing on a stale reference.
- **The model is prompted to flag variable-target actions** — the queue prompt is stronger, so variable-targeted steps are correctly identified and handled through vision-fallback paths when needed.

### Double- and triple-click support
- **`click_count` is supported end to end** — actions can now specify double-click or triple-click, and the count is carried correctly through recording, migration, and replay.

### Mobile sessions with smarter defaults
- **Android and iOS permissions are accepted by default** — Android runtime permission dialogs and iOS alerts are granted automatically in new sessions, so automation does not stall waiting for a permission pop-up.
- **New Mobile config knobs in `/config`** — session permission and alert behavior can be configured explicitly under the Mobile section, and those settings are forwarded correctly when building device configs from the TUI.

### Navigation and interaction polish
- **Expanding a submenu lands the cursor on the first item** — opening a submenu now positions the cursor on the first child entry instead of leaving it on the parent.
- **Android emulator resolution is more reliable** — the emulator binary is now resolved from the SDK, verified with `-version`, rather than relying on `PATH` alone.

## [0.8.5] - 2026-08-20

### Healing runs by default
- **Adaptive healing is now on for every run** — kane-cli automatically recovers when a test step fails due to layout changes, without any extra flags. The `--retry` flag is retired; healing is the new baseline.
- **Broken replays now recover cleanly** — when a replay hits an unrecoverable state, the browser is recycled and re-attempts start from a clean app, rather than compounding errors from a dirty session.

### Smarter mobile scrolling
- **Scroll until you find it** — kane-cli can now collapse a scroll-and-search sequence into a single `scroll_until` operation, making scroll-heavy test steps shorter and more reliable.
- **Percent-based scroll vocabulary** — scroll steps can now be expressed as a percentage of the screen, and exploration scrolls are batched together automatically for efficiency.
- **Drag and hold** — `drag_element` can now hold the finger at the destination, enabling drag-to-slot and long-press-drag interactions.

### More reliable mobile automation
- **App-start detection is more forgiving on Android** — kane-cli now accepts any activity as a valid app-started signal, so tests no longer stall waiting for a specific entry point.
- **iOS and Android no longer interfere with each other** — tab reads on iOS are no longer gated by the Android Chrome rule, and iOS simulators no longer advertise volume controls that don't exist.
- **Device reads are faster** — per-step device time drops by overlapping and reusing reads where possible.

### Sharper planning and checkpoints
- **Unified planning is now the default** — It handles both steps and checkpoints in one call, reducing round-trips and resolving confirm-step instability caused by missing reasoning.
- **Pre-action checkpoints are now always scheduled** — kane-cli captures a checkpoint before each action by default, giving you a reliable record of what the screen looked like before anything was touched.

### Cleaner setup and help
- **`run --target` now works on every host** — setting a target at run time is no longer silently ignored depending on how kane-cli was launched; it behaves the same as `config set-target`.
- **Help text reflects the correct product positioning** — `--help` output and the TUI boot header now show the Kane-CLI validation-layer tagline consistently.

## [0.8.4] - 2026-08-18

### Remote execution on the grid
- **Run tests on LambdaTest HyperExecute with `--remote`** — kane-cli dispatches your test run through the backend, spawns a HyperExecute job, and streams progress back to your terminal with the job ID and a sessions path.
- **Automatic HyperExecute setup** — `kane-cli plugin install` sets up remote execution and places it where kane-cli expects it. `kane-cli doctor` tells you whether the setup, auth, and gitignore gate are all ready before you dispatch.
- **Grid login now uses the right environment** — remote runs pass `--env` correctly, preventing stage credentials from being rejected against production endpoints. Chrome discovery is also handled automatically on the grid.

### Plugin system
- **New `kane-cli plugin` command** — install, list, and remove plugins with `kane-cli plugin install`, `kane-cli plugin list`, and `kane-cli plugin remove`. An allowlist controls which plugins kane-cli will load.
- **Plugins install into a versioned local layout** — installed plugins materialize bundled assets into a `cwd`-local directory, so plugin versions are tied to your project rather than a global state.
- **`kane-cli doctor` covers plugin readiness** — the readiness report flags a missing HyperExecute binary as an error (the plugin owns it), so you know exactly what to fix before running.

### Smarter local run consolidation
- **Authored and replayed evidence merge into one published execution** — after a run that includes both authored and replay members, kane-cli reconciles them into a single pack with kane merge rules applied, coverage recomputed, and facts synced into the local graph.
- **Author members no longer cause a preflight failure** — members are now classified as `replay` or `author`; author-class members run standalone with their own pack and are folded into the consolidated result at reconcile.
- **`--from-context` selects members by assurance test IDs** — and automatically follows edit supersessions, so only tombstoned tests are excluded.
- **Gate auto-defaults now match local behavior** — `project_folder_auto_defaulted` surfaces in local runs the same way it does on the grid.

### A clearer terminal view
- **Evidence table now works in TTY and non-TTY modes** — TTY sessions get an interactive multi-pack evidence table with progress and a result box; non-TTY sessions get `serve` commands for each evidence row.
- **Remote runs render again in the TTY view** — a missing event-surface hook (`willMountTTYView`) was preventing the themed progress and result box from appearing during `--remote` runs.
- **Evidence display errors never flip the verdict** — a throw in the evidence presentation layer is now isolated, so a display bug cannot change the exit code of a passing run.
- **Exit codes derive from reconcile verdicts** — the terminal status and exit code are now grounded in what reconcile actually decided, not an earlier assumption.

### `testmd` improvements
- **`testmd run` accepts `--target`, `--device`, and `--app`** — device meta fields are carried through the evidence environment, so runs targeting specific devices report the right context.

## [0.8.3] - 2026-08-14

### Feed any web URL directly into context
- **Any web URL is now a valid content source** — paste a remote URL as input and kane-cli fetches and ingests it automatically, no manual download step required.

### More reliable evidence and log files
- **Log and evidence files now write correctly on all systems** — UTF-8 encoding is pinned on every file write, so non-ASCII characters in logs and evidence no longer corrupt or fail silently.

### Smarter click and scroll targets
- **Clicks and scrolls hit the right element more often** — target resolution now looks at parent element context when identifying text nodes, removing a fallback that could silently miss on the first attempt.

### All package manager bundles its own runtime
- **Kane-CLI no longer requires a separate Node install** — the Node 24 runtime and assurance-agent are bundled directly into Kane-CLI; Node 20 is now the minimum supported version.

## [0.8.2] - 2026-08-13

### Mobile workflows simplified
- **App upload, list, and download go direct** — these commands now call the API directly instead of going through the extra service hop.
- **`doctor --target` is now mandatory and singular** — the flag requires exactly one target; dependency status matches on bundle identity for accurate results.
- **Mobile test creation uses the correct route** — `mobile test create` now shows the correct Mobile category on test manager.

### Session and replay reliability
- **Device persistence and prepared-device reuse** — sessions now lock to their target, persist device selection across reconnects, and reuse prepared devices when available.
- **Scroll recording is replay-safe** — scroll-into-view actions are recorded as `SCROLL_UNTIL_ELEMENT` and written to the replay/export record so they survive round-trips.
- **JSON path in sub-check results is preserved** — `json_path` is now stored, so replay and export honor the original check structure.
- **Evidence steps show human-readable captions** — step labels in evidence output use descriptive text instead of raw locators or bare "Step N" strings.
- **Pause, crash, and held summaries include credits used** — these session-end states previously omitted credit counts; they are now reported correctly.

### Sharper assurance views
- **Coverage table is high-level again** — the main table lists only use cases and progress; detailed census data and commands have moved into the dossier, so the default output is scannable at a glance.
- **`--rollup` replaces `--aspect`** — the flag was renamed to match existing JSON vocabulary (`proven.aspect`) is unchanged.
- **Gaps view is now the coverage ribbon** — use-case bands show full-word progress bars on a shared grid; detail lives in the dossier.
- **New ContextBar** — a compact, status-first three-line bar sits behind a full-width divider and shows aggregated per-turn state; the transcript keeps one line per turn instead of accumulating duplicates.

### Review results you can trust
- **All-clear never claims proven without execution facts** — the review round no longer declares a use case proven on percentage alone; it requires an actual execution count.
- **Single-UC JSON closes over its own use case** — other entries are emptied so agent next-step suggestions can't leak commands from unrelated project use cases.
- **Dossier acceptance criteria sort numerically** — AC-2 now appears before AC-10 instead of sorting lexicographically.
- **ID columns cap at 16 characters** — long slugs no longer push column widths negative or break the layout.
- **Action commands in the dossier wrap at the label column** — long commands hang-wrap cleanly and never break mid-word at the terminal edge.
- **Review fold IDs never clip** — the id column is now dynamic; class columns fit every word; degraded classes keep their commands; `--stage` no longer reorders bands.

## [0.8.1] - 2026-08-12

### Mobile is now a first-class platform
- **Test against emulators and simulators** — device setup, persistent runner sessions, and evidence capture (screenshots, logs) all work end-to-end for mobile targets, mirroring what web automation already offers.
- **The AI understands mobile screens** — perception, accessibility tree inspection, vision coordinates, and code generation are all platform-aware; the model reasons about mobile UI the same way it reasons about web pages.
- **Replay works on mobile too** — recorded `.testmd` flows can be replayed against an emulator or simulator; the frontmatter now carries target vocabulary so the file knows what platform it belongs to.
- **Gestures re-read the screen mid-turn** — after a gesture tool acts during a run, the agent immediately re-reads the screen before continuing, so it works from a fresh view rather than a stale one.

### Discover devices and apps before you run
- **`devices list` and `apps list` commands** — see available devices and uploaded apps from the terminal before starting a session, so you can confirm your target exists without leaving the CLI.

### Faster, more reliable dependency downloads
- **Dependencies download in parallel with live progress** — instead of sequential fetches, all deps are grabbed at once; a progress indicator shows what's happening, and failures retry automatically.
- **Download errors surface immediately** — previously, non-404 errors from the download endpoint could be swallowed silently; they now appear in the terminal so you know exactly what went wrong.

## [0.7.2] - 2026-08-11

### Jira and Confluence ingestion
- **Ingest a Confluence page directly by URL** — `ingest <confluence-url>` pulls page content and images into kane-cli. Images are gated on your account's capabilities, and the canonical envelope is byte-deterministic so re-ingesting the same page never creates phantom versions. Space renames do not silently trigger a new version.
- **Jira ingests now carry comments** — comments are fetched with full cursor pagination and appended to the canonical envelope. If Jira setup has not been completed, ingest prints the Integrations URL so the fix is one click away.
- **Better error surfaces on the shared transport** — when the transport hits a 429, it retries with a bounded backoff. Wire errors map to clean codes and include the Integrations setup URL when relevant. Malformed attachments (raw bytes or base64 JSON) are handled tolerantly rather than failing the whole request.

### Reconcile gets remote sources and in-chat review
- **`reconcile --from` now accepts remote URLs** — remote sources are resolved through the provider table and use intrinsic identity, so conflicts are caught before anything lands rather than after.
- **Reviews happen inside the chat shell** — instead of a separate flow, reconcile review sessions appear as cards directly in the terminal: inline diff vs. summary, a diff panel with window markers, and offer/steer actions. Verdicts are written to a durable ledger alongside the proposal so the session survives interruptions.
- **Ctrl+C defers past an in-flight verdict** — pressing Ctrl+C during a reconcile review now waits for the current verdict to complete before exiting, avoiding corrupted state.
- **`--apply <path>` can no longer be hijacked** — a path passed explicitly always resolves to that path; it is never overridden by a mounted session.

### Diagnostics and observability
- **Automatic ingest triage with `fsck`** — a new triage telemetry layer (`ASR_FSCK_REPORT`) tracks identity and error-floor data, making it easier to diagnose silent failures in ingest and reconcile pipelines.
- **Windows logging is now UTF-8-safe** — log output on Windows no longer garbles non-ASCII characters (fixes kane-cli#149).

### Reliability fixes
- **Off-viewport assertions now anchor correctly** — full-page snapshots are taken so value and state assertions on elements scrolled out of view still pass.
- **Retry attempts are nested, not flattened** — `--retry` now tracks each attempt as its own entry rather than merging all retries into a single flat list, making run history readable.
- **Literal value templates recorded correctly** — the tape records the actual value template, not the checkpoint sentence that described it, so replays produce the right inputs.

## [0.7.1] - 2026-08-08

### Multi-source extraction and queued drain
- **Extract from multiple sources in one run** — each tracked with its own `source_id` and completeness record. Op-union (`keep`/`set`/`remove`) lets the same criterion be built from contributions across sources.
- **Queued drain: `extract --queued`** — pre-drawn work items are claimed from a durable queue and processed in budget-aware batches (`--budget n`; default 10 per composite root). Mirrored items complete without spending budget; a budget stop names the remaining queue and prints the exact command to continue.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                
- **Agent failures inside a queued batch no longer abort the whole batch** — a failed claim is recorded as `AGENT_ERROR` and the batch continues. Early exits (including pause) release claims cleanly.
- **`--queued` is incompatible with `--source`, `--resume`, and `--plan`** — kane-cli exits 2 immediately if these are combined, rather than producing a silent bad run.

### Trust gate and review surface
- **Unreviewed design targets now block extraction** — attempting to extract onto an unreviewed-derived design causes an explicit disclosure prompt (interactive: yes/no confirm; agent: exit 2 with a runnable review command in `next`; CI: exit 2). Pass `--allow-unreviewed` to bypass.
- **Duplicate hits go to a review queue instead of silently promoting** — an explicit match onto an unreviewed-derived target mints a new derived entry and records a durable `PAIR` card for review, rather than laundering a promotion.
- **One review walk covers REVIEW, PAIR, MODIFY\_HELD, and QFAIL cards** — all verdict types surface through the same interactive walk grammar. A feeder fault never blocks the reconcile walk.
- **Held archives require explicit consent** — `--verdicts` default holds rejected entries as non-destructive `pending_archive` facts (exit 0, loud summary). Destruction requires `--allow-archive --because <reason>`; CI refuses archives under any flag (exit 2, atomic). Structured flags `--approve`/`--skip`/`--defer` are the agent-mode surface.

### Durable sessions: pause, crash, and resume
- **Paused runs are fully resumable** — the session is written to disk from turn 0, before the agent spawns. A pause persists the checkpoint and releases locks cleanly; the printed resume command is always runnable.
- **Crashed runs exit 3 and name the resume command** — a crash no longer exits silently or leaves the session in an ambiguous state. Persist failures exit 1 and name the `sid` and sequence number.
- **Resume now reconciles store truth against checkpoint truth** — on `--resume`, committed work is read from the durable record (not recomputed), externally-verdicted rows are pruned and never re-presented, and foreign watermark conflicts are surfaced loudly with a typed error.
- **Wrong-verb resume is refused honestly** — `extract` no longer silently picks up a design session, and vice versa. Unknown-verb sessions (written by a newer kane-cli) get an honest no-command line rather than a fabricated hint.
- **`sessions list` and `sessions show` are verb-honest** — sessions written by a newer kane-cli version are shown with an honest unknown label rather than a guaranteed-refusal extract resume hint.

### Design phases and cite verification
- **Design now tracks phases durably** — each finalized design record carries `{phase, generation, completeness}`. `--phase <name>` on design tests lets a run enter at any phase; missing predecessors prompt interactively or exit 2 with a parseable `next` in agent mode.
- **Already-designed and stale-design gates convert to actionable asks** — interactive mode offers view/redesign/pick-another with impact pairs shown; agent mode exits 2 with structured `next` including `--force` and `evolve` rows; CI stays fail-closed. `--because` is required for redesign.
- **Cite verification runs before every design commit** — `validateCite` checks the pinned source version's citable text before appending a `DERIVES` edge. Failure routes through the existing repair channel as `CITE_UNVERIFIED`; sessions on older templates are byte-identical.

### New `coverage` / `gaps` surface
- **`--mode agent|ci` on coverage tests** — both modes ride the same NDJSON envelope as a decorator over one implementation. `--json` output is captured as a single `coverage/gaps` event; refusals emit an error event and exit 2. `next` contains the gap engine's ready commands, grammar-filtered, deduped, and capped.

### Headless and `--source` / `--resume` parity
- **`--resume --with-source` now works in headless mode** — headless runs have full parity with interactive runs for source-attached resume.
- **The `@` affordance in free-text options** — an option carries its associated text through the agent, so prefill and coverage work correctly end to end.
- **`--trust auto|hold` registered** — `auto` is today's derived auto-commit behavior (pinned); `hold` forces all new BUs into the review queue. Under CI, `--trust hold` exits 2 with nothing executed.

### Fixes
- **Dedup probe now uses the run's live auth** — a stale bearer token was causing commit-moment 401s off-CI, holding every new BU across sessions. The probe now resolves credentials the same way the driver does.
- **`prefill` holds by question identity and never auto-submits** — a question that was already answered is not re-asked; a prefilled answer is not submitted without user confirmation.
- **No-proposal terminal under `--queued` no longer re-queues forever** — a clean done with no proposal now records `NO_PROPOSAL` and continues the batch rather than re-queuing the item with attempts unchanged.
- **Answered-question filter covers both the annex and session ledgers on resume** — a crash at an ask no longer re-asks the same question after resume.
- **`MODIFY_HELD` approve no longer fabricates provenance** — cites are verified against the pinned source before any held-update verdict is applied.
- **Verb/template mismatch is now detected at bind time** — a design conversation that echoes a valid `extract@5` binding no longer renders the extract prompt and tools under clean digests. Kane-cli exits 2 with `CONTRACT_DIGEST` mismatch.
- **`--resume` never re-fires the design-entry trust gate** — a session that passed the gate at entry is not re-prompted mid-journey.
- **`sessions list` review walk no longer crashes on review cards** — `WalkCard.impact` is now a legal union; all three readers guard by shape and render the review preview correctly.

---

## [0.7.0] - 2026-08-05

### A rebuilt Autopilot — faster, and on by default
The engine that drives the browser toward your objective has been rebuilt from the ground up, and it's now the default for every run.
- **Runs are faster and more efficient, at the same success rate** — Autopilot now works over a single ongoing conversation and pulls only the page details it needs at each step, instead of re-uploading the full page and a fresh screenshot every time. Runs finish quicker and typically consume fewer credits.
- **Whole forms fill in one planning pass** — when several fields sit on the same page, Autopilot plans the entire fill from a single look and executes the steps without stopping to reason between each field. A long checkout or signup that used to spend a full reasoning cycle per field now completes in a handful.
- **Clicks land more accurately** — click actions are now aimed at the element's real on-screen position, reducing misclicks on overlapping or offset targets.
- **Native date, time, color, and range inputs just work** — Autopilot understands how browser-native input controls behave, so it sets them directly instead of thrashing segment-by-segment and burning steps.
- **Exported tests self-heal when the UI drifts** — tests authored in this mode carry stronger auto-healing: when a saved selector no longer matches on replay, Autopilot re-locates the element the same way it originally found it, so replays survive layout and markup changes more often.

### Assertions and value checks that read the real page
The step that verifies an expectation or extracts a value — "cart total is under $50", "save the order id" — no longer commits to a strategy before the page loads.
- **Checks are decided on the live page, not planned blind** — kane-cli inspects the actual page at verification time to work out how to confirm your expectation, so fewer checks fail for the wrong reason.
- **Every check self-verifies before it's recorded** — the analyzer runs its own extraction, sees the real value and a pass/fail preview, and revises — a different element, a JavaScript probe, or a visual fallback — if the result looks off. A check only commits when the value is actually plausible, which cuts down on confident-but-wrong verdicts.
- **You describe the expectation in plain language; kane-cli works out the rest** — thresholds, "under/over," presence vs. state, and unit conversions are derived from your wording against the real value, instead of brittle exact-match comparisons or mis-picked units.
- **Multiple checks on one page run in a single pass** — assertions that can be answered from the same page state are batched together, making multi-assertion steps faster and more consistent.
- **Value checks heal on replay** — when a recorded extraction drifts, it's re-anchored from the last known-good version against the fresh page instead of regenerated from scratch, so checks keep working after UI changes.
- **`if`/`else` branches follow the check result correctly** — a conditional step now takes the branch the check actually resolves to, fixing a case where the wrong path could be taken.

### One warm browser for your whole run
The execution engine now runs on a single persistent runner process and one long-lived browser per session, instead of relaunching and reconnecting for every objective.
- **Multi-run and multi-step sessions start faster** — the runner and browser are launched and connected once per session, not once per run, so cold-start and reconnect overhead between runs is gone.
- **Multi-tab and popup flows stay intact between steps** — because the browser is never disconnected mid-run, tab order, newly opened tabs, and popups created in one step are still there in the next. Flows that open a tab, switch, and come back now behave reliably instead of acting on the wrong tab.
- **Session state carries across steps** — cookies, localStorage, clipboard, and captured variables set earlier in a run persist into later steps, matching how the test behaved when it was authored, so replays are more faithful.
- **Each run still gets its own scoped context** — inputs, config variables, and secrets are applied per run, so runs sharing the process never bleed into each other.
- **Evidence is unchanged** — each run still writes its own screenshots, console, and network logs into the same sealed evidence pack you already rely on.

### Fixes that ride along
- **Per-run config variables merge correctly** — each run's own captured variables take precedence as expected; a stale field that could drop merges has been removed.
- **Secrets reach the runner every run** — secret-typed values are exported into the runner's environment per run, so secret fields fill in correctly instead of coming through empty.
- **`ask_user` prompts are isolated per run** — the prompt response queue is drained per run and reads are bounded, so a prompt from one run can no longer block or corrupt a later one.
- **Cleaner shutdown** — the runner exits gracefully before the browser is closed, preventing crashes or orphaned processes at the end of a session.

## [0.6.11] - 2026-08-04

### Ingest from Jira
- **Paste a Jira URL to pull in an issue** — `kane-cli ingest <jira-url>` fetches the issue and its attachments (including images) directly from Jira as a remote source, no local file download required.
- **Project access is enforced before fetching** — only issues in projects your account is permitted to use are accepted; unauthorized requests are rejected up front with a clear message.

### More Reliable Tab Switching
- **Click-then-switch-tab sequences no longer race** — when a click opens a new tab, replay now waits for the tab-open popup to resolve before executing the `switch_tab` step, preventing the tab from being missed in multi-tab flows.

### Code Export and Codegen Fixes
- **Frame context uploads correctly under the v4 code-export contract** — frame info is now sent as a bare list, matching what the export service expects.
- **`frame_info` is correctly scoped to `wait_until` click and scroll steps** — codegen no longer applies frame context where it doesn't belong.

---

## [0.6.10] - 2026-07-31

### Automated plan execution
- **Sub-flows now run back-to-back automatically** — every recorded sub-flow executes in a single spawn, so a multi-step plan runs end-to-end without manual re-triggering.
- **Negative-verdict verification** — failing checkpoints are now verified against stored memory before surfacing, reducing false failures.

### .docx files are now supported
- **Upload and analyze Word documents end-to-end** — .docx files are unpacked, their text projected deterministically, and images inventoried and delivered alongside PDFs and other formats.
- **Image references inside .docx work in prompts** — images extracted from Word documents carry their citation references into the model, so `probe` and visual checks work the same as with other file types.

### Run UI polish
- **Question panel shows one question at a time** — the question panel (WP5) now uses ruled lines, keyboard-navigable chips, and free nav, so the prompt is never buried in noise.
- **Panels have cleaner visual structure** — bordered boxes are removed everywhere; column-0 rules and a single content edge replace the previous multi-border layout (WP5b).
- **Blank-line rhythm is consistent** — stanza openers, panels, and tool-burst labels all follow a defined spacing contract; the context bar now has one blank line of breathing room above it.
- **Table content is always readable** — table headers are bold in the foreground; row content is foreground color and never dimmed.

### Observability and telemetry
- **Run events are traced end-to-end** — session IDs, turn captures, tool calls, and timings are correlated across the run
- **Crashes leave a dead-letter record** — unhandled exits spool a dead-letter entry so failures don't disappear silently.
- **Telemetry is zero-cost when disabled** — context binding for store-creating verbs is deferred until needed, and no disk writes happen when telemetry is turned off.

---

## [0.6.9] - 2026-07-29

### More ways to feed context into test generation
- **Markdown files work as attachments in `generate`** — pass `.md` files (docs, specs, notes) directly when generating tests, instead of converting them to another format first.

## [0.6.8] - 2026-07-28

### A new options-first design surface for assurance
- **Composer and slash palette are gone** — the new options-first surface replaces them with a shared panel family; answers, recommendations, and multi-select actions are all reachable from one place without typing slash commands.
- **Question panel shows your picks and lets you act on them in bulk** — visible selections, real multi-select, and a `» Go with recommendations` batch action (reachable via **Tab**) make answering faster on long option lists.
- **Design check-in is phase-aware** — the headline updates per phase, labels switch between "Design view" and "✎ Edit", and a "Continue to next" prompt appears at the right moment instead of leaving you to guess what comes next.
- **Typed answer API with go-with-recommendations** — answers are now strongly typed end-to-end; accepting the recommended set is a single action rather than manual selection.

### Chained design runs that actually work
- **A chained design can ask questions and be steered mid-run** — the nested run channel carries the conversation forward; the child run no longer parks silently on IDLE.
- **Re-design is now an explicit act** — a chained child narrates its progress and asks as expected; re-entering design mode requires a deliberate step, not an accidental state.
- **Extract-design chaining has a full picker and ask-again loop** — the picker, bridge, and ask-again flow are wired together so you can keep refining without restarting.
- **Bar returns to the session after a chained run** — the status bar correctly resumes on the parent session once the child finishes; the ask-again path can also open the view.

### Gaps becomes a dual-axis tree
- **Gaps now shows designed vs. proven as separate axes** — the nested tree splits coverage into what's been designed and what's been execution-proven, so gaps are visible on both dimensions at once.
- **`--json` and `--from` flags now reach the subcommand** — a parent-level flag-stealing bug is fixed; both flags work correctly when passed to `gaps`.
- **Risk-first ordering throughout** — tables and item lists sort by risk weight, so the most consequential gaps surface first.

### Stable IDs and richer test identification
- **Every node gets a sequential ID, visible everywhere** — sequential per-kind logical IDs are minted at all four creation points, so rows, items, and test files all carry consistent, human-readable identifiers instead of fabricated labels.
- **Failing rows name the sealed test by ID and basename** — when a row fails, the display shows the real test ID and file stem; names are never fabricated.
- **Descriptive test-file stems** — generated test files are named from the test's logical identity, making them easier to find in your file system.
- **Sticky display names with reserved namespace and case tolerance** — display names persist correctly across state transitions and handle mixed-case input without collision.

### Dossier and graph views
- **Full dossier view across the graph seam** — an all-info dossier surfaces every relevant fact for a node, including chain-union evidence and live-successor status.
- **Scoped explorer opens on the state's minted items** — when you open the explorer from a given state, it starts on that state's items rather than the full list.
- **Dossier actually loads under ESM** — a `require` call under an ESM module was silently breaking the dossier; fixed.

### Accuracy and display fixes
- **Unchecked checkboxes no longer render as `[checked]`** — CDP tri-state normalization now correctly distinguishes unchecked from checked.
- **Receipts stay in the chat gutter** — wrapped receipt lines no longer snap to column 0; they hang correctly in the gutter margin.
- **Agent prose-stop mid-design is not treated as completion** — if the agent stops writing mid-design, the reply-first panel appears instead of the run being silently marked done.
- **OR checkpoints wait for every required store key** — previously only the first key in an OR checkpoint was awaited; all keys are now required before the checkpoint clears.
- **Formula pipeline is consistent** — window cuts apply before failure attribution; nameless nodes never render a cell ID; the latest-only cut is honored in strict-mode failure checks.

---

## [0.6.7] - 2026-07-27

### PDFs as test sources
- **PDFs can now drive test runs** — a PDF supplied as `run_config.source` is ingested, converted to a structured projection, and delivered with a complete content inventory so the AI knows exactly what it received.
- **Embedded images inside PDFs are fingerprint-verified** — each image extracted from a PDF is hashed at ingest, its fingerprint is checked through staging and delivery, and its origin page is tracked; the AI can cite specific images by reference (e.g. `img#1`).
- **Payload size is enforced at the gate** — if a PDF's serialized payload exceeds the size contract, it is blocked before reaching the runner rather than failing mid-run.
- **PDF dependency moved out of core** — the PDF converter is now a separate module; projects that don't use PDFs are unaffected.

### Accurate cross-frame browser capture
- **The agent now sees content inside iframes correctly** — each frame is captured independently with its own tree and the content is no longer misattributed across frames.
- **Frame identity uses DOM ownership, not position** — frames are matched by their actual DOM owner relationship rather than by positional index.
- **API steps work inside frames** — `execute_api` actions are now routed correctly through frame-qualified grounding, enabling API-type test steps.

### More reliable chat edits and session handling
- **A chat edit that fails to commit now reaches the agent as a held receipt** — previously a failed commit could be silently dropped; the agent now sees it and can respond.
- **Edit-op payloads are validated against the topology descriptor** — malformed chat edit operations are caught early, before they can corrupt session state.
- **Edit hints now cover all field labels** — guidance is only shown for genuinely unknown fields, and non-dict payloads are repaired rather than rejected outright.
- **Session-end distill now applies its own record** — the distill step that runs at session close correctly writes its own record; the file-system check no longer flags the brief lag between write and check as an error.

### Cleaner migration output
- **Migrated runs emit `UPLOAD_FILE` in the correct format** — the migrator now correctly outputs the `UPLOAD_FILE` step instead of a misnamed variant.

---

## [0.6.6] - 2026-07-24

### Local files travel with your test
- **Upload local media, replay anywhere** — local files are uploaded to the cloud media store so that replays work on any machine without manual file provisioning.
- **Media config flows through the full run** — media configuration is now passed into the runner and threaded through the session manifest, so replay picks up the right assets automatically.

### Bundled Node runtime
- **kane-cli now ships its own Node runtime** — the runtime is bundled per platform (`kane-cli-node-<platform>`) so kane-cli works without requiring a separately installed Node version.
- **Automatic runtime resolution** — kane-cli resolves the bundled runtime first; if the platform package isn't present it falls back to the system Node, with a clear warning.
- **Windows extraction fixed** — Node tarballs and zip files are now correctly extracted on Windows (Git Bash / GNU tar edge cases resolved).

### Replays more reliable
- **Scroll actions recorded and replayed correctly** — scroll-into-view is now a first-class recorded step with generated code, tracer output, and correct replay behavior.
- **Failed DOM locator attempts skipped on replay** — previously recorded failed locator attempts are now skipped rather than re-attempted, avoiding spurious replay failures.

### Evidence trace back
- **Pure-replay result carries the original commit ID** — replays no longer generate a fresh session ID, so results trace back to the authored commit correctly.

---

## [0.6.4] - 2026-07-20

### A reconcile workflow that actually converges
- **`--plan` previews without editing** — running with `--plan` records the change and stages the work; nothing in the suite is touched until you explicitly apply it.
- **Resuming a pending plan works** — the same `reconcile` command picks up where it left off, supersedes plans that have since moved, and never silently does nothing.
- **Pass in your own file** — `reconcile --from <file> --source-id <id>` accepts an explicit source instead of guessing slugs, with fail-fast validation before any work begins.
- **One vocabulary everywhere** — ADD / MODIFY / ARCHIVE mean the same thing across rows, changesets, wire output, and artifacts, so there's no ambiguity about what reconcile intends to do.

### Honest change detection and impact preview
- **Change detection runs against live edit pairs** — the evaluation covers 12 real edit-pair cases so staleness decisions are grounded in observed diffs, not heuristics.
- **Impact walk surfaces the real cost upfront** — before committing anything, the preview shows which tests are affected and what debt would be introduced.
- **Evolve explains itself** — when a test is marked stale, the reason is recorded; `evolve` now returns control to the CLI after finishing so the loop is scriptable.

### Agent and CI modes
- **`reconcile --mode agent` streams NDJSON** — the W3 stream lets CI and tooling consume reconcile output line by line; pause state is stored in the plan artifact across restarts.
- **CI mode fail-closes on high-risk rows** — when running non-interactively, rows flagged as high-risk cause an immediate failure rather than a silent skip.
- **`ingest --as lineage` guards multi-file input** — passing multiple files shows a TTY-friendly suggestion to prevent accidental bulk ingestion.

### Fixes that matter in the field
- **Held citations are re-verified before commit** — `commitHeldRows` checks cited locations against the current head, not the snapshot from when the plan was created.
- **`--apply --from` persists the recomputed plan** — the plan is saved and marked back after recompute so a subsequent run sees the correct state.
- **URL extraction keeps the full URL** — a bug that was truncating URLs during extraction is fixed; slicing now happens only in `code_js`.
- **`--skip-code-validation` is honored on the CLI run path** — the flag was previously ignored when running via the CLI; it now suppresses validation as documented.
- **Step-produced variables cross `testmd` step boundaries** — variables set in one step are available to later steps in the same run.
- **Citation relocation handles benign line shifts** — shifting a source file by a few lines no longer incorrectly flags citations as stale.

## [0.6.3] - 2026-07-17

### A rebuilt interactive session panel
- **Keyboard-first navigation** — arrow keys, **Enter**, and digit shortcuts move through the panel; typing immediately opens a free-text editor row seeded with context so you never start from a blank prompt.
- **Cleaner visual hierarchy** — work output indents by two columns, receipts are machine-only, and human-facing commit lines are kept to a single line. No more visual noise from internal IDs or CIDs leaking into readable output.
- **Colored risk and recommended-row highlighting** — the question panel announces its header, marks risk level in color, and highlights the recommended answer so the right choice is obvious at a glance.
- **Phase-aware labels throughout** — loader labels, exit copy, and decision labels all reflect the current phase in plain language; file paths use `~` shorthand instead of absolute paths.
- **Narrative appears after the commit** — the summary message renders once a decision is finalized, not before, so the flow reads in the right order.

### Auth that doesn't silently fail
- **OAuth now doesn't expire mid session** — after an OAuth login, kane-cli doesn't let the subsequent runs hit token-expiry mid-session.
- **Malformed payloads and slow exchanges are rejected cleanly** — the credential exchange now has a timeout and rejects malformed responses, with a visible warning if the exchange falls back to a secondary path.

### Reliability fixes
- **A bad cite no longer crashes a run** — a list-shaped add-operation cite is now treated as a recoverable error rather than a hard crash.
- **No phantom blank lines in output** — trailing-newline prose no longer produces an extra empty row in the scrollback.
- **Selector recorded for wrapped actions** — the resolved selector for `until`-wrapped actions is now saved correctly, so logs reflect what was actually matched.

### Bug Fixes
- https://github.com/LambdaTest/kane-cli/issues/136

## [0.6.2] - 2026-07-16

### Auth that's honest about what it's doing
- **OAuth tokens are now exchanged for long-lived credentials automatically** — when running tests, OAuth credentials are resolved into non-expiring basic credentials behind the scenes, so sessions don't break mid-run.
- **Fallback during credential exchange now warns you** — if the auth exchange falls back to a secondary path, you'll see a clear warning instead of it happening silently.

### Conditions and variables that compute correctly
- **Condition blocks now evaluate logical and boolean expressions** — the condition leg previously missed logical/boolean expressions; those cases are now handled correctly.
- **`SET` variable values are no longer pre-seeded** — variables declared with `SET` now get their value from the store instruction at runtime, rather than being initialized prematurely, which could cause stale or incorrect values.
- **Empty expected values no longer cause false failures for non-`contains` checks** — the fail-loud guard for an empty expected value is now scoped only to `contains` assertions, so other check types aren't incorrectly flagged.
- **Visual checkpoint conditions derive from the right base** — the `textual_visual` leg now correctly inherits from the checkpoint condition type.

### Cleaner output
- **Unrelated references no longer appear in terminal output** — user-facing messages are cleaned up; unrelated identifiers and phrasing that passed into output have been removed or reworded.

## [0.6.1] - 2026-07-16

### Fixed
- **`context`, `design`, and `maintain` now work on a fresh install** — 0.6.0's published packages shipped without a component these commands require, so they failed immediately after `npm install` / `brew install`. 0.6.1 bundles it correctly across all supported platforms.
- **A missing platform binary no longer fails the install itself** — the post-install step now degrades gracefully instead of aborting `npm install` when a binary is absent.

For the full feature set 0.6.1 brings to life, see the [0.6.0 release notes](https://github.com/LambdaTest/kane-cli/releases/tag/0.6.0).

---

## [0.6.0] - 2026-07-15

### From requirements to a designed suite
Point kane-cli at what your product must do, and it designs a suite that proves it — every test tied to the criteria it verifies.
- **Each test records the acceptance criteria it covers** — the link between a test and its requirements is captured at authoring time and stays permanent and auditable.
- **Results are reported per criterion, not just per test** — a test that satisfies 3 of 5 tagged criteria shows exactly that, instead of a blanket pass.
- **You're warned when a test claims more than it checks** — tagged criteria that no automated check covers are surfaced up front.
- **Every test file links cleanly to its design entry**, so coverage lookups are exact.

### See exactly what's covered
Coverage stops being a guess — every run reports what it reached and what it missed.
- **Coverage reflects the current run** — sealed evidence and reports cover only what this run touched; project-wide coverage stays separate and unaffected.
- **`kane-cli cover` shows coverage and gaps side by side**, each gap anchored to its use-case so nothing is quietly dropped.
- **Evidence is self-contained** — referenced sources travel inside the pack with a content fingerprint, verifiable offline.
- **`usecases.yaml` is a coverage snapshot you can diff** — requirements, verdicts, run history, risk, and gaps in one file.

### Keep the suite current
Products change; tests shouldn't rot. The `kane-cli maintain` family keeps them aligned.
- **Reconcile and evolve your suite as your product changes** — kane-cli surfaces what's drifted and helps bring tests back in step with new behavior, with updates reviewed before they're applied.
- **`kane-cli maintain learn`** — a read-only view of the signals your maintenance decisions leave behind, which inform future runs.

### Author richer checks
Assertions and conditions gained real depth this release.
- **DOM is the default assertion mode**, with final validation now a configurable setting.
- **Boolean and arithmetic assertions** — combine checks with boolean logic and assert on computed values like totals and quantities.
- **Containment checks** — a "shows X" assertion verifies X is present, rather than requiring an exact match.
- **Replay-safe conditional steps** — conditions re-run deterministically, so conditional flows behave the same on every replay.
- **Variables inside a condition** now export a test that genuinely asserts, instead of one that could never fail.

### Solid underneath
- **Changes are visible immediately** — later steps work against the current state, not a stale snapshot.
- **A hung run is diagnosable** — `kill -USR1 <pid>` writes a full stack trace to the session log, captured live rather than only on clean exit.
- **A test with no starting URL fails fast** instead of hanging for input.
- Plus fixes: per-criterion status display, contained failures during generation and clean identifier truncation.
- Windows: Tier 1 agent resolution is fixed — a path-resolution bug that prevented the agent from starting on Windows is resolved.

---

## [0.5.0] - 2026-07-12

### Automatic bug detection on every failure
- **Failures are investigated, not just reported** — when a run fails, kane-cli automatically investigates whether it hit a product bug or a test issue and records a structured verdict in the pack's `failure.yaml`, alongside the page state and pointers into the console/network logs.
- **Result code 740 means a confirmed product bug** — a confirmed bug is recorded as result code `740` in the run's result records and final event, so CI pipelines can distinguish genuine regressions from flaky tests.
- **Proactive detection is configurable** — `--bug-detection off|stop|continue` on `run`, `testmd run`, and `testrun run` (default `off`): `stop` halts the run on a confirmed bug, `continue` records it and keeps going. Persist it with `config set-bug-detection` or the TUI settings panel.
- **Investigation never stalls a run** — investigations run asynchronously, so other members in a multi-test run are never blocked waiting for a verdict.

### Evidence packs: structured proof for every run
- **Every run now produces an evidence pack** — screenshots, a HAR network log, console output, and a `result.yaml` summary are bundled and sealed into a single zip after each run. Saved runs land in `.testmuai/evidence/` in your project.
- **Visual steps get an annotated screenshot** — each visual action produces an `annotated.png` with a crosshair and bounding box so you can see exactly what was targeted.
- **Console and network traffic are captured per step** — each run's network log is saved as a real HAR file (readable in any HAR viewer) and console output as NDJSON, both attributed to the step that produced them.
- **Packs publish automatically and can be merged** — replayed tests and testrun executions publish their sealed pack to your project's execution history; `kane-cli evidence merge` combines several packs into one. `kane-cli testmd sync <path>` pushes a test's replay bundle (test + imports + outputs) to the cloud.

### Browse your evidence right after a run
- **A browser viewer opens after every run** — on interactive runs, kane-cli prompts to open the sealed pack in a browser-based viewer; non-interactive runs print a hint line instead.
- **`kane-cli evidence serve`** — serve any sealed pack to the viewer from a localhost-only server (nothing is uploaded — the viewer reads the pack from your machine); holds until **Ctrl-C**.
- **`kane-cli evidence validate`** — check a pack's structure and completeness without running a test; exit codes make it easy to gate in CI.

### Run multiple tests at once with `kane-cli testrun run`
- **`kane-cli testrun run`** executes a set of `_test.md` files as one run — select members by path, tag (`tags:` frontmatter key, ANY-match), or auto-discovery, with a bounded worker pool (`--parallel`) and optional fail-fast (`--on-failure fail-fast`).
- **Each parallel worker gets an isolated Chrome** — a fresh temporary profile per worker, so members never share cookies, logins, or tabs.
- **`--dry-run` previews what would execute** — the exact members, per-member preflight results, and any org/project mismatches, before a single browser opens.
- **One sealed pack for the whole suite** — every member's results, logs, and screenshots land in a single evidence pack; skipped and broken members are recorded with full detail, not silently dropped.
- **Ctrl-C is graceful** — no new members start, in-flight members finish, the evidence pack still seals, and the run exits 3.

### Replay is more accurate and complete
- **Step geometry reflects the actual page at replay time** — element coordinates and bounding boxes in `step.json` come from the live page during the run, not from the original recording.
- **Pure replay packs carry the original `execution.json`** — the authored execution tree is preserved exactly; unexecuted actions are recorded as skipped in `result.yaml`, and failed steps are kept in the tree.
- **Variables resolve correctly on cloud runs** — cloud-provisioned variable bindings substitute correctly during replay.
- **WebSocket and SSE assertions arm capture automatically** — exported and replayed tests that assert on WebSocket or SSE traffic enable the right capture without manual configuration.

### Result records are richer and more trustworthy
- **`result.yaml` now includes who ran the test** — executed-by carries the user name and email from the authenticated identity.
- **Tags from `_test.md` frontmatter appear in `result.yaml`** — tags flow through the full pipeline, including skipped and broken entries.
- **`action_id` links steps to the execution tree** — step events and `result.yaml` entries share a join key, so external tools can correlate them precisely.
- **OS version and browser viewport are recorded automatically** — the result's environment block includes the host OS version and the actual browser resolution, for replays too.

### Also in this release
- **npm installs work on Linux ARM64** — the matching platform binary is selected automatically.

---

## [0.4.10] - 2026-07-03

### Smarter visual checks
- **"Element not found" is no longer a silent failure** — when a presence check is uncertain, kane-cli now escalates to a visual scan instead of confidently returning false, reducing missed detections.
- **Hover actions work on vision coordinates** — previously, hovering over a vision-identified coordinate would fail; it now maps correctly to a click-compatible action.

### More reliable text input
- **Special characters in typed text are handled correctly** — literal tokens inside `type` and `fill` actions are now properly re-escaped, preventing misinterpretation of characters that would otherwise be treated as control sequences.

### Clearer error feedback
- **Validation errors now show what was sent** — on a 422 response, the full request body is logged so you can see exactly what the server rejected without extra debugging steps.
- **Status codes pass through accurately** — 422 errors are only raised for request-body validation problems; other upstream errors now forward their original status codes instead of being masked.

## [0.4.9] - 2026-07-01

### Live SSE streaming in the TUI
- **Network SSE is now a toggleable mode** — a new `network_sse` flag (and matching TUI toggle) lets you stream server-sent events through the run pipeline rather than waiting for full responses.
- **SSE activity is visible in the run view** — connection summaries and an analyzer log surface what SSE connections are active, so you can see streaming traffic at a glance without leaving the terminal.
- **Replay arms and runs automatically with SSE** — when SSE mode is on, replay start and stop are handled for you; no manual setup required.

### Faster, more reliable navigation
- **`back` and `forward` navigations no longer hang for 30 seconds** — navigation completes as soon as the browser commits, not after a full load timeout.

### Local assertions
- **Assertion evaluations are now local** — the evaluations for assertions are now local, previously they were managed at server even though they were deterministic.

### Fixes and edge cases
- **System-only API nodes no longer error on empty input** — a guard prevents sending a blank request to the LLM when there is no user message.
- **Multi-line `@` branch events are matched correctly** — if/else branch events spanning multiple lines are now captured and routed as expected.
- **SSE response bodies are skipped during network capture** — `text/event-stream` responses no longer attempt a full body read, which avoids stalling the capture pipeline.

## [0.4.8] - 2026-06-25

### WebSocket capture, now surfaced end-to-end
- **Toggle WebSocket capture from the TUI** — a new switch in Config > Run lets you turn WS frame capture on or off without editing config files.
- **WS frames appear alongside network activity** — WebSocket traffic is folded into the devtools network view, so HTTP and WS events show up in one place during both test runs and authoring sessions.

### Smarter AI-generated test steps
- **No more invented response field names** — when extracting values from API responses, kane-cli now insists on named extractions tied to real fields rather than making up key names.
- **Conditionals inside multi-step flows wrap correctly** — flows that mix conditional logic with multiple actions no longer produce malformed step sequences.
- **Driver and block payloads are treated as literal data** — previously, the runner could misinterpret structured payloads; they are now passed through as-is.

### Version check that actually works
- **`check-version` reliably detects when a newer release is published** — the gate was previously missing live published versions; it now correctly compares against the registry.

## [0.4.7] - 2026-06-22

### A live run view that shows what's happening
- **Step labels appear as the AI reasons** — instead of waiting until a step completes, the label streams in with a typewriter effect and a blinking cursor, so you can follow along in real time.
- **A dedicated describe panel in the run view** — a bordered box below the activity line shows a plain-English description of what the browser just did, updating live as each step finishes.
- **The objective header is now a proper bordered box** — replaces the flat grey bar, making it easier to visually separate your goal from the step activity below.
- **Long objectives no longer overflow the terminal** — the run box wraps long objective text and pins itself to your terminal width. The step timer no longer flickers on updates.

### More accurate assertions and text extraction
- **A new text-based assertion path checks page content via code, not just screenshots** — for assertions, kane-cli can now extract structured DOM content and run a code extractor against it, giving more stable and replay-safe results.
- **Boolean checks now steer toward presence vs. state** — rather than brittle exact-match comparisons, the AI now uses a dedicated mode that asks whether something is present or in a given state, reducing false failures.
- **Assertion intent carries through to code export** — the query, expected value, and unit-conversion flag from a heal/assertion step now travel all the way into exported automation code.

### Cleaner, more accurate step labels
- **Step labels are generated in parallel with execution** — the humanizer runs alongside the action node so labels appear faster, without blocking the step.
- **Labels are cleaner by default** — auto-generated step labels strip autopilot grounding descriptors and redundant "wait" language, and whitespace-only names are normalized at ingestion.
- **The initial navigate step now always gets a label and rationale** — the first `navigate` step no longer silently skips humanization.

### Reliability and display fixes
- **Loopback URLs get the right scheme** — hosts like `localhost` now correctly get `http://` instead of being flagged as unresolvable.
- **Screenshots are labeled correctly** — images were being sent as `image/png` even when they were JPEG; the content type is now correct.

---

## [0.4.6] - 2026-06-18

### API steps inside test flows
- **Call external APIs as first-class test steps** — flows can now include `execute_api` steps that dispatch a named API call, store the response, and pass it forward to later steps in the same run.
- **Child flows inherit API context** — when a flow spawns a child, the child has access to the parent's API registry and writes its response back so the parent can read it; this chains correctly across multiple nesting levels.
- **API variables resolve by dot-path** — output values from an API step can be referenced with dot-path syntax in subsequent conditions and actions, including inside `if_else` branches that follow an API step.

### Capture and observability
- **API request captures are no longer silently dropped** — every upload attempt (prompt, tools, output, usage) now logs success or error explicitly, so missing data is always visible in the run log.
- **Bifurcation decisions are written to disk** — phase-segmentation bifurcation logs are persisted to `runs/<n>/bifurcation.log` in both normal and testing mode, so the branching decision is always inspectable after a run.

### Reliability and failure surfacing
- **Fixed: child flows ran without their tools** — a flow spawned from another flow wasn't receiving its tools (tab switching, the ask-user prompt, file upload, etc.), so nested flows silently couldn't perform actions a top-level flow could. Spawned flows now inherit the parent's full tool set and behave the same as top-level flows.
- **No orphan run directories on early exit** — the run directory is allocated lazily, so runs that return early (e.g. due to a pre-flight error) no longer leave empty directories behind

---

## [0.4.5] - 2026-06-15

### Smarter retries and timeouts
- **Chrome no longer hangs on startup** — the CDP launch now has a bounded retry loop and a configurable timeout, so a stuck browser process fails fast instead of blocking your run indefinitely.
- **Retry logic handles edge cases correctly** — previously, certain hung or degenerate branching states could cause retries to stall or misbehave; these are now resolved cleanly.

### More reliable variable and URL handling
- **`{{var}}` placeholders in start URLs are passed through as-is** — the CLI no longer tries to resolve or rewrite template variables in start URLs before the run begins, so your parameterized URLs reach the browser exactly as written.
- **Value comparisons and cross-page checks are more robust** — boundary values, if/else branching logic, and comparisons that span multiple pages are handled more consistently during test execution.

### Cleaner run lifecycle
- **Cancelling a run releases its playground lock** — if a run was cancelled or never committed, the TMS playground lock could be left held, blocking future runs. That lock is now released automatically.

## [0.4.4] - 2026-06-14

### One place to set your start URL
- **Default URL in config** — set a default start URL with `config set-url` and the CLI will use it for every run automatically. The `/config` menu in interactive mode now includes a "Default URL" item, and `show` displays whatever value you've stored.
- **Per-run `--url` flag** — pass `--url <address>` on any `kane run` or `testmd run` call to override the default for that run without touching your config.
- **URL in `.testmd` frontmatter** — add a `url:` key to a test file's frontmatter and it becomes that file's built-in start URL. Resolution order: `--url` flag → frontmatter → stored default.

### Clearer errors when a URL is missing
- **Missing URL is now a hard stop, not a silent fallback** — previously the CLI could fall back to a hardcoded placeholder (google.com). Now, if no URL can be resolved, an overlay in the TUI or an error in the CLI tells you immediately and asks you to supply one.
- **Skip the requirement when you need to** — pass `--allow-missing-url` on non-TTY runs to opt out of the URL requirement entirely, useful for headless pipelines where the URL comes from another source.

### Fewer surprises in long sessions
- **URL is only sent for the first run, not replayed** — after the first completed run in a session, the start URL is no longer re-injected into subsequent sub-flows, which prevents stale navigation on `/new` or follow-up runs.
- **Session reset clears URL state cleanly** — `/new` and `/reset` now properly reset the internal "has completed run" flag, so a fresh session behaves exactly like the first one.
- **Non-TTY testmd runs no longer prompt** — when running in a non-interactive environment, the CLI no longer blocks waiting for user input if a URL is missing.

## [0.4.3] - 2026-06-12

### New browser-automation tools
- **Clipboard, cookie, and localStorage are now first-class tools** — test flows can read and write the virtual clipboard, and can perform full create/read/update/delete operations on cookies and localStorage, matching what a real browser session can do.

### Contextual hints in the footer
- **A live hints bar at the bottom of the TUI** — a new footer row shows tips relevant to your current mode, cycling through a remote catalog that updates automatically (cached for 1 hour).
- **Hints can be turned off** — run `/config` inside the TUI to toggle hints on or off; the setting is saved locally and defaults to on.

## [0.4.2] - 2026-06-10

### Attach files to generate sessions
- **Local files in generate mode** — pass `--files` on the command line or type `@filename` inline to attach files to a generation request; kane-cli validates, uploads, and maps them automatically before submitting.
- **`@`-mention selector with grouped categories** — typing `@` opens a unified palette that organizes matches into Files, Scenarios, and Test Cases, with a bounded 7-row scroll window so it never takes over the screen.
- **Mistyped `@` paths are surfaced, not silently dropped** — if a referenced file can't be found, kane-cli warns you instead of ignoring it.
- **Input locks during upload** — the prompt becomes inert while attachments are processing, and a "Processing files" label replaces any ambiguous spinner text.
- **Uploads are cancellable** — pressing **Ctrl+C** during a file upload aborts cleanly and leaves a scrollback marker so you can see where the session stopped.

### Smarter generate-mode interaction
- **Per-session input history** — generate mode keeps its own history separate from run mode; press the up arrow to recall previous prompts.
- **Duplicate submits are blocked** — hitting submit twice in quick succession no longer fires a second request; the guard resets correctly after upload completes rather than after the full session ends.
- **Frozen refine input is fixed** — if a chat POST was rejected, the refine input could get stuck; it now resets correctly so you can type again.
- **Generation failures visible in scrollback** — errors from failed generation requests appear inline in the terminal and are also written to a local `errors.log`, with the same event sent to telemetry.

### Install subcommand
- **`kane install` checks for updates** — a new `/public/skills/kane-cli` endpoint backs a version-map check so `kane install` knows when a newer agent version is available.
- **`kane install <version>`** — pass a version as a positional argument to pin the install; already-installed targets are back-filled on re-runs so missing agent directories are never left behind.
- **Network calls time out** — install-phase requests are now bounded with abort timeouts so a slow or unreachable endpoint doesn't hang the terminal indefinitely.

### Project and folder gate in generate mode
- **Generate mode enforces project/folder selection** — entering `/generate` now applies the same project and folder gate as `/run`, so sessions can't start without a valid context set.

### Startup noise reduced
- **Node 18 `buffer.File` warning suppressed** — the `ExperimentalWarning` that appeared on Node 18 at startup is now filtered out; other warnings are unaffected.

---

## [0.4.1] - 2026-06-08

### Breaking & behavior changes
   - **Bare-objective shortcut removed.** `kane-cli "<objective>"` no longer routes to `run`. Use `kane-cli run "<objective>"`.
   Unknown first tokens now exit `2` with a "did you mean" suggestion instead of silently running.
   - **Exit code `1 → 2` for TMS credential-exchange failures.** Aligns with the other auth/setup failure codes. CI scripts that
   branch on exit `1` vs `2` should be updated.
   - **`config show` and the new `list` commands emit JSON when stdout is piped or redirected** (`> file`, `| jq`) instead of  the human table. Useful for scripts; anyone scraping the human format will need to update.
   - **Mid-run interactive project/folder picker removed.** When the startup gate finds nothing configured (or a stale/invalid cached value), it auto-defaults headlessly and announces the choice rather than prompting. The explicit `kane-cli config project` / `config folder` pickers still work in a TTY.

### Project & folder selection
   - **Zero-config first run** — every run path (`kane-cli run`, `kane-cli testmd run`, `kane-cli generate`) validates a
   project/folder before launching. If nothing is configured, kane-cli auto-resolves (find-or-create) and announces the choice in the TUI scrollback and as a `project_folder_auto_defaulted` event under `--agent`.
   - **New `projects` and `folders` subcommands** for scripted setup:
     - `kane-cli projects list [--search] [--limit] [--offset]`
     - `kane-cli projects create <name> [--description]`
     - `kane-cli folders list [--search] [--limit] [--offset]`
     - `kane-cli folders create <name> [--description]`

     Human table in a TTY, NDJSON when piped or under `--agent`, with `_meta`-paginated output for agents.
   - **Self-healing for stale, invalid, or typo'd IDs** — a cached project/folder that's been deleted, renamed, revoked, or set to a malformed value is detected at run start and replaced via auto-default, instead of silently breaking the upload at the end of the run.
   - **OAuth users can use the interactive `config project` / `config folder` picker again** — a regression that required basic-auth credentials to reach the picker is fixed.
   - **OAuth tokens refreshed in the projects/folders auth path** — expired tokens no longer cause silent failures when listing or selecting projects.

### More faithful recorded tests
- **Bare variable references are preserved in recorded `test.md`** — variable refs are written as-is, not coerced or mangled during recording.
- **`--author` is honored in non-TTY and agent runs** — passing `--author` in CI or agent mode now takes effect as expected.

### Variable handling in recorded tests
- **`--variables-file` and auto-store values resolve as expected** ([LambdaTest/kane-cli#69](https://github.com/LambdaTest/kane-cli/issues/69), [#75](https://github.com/LambdaTest/kane-cli/issues/75)) — the runtime `{{VAR}}` resolver now tries the local resolver first and falls back to the ATMS lookup, instead of silently dropping values the file had set.
- **Recorded `*_test.md` no longer double-prefixes variable namespaces** [#76](https://github.com/LambdaTest/kane-cli/issues/76) — replays previously produced `{{secrets.user.secrets.user.X}}` which never resolved; recorded objectives + frontmatter now persist bare `{{name}}` refs.

### Non-TTY & agent runs
- **`--author` is honored in non-TTY and `--agent` runs** ([LambdaTest/kane-cli#72](https://github.com/LambdaTest/kane-cli/issues/72)) — forcing re-authoring no longer falls back to the stale cached plan in headless mode.
- **Typo'd subcommands fail loudly** instead of silently running your input as an objective (see Breaking).

### Auth
- **`login` / `whoami` verify credentials server-side** ([LambdaTest/kane-cli#58](https://github.com/LambdaTest/kane-cli/issues/58)) — previously both could report success while the backend rejected every API call; invalid tokens now fail immediately instead of after the first real command.

### Cleaner output and display
- **Project-list count shown as a lower bound while streaming** — the projects denominator is now marked as approximate during streaming, so the display is not misleading.

---

## [0.4.0] - 2026-06-04

### AI test generation (`kane-cli generate`)
- **New `kane-cli generate "<objective>"` command** — starts an AI-driven generation session in an interactive TUI; refine the objective through a chat-like interface, then `/save` to materialize `.testmd` test files.
- **Headless / scripted generation** — run `kane generate` with `--refine` or `--save` flags for non-interactive pipelines; `--out` controls where the resulting files land.
- **Scenarios drill-in with `/view`** — while generating, `/view` opens a full-screen browser showing scenarios and individual test cases as they are produced; cases can be excluded before saving.
- **Bifurcation into per-case `.testmd` files** — each scenario is split into independent test cases eagerly; `/save` writes only functional cases and reports exactly how many were written.
- **Clarification round-trips** — if the AI needs more detail mid-generation, it prompts inline and resumes once answered; cancel any in-flight turn with **Ctrl+C** without losing the session.
- **Mode-switch guard** — switching from Generate to Run (or vice versa) while work is in progress asks for confirmation; an active inline run blocks the switch entirely.

### Browse and run saved tests inline
- **`/list` opens a saved-tests overlay** — from inside a run session, `/list` shows all saved `.testmd` tests; select one to inspect it, then launch it as a full inline run without leaving the TUI.
- **Inline `.testmd` runs have full fidelity** — the in-session run gets its own scoped lifecycle, keybindings, and log; it can't accidentally kill the outer session's Chrome when it exits.
- **Run summary and share link appended on completion** — when an inline `.testmd` run finishes, the summary and share URL are written into the scrollback.

### Share URLs in agent output
- **`share_url` now appears in agent NDJSON** — `test_md_summary` and `test_md_done` events both carry the share URL, so CI pipelines and downstream tooling can link directly to the completed run.

### Chrome profile support
- **`--chrome-profile` flag on `kane-cli run`** — pass a Chrome profile name at the command line; it is also picked up automatically from `.testmd` frontmatter when running saved tests.

### Cleaner Generate TUI
- **Teal accent and wider progress bar** — Generate mode uses a distinct teal color scheme; the progress bar grows from 10 to 24 cells so progress is easier to read at a glance.
- **Bottom bar condensed to 3 rows** — the model name is gone; Mode, Session ID, and key hints fit on three lines.
- **Thinking box capped at 5 rows** — the expanded thinking panel no longer pushes the live region off-screen.
- **Agent replies wrap correctly** — each reply block renders as a single unit so Ink wraps at word boundaries; bullets and indented blocks no longer dedent mid-line.
- **Markdown formatting in agent replies** — bold, italic (boundary-safe, so `snake_case` is never mangled), and `@`-mention mappings render correctly in the scrollback.
- **Mode-scoped commands** — slash commands are locked to the mode they belong to; foreign commands are rejected with a clear message rather than silently ignored.

---

## [0.3.7] - 2026-06-04

### Deterministic navigation at run start
- **Runs now navigate to the target URL as a defined first step** — navigation happens in its own phase before any test actions begin, so timing is predictable and logged accurately with real wall-clock duration.
- **Navigation and session setup happen in parallel** — the browser moves to the start URL at the same time the session initializer spins up, reducing dead time at the start of a run.

### More reliable dropdown and combobox interaction
- **Custom ARIA comboboxes are now clicked instead of selected** — elements that look like dropdowns but use custom ARIA roles get the interaction they actually respond to, reducing failed selections.
- **All combobox, listbox, and select elements expose their options again** — option extraction was missing for some element types and is now restored across the board.

### Fewer silent failures
- **Non-text request bodies no longer crash the session** — a `UnicodeDecodeError` reading binary or malformed request content is now swallowed gracefully instead of surfacing as an error.
- **Viewport size is read correctly** — a subtle API mismatch when querying the viewport has been fixed, so layout-sensitive steps get accurate dimensions.

### Cleaner run objective display
- **The run's objective now shows the full picture** — the display combines the start URL and the cleaned task description into a single stitched objective, so what you see at the top of a run reflects exactly what was requested.

## [0.3.6] - 2026-06-02

### DevTools assertions and extraction
- **Assert on network requests directly in your tests** — KaneAI can now inspect live network traffic during a run, letting you assert on request/response bodies, status codes, and headers using operators like `gte`, `lte`, and `not_equals`.
- **Read and assert on browser console output** — console logs (errors, warnings, app-level messages) are captured per run and can be used as assertion targets or extraction sources, with level normalization handled automatically.
- **Cookies and localStorage are now inspectable** — Kane-cli can read, assert on, and extract values from cookies and `localStorage` during a test run.
- **Performance traces are captured and assertable** — browser performance data is collected inline during a run and exposed as an assertion and extraction target.

### Code export for DevTools actions
- **DevTools actions now export to Code** — network queries, console reads, cookie access, and performance snapshots all produce correct automation code when code export is enabled, including replay support.

### Replay handles DevTools actions
- **Replaying DevTools steps works end-to-end** — network capture starts and stops correctly around `devtool_network` replay steps; console, cookie, storage, and performance actions are all wired into the replay execution.

---

## [0.3.5] - 2026-05-29

### Features Added

- **Opt out of auto-generated checks in action mode** ([kane-cli#43](https://github.com/LambdaTest/kane-cli/issues/43)) — when authoring tests via `kane-cli` in action mode, the CLI no longer appends its own final-verification check. Authors keep full control over which assertions land in the generated test file. (Behavior unchanged outside action mode.)
- **Confidence-scored element matching** — every element-match call now reports a confidence score and the visual cues that influenced it. Low-confidence matches are rejected up front instead of letting a wrong element silently get clicked.
- **Richer target descriptions** — element targeting now distinguishes load-bearing descriptors (PRIMARY) from supporting visual cues (HINTS), producing fewer ambiguous matches on visually similar elements.

### Bugs Resolved

- **`--retry` now works with OAuth credentials** ([kane-cli#52](https://github.com/LambdaTest/kane-cli/issues/52)) — OAuth users no longer have to fall back to `--username` / `--access-key`. Credentials are resolved up front before the run lock is acquired.
- **Screenshots upload reliably across the full session lifecycle** ([kane-cli#42](https://github.com/LambdaTest/kane-cli/issues/42)) — image network calls now fire consistently in kane-cli reports across boot, login, profile switch, and `/new` session resets.

### Reliability improvements

- **Automatic retry on transient network failures** — idempotent reads retry with backoff instead of failing the run immediately.
- **Stale credential cache falls back correctly** — if the in-memory snapshot is out of date, the CLI falls back to the last known good cached credentials.
- **Session transitions handled consistently** — boot, login, profile switch, and logout now go through a single dispatcher, closing gaps where auth state could get out of sync.
- **Remote logger and screenshot queue init hardened** — the logger won't re-initialize if already running, and a screenshot setup failure no longer takes down the surrounding operation.

## [0.3.4] - 2026-05-26

### Faster, smarter project picker
- **Project search now filters on the server** — typing in the project picker sends a `filter[name]` query instead of filtering a local list, so results are accurate and instant even across hundreds of projects.
- **Results are paginated at 10 per page with a searching indicator** — a visible loading state appears while results load, so the picker never feels frozen.

### Fuller artifact uploads
- **The entire session directory is zipped and uploaded** — artifact uploads now capture everything in the session folder, not just individual files, so post-run inspection has the full context.
- **Screenshot file extensions are tracked per operation** — the correct extension (`.png`, `.jpg`, etc.) is recorded per operation ID, so artifact references point to real files.

### Variable templates that actually resolve
- **`{{var}}` placeholders in query descriptions now expand correctly** — analyze, vision, and textual query descriptions that reference variables were being sent as raw template strings; they now resolve before the query runs.

### Triage and reporting
- **Triage payload and reporting are now supported** — runs can emit structured triage data, giving you a reportable summary of what passed, failed, or needs attention.

### Smoother installation
- **`sharp` is now an optional dependency** — a missing `sharp` native module no longer blocks `npm install`, and the post-install check no longer silently fails on global installs.

### Resolved Issues 
- https://github.com/LambdaTest/kane-cli/issues/51
- https://github.com/LambdaTest/kane-cli/issues/48
- https://github.com/LambdaTest/kane-cli/issues/47
- https://github.com/LambdaTest/kane-cli/issues/46
- https://github.com/LambdaTest/kane-cli/issues/44
- https://github.com/LambdaTest/kane-cli/issues/38
- https://github.com/LambdaTest/kane-cli/issues/27

---

## [0.3.3] - 2026-05-22

### Replay runs are more accurate
- **Variables now carry through in replay mode** — values set earlier in a test are correctly passed to the runner when replaying a recorded flow, so replay results match the original run.
- **AI-driven steps behave more consistently** — when Kane-CLI interprets a step, it now uses the AI's own understanding of the intent rather than the human-written description, producing more reliable browser actions.

## [0.3.2] - 2026-05-21

### Smarter replay with live branch evaluation
- **`if/else` branches re-evaluate during replay** — instead of blindly replaying recorded steps, the replay engine now re-gates each `if/else` branch against live conditions, so playback follows the correct path even when runtime state differs from the recording.
- **`--retry` no longer gets stuck on terminal-step failures** — previously, retrying a run that failed at a terminal step would silently do nothing; it now behaves correctly.
- **Run log lands in the right place** — `run.log` is now written to `runs/<n>/run.log` instead of `runs/<n>/run-test/run.log`, so it's where you'd expect to find it.

### Tab-count assertions now work end-to-end
- **Assert on the number of open browser tabs** — `tab_count` is now a fully supported assertion type: it's recognized during test initialization, wired through the analyzer, and evaluated correctly during replay.

### More reliable test execution
- **Click actions use vision-based drift detection as a fallback** — coordinate-based clicks now pass, so if a target has shifted since recording, the engine detects the drift rather than silently clicking the wrong spot.
- **Assertion outcomes are recorded, not re-executed** — the codegen path now captures the assert result directly instead of re-running the assertion through code generation, which could produce incorrect behavior.
- **Variable names reach TMS unmodified** — external runtime variable names are now pushed as-is, without an internal prefix that was being incorrectly applied.
- **Code export failures are caught immediately** — if the trigger or poll step for code export returns a non-200 response, the run now fails fast instead of hanging or silently continuing.

### A smoother CLI experience
- **Paste multi-line text into the objective prompt** — multi-line clipboard content pasted into the objective input field is now handled cleanly instead of being misprocessed.
- **`--help` looks the same everywhere** — help output is now consistent whether you reach it via `--help` or by typing an invalid command, and invalid input now shows a hint.
- **HTTPS connections trust your OS certificate store** — the CLI now uses your system's trusted certificate authorities instead of a bundled set, which means corporate or custom CA setups work without extra configuration. A crash on malformed cert entries is also fixed.

## [0.3.1] - 2026-05-14

### More reliable HTTPS connections
- **SSL errors on certain machines are gone** — the binary now bundles its own certificate authority store, so connections work even when the host system's CA certificates are missing, outdated, or misconfigured.

## [0.3.0] - 2026-05-14

### A new `testmd` command for local test files
- **Manage `.testmd` files without leaving the terminal** — the new `testmd` subcommand supports `run`, `list`, `status`, `export`, and `delete` operations on locally-stored test files.
- **`testmd export` pulls generated code from TMS** — exports Playwright code into a `playwright-<lang>-code/` directory alongside your test file, reusing a cached copy if one already exists.
- **`testmd delete` asks before it removes anything** — deletion is gated on an explicit `--yes` confirmation so nothing is wiped by accident.
- **`testmd list` works in both TTY and non-TTY modes** — in a terminal it opens an interactive picker; piped or in CI it streams NDJSON.

### Replay and retry that actually runs
- **Tests can now replay recorded actions and retry on failure** — the new `--retry` / `--retry-count` flags drive a retry loop that replays prior decisions step by step, then falls back to live authoring when no recorded action exists.
- **`--author` controls re-authoring behaviour** — choose between `force-author` (always re-author) and `complete-reauthor` (re-author every step from scratch) when replaying a session.
- **Variables and secrets are delivered just in time** — per-step variable values and secret overrides are pushed to the runner at the moment each step spawns, so overrides set mid-run take effect immediately.
- **Retry boundaries are visible in the run view** — when a retry triggers, the TTY output shows a rollup of the prior attempt before the next one begins.
- **Lock conflicts are handled automatically** — `--on-lock-conflict` (or the `on_lock_conflict` frontmatter key) accepts `readonly`, `fail`, or `wait`, and the lock is acquired mid-run when needed rather than only at startup.

### Safer, more reliable Ctrl+C
- **Ctrl+C now has a confirmation window** — pressing Ctrl+C arms a 5-second cancel window; a second press within that window cancels the run. Steps completing normally disarm the window automatically, so accidental keypresses don't abort a healthy run.

### A cleaner run view
- **Run configuration is shown upfront** — global config (Block A) is rendered at launch so you can confirm settings before the first step executes.
- **Per-step mode, reason, and overrides are visible inline** — each step shows its dispatch mode and any active overrides, making it easier to see why a step ran the way it did.
- **Info panels are consistent across all run paths** — recording status, upload progress, and result links all use a shared layout whether you're running an objective, a test file, or replaying a session.
- **The save prompt behaves predictably** — pressing **Enter** or **Esc** saves with a generated name; **N** is the only way to discard. The run banner no longer says "ephemeral" when a file will actually be saved.

### Output files you can rely on
- **Persisted runs write `Result.md` and `meta.json` next to the test file** — both are populated in direct-run mode, not just after a cloud session.
- **Generated code is copied into `output-<stem>/generated-code/`** — after a run that produces a code export, the Playwright code lands in a predictable sibling directory.
- **`md5sum` fields have been removed from `meta.json` and list/status output** — existing files are migrated automatically on first read; nothing breaks if you have older files.

### CI and non-TTY improvements
- **Retry and lock state are streamed as NDJSON events** — in non-TTY mode, `RETRY_TRIGGERED`, `FORCE_AUTHOR_RUN`, and recording state changes are emitted as structured events so CI pipelines can react to them.
- **`--push`, `--retry`, and `--author` refuse to run without basic auth** — rather than failing mid-run, the CLI stops immediately with a clear message if the credentials needed for those flags aren't present.
- **`TESTMUAI_SESSION_ID` is exported to the test runner environment** — the current session ID is available to steps as an environment variable.
