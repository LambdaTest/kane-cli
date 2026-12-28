# Remote runs on the cloud grid (`--remote`)

`kane-cli testrun run --remote` dispatches a suite of `_test.md` files to **LambdaTest HyperExecute** instead of running it on your machine. The grid provisions the runtime, runs every member, and streams the job back to your terminal: one job, one exit code, one sealed [evidence pack](./evidence.md), and the same recordings and evidence you get from a local run.

Remote runs cover both kinds of test:

- **Web suites** run on **LambdaTest grid browsers, from a HyperExecute Linux runner** (earlier releases: Chrome on a macOS runner) — no Chrome on your machine or CI runner, and `--parallel N` spreads the members across N grid runners. With an LT tunnel, they reach `localhost` and your private network ([below](#web-tests-through-a-tunnel)).
- **Mobile suites** (`target: emulator` / `target: simulator`) run on a **virtual Android emulator or iOS simulator on a HyperExecute macOS host** — so you can author and run mobile tests **from any machine**: Linux, Windows, Intel Macs, or a Mac without Xcode or Android Studio. The [macOS Apple Silicon requirement](./mobile/overview.md) applies only to *local* emulator and simulator runs.
- **Real-device suites** (`target: android` / `target: ios`) run on **real devices in the TestMu AI cloud**, driven from a **HyperExecute Linux runner**. See [Real-device suites](#real-device-suites-on-the-grid).

```bash
kane-cli plugin install remote-execution                                          # once
kane-cli testrun run --tags smoke --remote --parallel 4                           # a web suite on 4 grid runners
kane-cli testrun run --match '^tests/app/' --remote --device-name "Pixel 7" --os-version 14  # an Android suite
kane-cli testrun run --match '^tests/ios/' --remote --device-name "iPhone 15" --os-version 17.5
kane-cli testrun run --match '^tests/devices/' --remote --parallel 2                        # real devices
```

> `--remote` is not the same as `--ws-endpoint` / `--cdp-endpoint`. Those attach a **remote browser** to a run that still executes on your machine (`kane-cli run`, `kane-cli testmd run`). `--remote` moves the **whole suite** to the grid: kane-cli itself runs there, and nothing but Node and the plugin is needed locally.

## Prerequisites

| You need | Why | How to check |
|---|---|---|
| A LambdaTest plan that includes **HyperExecute** — with **Linux runner concurrency** for web and real-device suites, or **macOS runner concurrency** for emulator and simulator suites (web suites on releases before the grid browsers used macOS) | Every remote run is a HyperExecute job | Ask your LambdaTest account owner, or open the HyperExecute dashboard for your org |
| For real-device suites: **KaneAI Max** (one real device) or **KaneAI credits + Real Device Plus Automation Cloud** | The devices come from your real-device plan | See [Real devices → Plan requirements](./mobile/real-device.md#plan-requirements) |
| The `remote-execution` plugin | It owns the HyperExecute binary kane-cli dispatches with | `kane-cli plugin install remote-execution`, then `kane-cli plugin doctor remote-execution` |
| A LambdaTest **username + access key** | HyperExecute authenticates with basic auth. An OAuth profile is exchanged for them automatically; otherwise pass `--username` / `--access-key` | `kane-cli whoami` |
| A project directory that **contains the tests** | The current directory is zipped and shipped as the job payload | Run from the repo root (or any parent of the tests) |
| Recordings **not gitignored** | The payload respects `.gitignore`; an ignored `output-<stem>/` never reaches the grid. Builds are not payload — see [The app under test](#the-app-under-test-on-the-grid) | `--dry-run` reports `gitignored_inputs`; un-ignore with e.g. `!output-*/` |

From 0.11.0, kane-cli also refuses to upload secrets. Add `.testmuai/variables/` and `.testmuai/environments/` to `.gitignore`: the grid gets the secrets a test needs separately.

The project and folder the run uploads to are the ones configured on your profile (`kane-cli config project` / `folder`); they are passed to the grid's login.

## How a remote run works

1. **Preflight, then remote preflight.** The normal `testrun` plan is built (one org, one project — see [Batch runs](./testrun.md#preflight)); then kane-cli checks the selection can be **one grid job** ([What one job can hold](#what-one-job-can-hold)) and, for mobile, resolves the device against the grid catalog. Anything wrong stops here, nothing is dispatched, exit `2`.
2. **Payload.** The current directory is zipped (respecting `.gitignore`) and uploaded with a generated job definition. The dispatch leaves `.hyperexecute/`, `hyperexecute-cli.log`, and `.updatedhyperexecute.yaml` in that directory — add them to `.gitignore`; they are not inputs.
3. **On the grid** (a Linux runner for web and real-device suites, a macOS runner for emulators and simulators): a pre-step installs kane-cli and logs in with your credentials and project; for mobile it installs the device tooling and boots the device. Then **each member runs as its own `kane-cli testmd run`**, headless, exactly as it would locally — a member with recordings replays them, a member without authors on the grid.
4. **Back to you.** The job streams progress and the dashboard link to your terminal. When it ends, the members' `output-<stem>/` recordings and the sealed evidence pack are downloaded into your project, the pack is published to Test Manager, and the suite summary and exit code are the same as a local `testrun`.

Allow a few minutes on top of the tests' own time: in practice about 15 seconds of setup for a web job, and a minute or more for a mobile job (device boot, app install). A wall-clock timeout of 10 minutes is a safe starting point in CI.

## Dispatching a run

`--remote` takes the normal `testrun` selection (paths, `--match`, `--tags`).

```bash
kane-cli testrun run --tags smoke --remote --dry-run          # both preflights, nothing dispatched
kane-cli testrun run --tags smoke --remote --parallel 4
```

`--dry-run` runs both preflights and resolves any device **without creating a job** — use it before every new selection; it costs nothing.

A real run prints the job id and dashboard link, then tracks the job until it completes:

```
job 24fc58b2-… dispatched → https://hyperexecute.lambdatest.com/hyperexecute/task?jobId=24fc58b2-…
```

| Flag | On the grid |
|---|---|
| `--parallel <n>` | Becomes the job's concurrency: the members are auto-split across `n` grid runners, each running its share one member at a time. Device suites parallelize the same way — every task has its own VM and device |
| `--headless` | Not needed — every member runs headless on the grid |
| `--author`, `--no-adaptive-heal` | Forwarded to grid member runs |
| `--username`, `--access-key` | Used for the grid login and the Test Manager upload |

## Web suites on the grid

A web suite needs nothing beyond the prerequisites: each member opens a LambdaTest grid browser from the Linux runner. Use it when the runner cannot have Chrome, when you want the suite off your laptop, or when you want more parallelism than one machine gives you.

```bash
kane-cli plugin install remote-execution
kane-cli testrun run --match '^tests/web/' --remote --parallel 4
```

What you see back is a normal `testrun` summary; the only extra lines are the dispatch and the job link. A member that authors on the grid comes back with its `output-<stem>/` recordings, so the next run — local or remote — replays them. Commit those recordings as you would after a local run.

A web selection cannot share a job with device members (`mobile_remote_mixed`) — run the two suites separately.

### Web tests through a tunnel

If the app is on `localhost` or your private network, start LT on your machine with `--env ht-prod` and pass the same
name:

```bash
LT --user "$LT_USERNAME" --key "$LT_ACCESS_KEY" --env ht-prod --tunnelName dev
kane-cli testrun run --tags smoke --remote --tunnel-name dev --override-start-url http://localhost:3000
```

Every web member's browser goes through the tunnel. With a name, HyperExecute checks the tunnel before the job starts;
if it isn't running, nothing is dispatched and agents get a `remote_error` with code `tunnel_refused`. Keep LT and your
machine up until the job ends. Which tunnel every kind of run needs is in one table:
[Reaching localhost or a private app](./tunnel.md).

## Running from another country

*(0.11.0)* `--geolocation <code>` sends the tests' traffic through a country or a city, so the site or app sees a visitor from there. Use it to check prices, languages or consent banners.

```bash
kane-cli testrun run --match '^tests/web/' --remote --geolocation US
kane-cli testrun run --match '^tests/web/' --remote --geolocation US/AL      # a place inside a country
```

| Tests | `--geolocation` |
|---|---|
| Web, with `--remote` | Yes |
| Real devices, from your machine or with `--remote` | Yes, also on `kane-cli testmd run` |
| Web on your own Chrome, emulators, simulators | No: the run is refused |

- Codes can be in any case. The full list is at <https://api.lambdatest.com/api/v1/geolocation>.
- A code LambdaTest doesn't have, or a test that can't be given the location, stops the run before anything starts (exit `2`). It never runs from the wrong place without telling you.
- It can't be combined with a [tunnel](./tunnel.md). If your tunnel is saved, add `--no-tunnel`.
- `kane-cli run` doesn't take it. Save the objective as a test first.
- It doesn't change a phone's GPS position. Each site decides the country from its own IP database, so some may still place the visitor elsewhere.

## Choosing a grid device (emulator and simulator)

Remote devices come from the **grid catalog**, not from the AVDs or simulators on your machine. List what the grid can provision:

```bash
kane-cli devices list --target emulator --remote                    # Android emulators
kane-cli devices list --target simulator --remote                   # iOS simulators
kane-cli devices list --target simulator --remote --os-version 17.5 # only that OS version
```

Each row is a device **name** plus the **OS versions** it ships with. Address one with both:

| Flag / key | Purpose |
|---|---|
| `--device-name "<name>"` | The name exactly as the catalog prints it (`"Pixel 7"`, `"iPhone 15"`). Validated before dispatch. |
| `--os-version <v>` | The OS version (`14`, `17.5`). Alone, it means *any* catalog device on that version. |
| `device_name:` / `os_version:` in a `_test.md` | Per-test defaults, used when the flags are absent. See [Mobile target](./testmd/overview.md#mobile-target). |

Each test's device is resolved on your machine, each half in this order:

1. `--device-name` / `--os-version`
2. The test file's `device_name:` / `os_version:`
3. **Your saved device** (`kane-cli config set-device-name` / `set-os-version`), when it is the same kind (emulator or simulator) and the grid has it. A saved device the grid doesn't have is skipped with a `saved_device_unavailable` note.
4. The default: **Pixel 8 Pro · Android 15** for emulators, **iPhone 17 Pro Max · iOS 26.0** for simulators.

Before dispatch, kane-cli prints where each test's device came from:

```
Devices:
  tests/app/login_test.md  Emulator · Pixel 8 Pro · Android 15  (default)
  tests/app/cart_test.md   Emulator · Pixel 7 · Android 14  (test file)
```

The two platforms bind the device differently:

- **Emulator**: the job allocates **one device for all its members**, so they must agree on one Android version (`mobile_os_version_split` otherwise, or force one with `--os-version`). A local AVD name in a member is ignored (you get a `device_name_ignored` note), because a remote job's device is named by the catalog.
- **Simulator**: each task boots a simulator inside its own VM, so **each member binds its own `device_name:` / `os_version:`** (validated against the catalog); `--device-name` / `--os-version`, when passed, apply to every member. Members may ask for different iOS versions as long as their iOS majors map to one HyperExecute pool — the catalog decides (today 17 and 18 share one, 26 is another); otherwise `mobile_pool_split`.

## Real-device suites on the grid

`target: android` / `target: ios` tests run on real devices in the TestMu AI cloud. The job runs on a **HyperExecute Linux runner**, and each member opens its own device session, so:

- `--parallel N` runs N members at once, up to the real devices your plan allows. A session beyond that queues for up to 15 minutes (see [Plan requirements](./mobile/real-device.md#plan-requirements)).
- Android and iOS real-device members can share one job.
- A job can't mix real-device members with web, emulator, or simulator members (`mobile_remote_mixed`).

Each member's device is resolved on your machine, each half in this order: `--device-name` / `--os-version`, then the file's `device_name:` / `os_version:`, then **the hub picks** any free device. Either half alone is enough, and a name can be a pattern. List what the cloud has with:

```bash
kane-cli devices list --target android --remote
kane-cli devices list --target ios --remote
```

kane-cli checks each name and version against that list before dispatch and prints the `Devices:` block:

```
Devices:
  tests/devices/login_test.md  Real device · any Android device · Android 15  (test file)
  tests/devices/cart_test.md   Real device · iPhone 15 · any iOS version  (flag)
```

If the device list can't be read, the job is dispatched anyway with a `real_device_list_unavailable` note, and the hub has the final say.

Every real-device member needs an `app:` (`mobile_app_required` otherwise): `.apk` or `.aab` for Android, `.ipa` for iOS, or an `APP…` id. `testrun` has no `--app` flag, and `--device-slug` is refused for real devices. Adaptive heal is off on real devices, so a replay step that fails fails the test.

If the app talks to a backend on `localhost` or your private network, pass `--tunnel-name <name>` (or `--tunnel`) and start LT on your machine with `--env ht-prod`, which the grid needs. With a name, HyperExecute checks the tunnel before the job starts. If the cloud refuses the tunnel, agents get a `remote_error` with code `tunnel_refused` and the steps to check. See [A private or local backend](./mobile/real-device.md#a-private-or-local-backend-lt-tunnel), and [Reaching localhost or a private app](./tunnel.md) for every kind of run.

More on real devices (the TUI, live view, settings, tunnel, and limits) is in [Real devices](./mobile/real-device.md).

## The app under test on the grid

The grid machine has to *obtain* the app. A build never rides the payload — it reaches the grid by id:

| `app:` in the test | What happens |
|---|---|
| A local build — `.apk` for `emulator`, `.zip` of the `.app` for `simulator`, `.apk` / `.aab` for `android`, `.ipa` for `ios` — anywhere on disk | **Uploaded from your machine at preflight**, once per distinct file (a per-machine cache skips a build your account already has), and handed to the grid as `--app <id>`. It may be gitignored or outside the project. `--dry-run` uploads nothing. |
| An uploaded `APP…` id | Used as-is; the grid downloads it |

Each member gets its own id, so a run may hold members that name different builds. A `.ipa` is refused for emulator and simulator tests — it is a device build, so use it with `target: ios`. Every upload is reported (`app: <file> → APP… (uploaded)`, or the `remote_app` event for agents).

`kane-cli apps list --target emulator|simulator|android|ios` shows the uploaded builds your account can use; the **APP ID** column is what `app:` takes. There is no upload subcommand: any run with a local build — local or `--remote` — uploads it and prints the `APP…` id. Uploads belong to an organisation: `apps list` for the current profile is the authority on which ids a run can use.

## What one job can hold

One remote run is one HyperExecute job, which allocates **one kind of runtime**. The remote preflight refuses a selection that needs more than one, and tells you how to split it (`--match` / `--tags`):

| Reason | Meaning | Fix |
|---|---|---|
| `mobile_remote_mixed` | More than one kind of test in one selection: web, emulator/simulator, real-device | One run per kind |
| `mobile_remote_mixed_platform` | Emulator and simulator tests in one selection | Two runs, one per platform |
| `mobile_os_version_split` | Emulator tests asking for different Android versions | One run per version, or `--os-version` to force one |
| `mobile_pool_split` | Simulator tests whose iOS versions need different HyperExecute pools | One run per pool, or `--os-version` to force one |
| `mobile_remote_unsupported` | A device target the grid cannot provide | Run it locally, or deselect it |
| `mobile_app_required` | A real-device test has no `app:` | Add `app: <path-to-build \| AppId>` to the file |
| `mobile_app_missing` | A device test names a local build that is not on this machine | Fix the path, or use an `APP…` id |
| `mobile_app_not_uploadable` | The build is not one the cloud takes for that target | `.apk` for emulator, `.zip` of the `.app` for simulator, `.apk` / `.aab` for android, `.ipa` for ios, or an `APP…` id |
| `mobile_app_upload_failed` | Uploading the build from your machine failed | Fix the upload (network, auth), or use an `APP…` id |
| `member_outside_payload` | A test lives outside the dispatched directory | Run from a directory that contains it |
| `gitignored_inputs` | Required recordings are gitignored | Un-ignore them (e.g. `!output-*/`) or commit them |
| `on_grid` | Already running on a HyperExecute grid | `--remote` cannot re-dispatch from inside a job |
| `geolocation_unknown` | *(0.11.0)* LambdaTest has no such location | Pick a code from the list the message gives |
| `geolocation_unsupported` | *(0.11.0)* An emulator or simulator test can't be given a location | Leave those tests out, or drop `--geolocation` |
| `private_device_required` | *(0.11.0)* A test's `app:` is a bundle id and no private device fits it | Check the device, or use a build or an `APP…` id |
| `test_data_missing` | *(0.11.0)* A test needs a value or an environment that doesn't exist | Add it where the message says: [Test data](./test-data.md#the-check-before-a-run) |
| `secret_files_in_upload` | *(0.11.0)* A file that holds secret values would be uploaded with the project | Add `.testmuai/variables/` and `.testmuai/environments/` to `.gitignore` |
| `secret_in_repository_diff` | *(0.11.0)* Your repository's uncommitted or unpushed changes contain a secret's value | Follow the message: take the value out, or commit and push the recording it names |
| `executor_include_absolute` | An [`@executor`](./testmd/executor.md#remote-runs) step's `include:` path is absolute | Use a path inside the project |
| `executor_include_escapes_root` | An `include:` path points outside the project | Move the file into the project |
| `executor_include_missing` | An `include:` path does not exist | Fix the path, or add the file |

Every reason arrives with the offending paths, both in the terminal and as a `remote_error` event for agents.

## What comes back

- **Recordings** — authored members' `output-<stem>/` directories land in your project exactly as a local run would leave them, so the next run (local or remote) replays from cache.
- **Evidence** — one sealed pack for the suite in `.testmuai/evidence/`, published to your project's execution history in Test Manager.
- **Job logs** — the per-member session logs under `~/.testmuai/kaneai/sessions/remote/<job-id>/`, and the full stage logs on the HyperExecute dashboard at the printed job link.
- **Exit code** — the same as a local `testrun`: `0` all passed, `1` a member failed or broke, `2` preflight / auth / usage (nothing dispatched), `3` cancelled.

## When a remote run fails

- **A member failed or broke** (exit `1`): read it like a local failure — `output-<stem>/Result.md` names the failing step and reason, and the evidence pack has the screenshots and logs ([Debugging with a pack](./troubleshooting.md#debugging-a-failed-run-with-its-evidence-pack)).
- **A member is `broken` with no steps** and nothing was published: the grid-side kane-cli refused before launching. Open the job link and read the scenario stage log; for mobile, the usual cause is an `APP…` id that belongs to a different organisation than the account running the job.
- **Nothing was dispatched** (exit `2`): the printed reason is one of the preflight codes above, or `kane-cli plugin doctor remote-execution` shows what is missing (plugin, binary, login).

## In CI

A remote run needs no Chrome, Xcode, or Android Studio on the runner — only Node and the plugin:

```bash
npm install -g @testmuai/kane-cli
kane-cli plugin install remote-execution

# a web suite
kane-cli testrun run --match '^tests/web/' --remote --parallel 4 \
  --username "$LT_USERNAME" --access-key "$LT_ACCESS_KEY"

# a mobile suite
kane-cli testrun run --match '^tests/app/' --remote \
  --device-name "Pixel 7" --os-version 14 \
  --username "$LT_USERNAME" --access-key "$LT_ACCESS_KEY"

# a real-device suite
kane-cli testrun run --match '^tests/devices/' --remote --parallel 2 \
  --username "$LT_USERNAME" --access-key "$LT_ACCESS_KEY"
```

Archive `.testmuai/evidence/*.evidence` as the build artifact. More pipeline shapes: [CI/CD recipes](./cicd.md).

## For agents: NDJSON events

In agent / non-TTY mode a remote run adds typed events around the normal `testrun_*` stream (see [Batch runs](./testrun.md#for-agents-ndjson-events)):

| `type` | Payload | Notes |
|---|---|---|
| `remote_start` | `backend`, `env` | Dispatch begins |
| `remote_device` | `platform`, `slug`, `name`, `os_version`, `avd_id?`, `pool?` | The resolved grid device — emulator and simulator only; web and real-device runs have none |
| `remote_member_device` | `path`, `kind`, `platform`, `name?`, `os_version?`, `name_source`, `os_version_source` | One per device member, before dispatch. `kind` is `emulator`, `simulator`, or `real-device`. Sources are `flag`, `file`, `config` (your saved device), `default`, or `hub` (left for the hub to pick; that half has no value) |
| `remote_device_hint` | `reason`, `detail` | `device_name_ignored` (emulator only — a local AVD name was dropped), `catalog_stale`, `saved_device_unavailable` (your saved device isn't on the grid), or `real_device_list_unavailable` (devices not checked before dispatch) |
| `remote_app` | `path`, `app_id`, `source` | One per distinct local build uploaded from your machine — mobile only. `source` is `uploaded`, `cache` (already uploaded by this machine) or `dry-run` (`app_id` empty, nothing sent) |
| `remote_dispatched` | `job_id`, `job_url` | The HyperExecute job exists; the link opens the dashboard |
| `remote_error` | `code`, `detail` | Remote preflight refused the selection (codes above); followed by `testrun_done` and exit `2` |
| `remote_exec_sync`, `remote_coverage` | `status`, `reason`, `detail?` | Informational — assurance graph sync and coverage, skipped when the project has no `.context` store |
| `remote_done` | `status`, `exit`, `job_id`, `sessions_path` | Terminal for the remote wrapper; follows `testrun_done` |

`testrun_summary` also carries a `remote` object (`backend`, `jobId`, `jobUrl`, `sessionsPath`).

## Next steps

- [Batch runs with testrun](./testrun.md) — selection, preflight, flags, exit codes.
- [Mobile testing](./mobile/overview.md) — local setup on macOS Apple Silicon, or skip it with `--remote`.
- [Real devices](./mobile/real-device.md) — real Android and iOS devices, plans, live view, limits.
- [Writing test.md files](./testmd/overview.md#mobile-target) — `target:`, `app:`, `device_name:`, `os_version:`.
- [Evidence packs](./evidence.md) — what comes back and how to view it.
- [CI/CD recipes](./cicd.md) — pipeline patterns, including runners with no Chrome.

### Remote behavior still requiring verification

The audited dispatch does not forward `--bug-detection` to member commands and does not map `--on-failure` into the job template. Do not rely on these flags for remote bug-detection or fail-fast behavior until implementation owners confirm or fix the mapping. `--name` is suite metadata, not a forwarded member flag.

For dispatched runs, read through `remote_done` and process exit after `testrun_done`; retain the remote status and session-log path. Preflight refusal and dry-run may terminate without `remote_done`.
