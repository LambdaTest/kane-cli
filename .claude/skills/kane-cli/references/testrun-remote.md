<!-- Read this before `kane-cli testrun run … --remote` (a suite on the HyperExecute grid) or --geolocation (tests from another country). Selection, flags, local events and the result card are in testrun.md. -->

# A suite on the cloud grid

## Remote: the suite as one HyperExecute job (`--remote`)

`kane-cli testrun run <selection> --remote --agent` ships the cwd as the job payload, provisions a grid runtime on HyperExecute — a **macOS runner** with a **virtual Android emulator or iOS simulator** for mobile members, a **Linux runner** for real-device members (it drives a real device in the TestMu AI cloud) and, *0.10.18+*, for web members too (each opens a LambdaTest grid browser and can reach `localhost` through an `--env ht-prod` LT tunnel, `references/tunnel.md`; earlier releases run web members on Chrome on a macOS runner) — runs every member there as its own headless `testmd run`, and brings the recordings (`output-<stem>/`) and the sealed evidence pack back into the project. It works **from any machine** with nothing local but Node and the plugin (no Chrome needed); the account needs a HyperExecute plan with macOS runners and the plugin (`kane-cli plugin install remote-execution`; check with `kane-cli plugin doctor remote-execution`). Auth is a LambdaTest username + access key — an OAuth profile is exchanged automatically. Not the same as `--ws-endpoint`, which attaches a remote browser to a run that still executes locally.

```bash
kane-cli testrun run --tags smoke --remote --dry-run --agent                            # web suite: validate, dispatch nothing
kane-cli testrun run --match '^tests/app/' --remote --device-name "Pixel 7" --os-version 14 --agent   # Android suite on the grid
kane-cli testrun run --match '^tests/ios/' --remote --device-name "iPhone 15" --os-version 17.5 --agent   # iOS suite on the grid
```

- **Always `--dry-run` first.** It runs the normal preflight plus the **remote preflight** and resolves the device against the grid catalog (`kane-cli devices list --target emulator|simulator --remote --agent`) without creating a job.
- **`--parallel N`** becomes the job's concurrency for web and device suites alike (members auto-split across N grid tasks; a device task gets its own VM and device). **Web suites**: `--headless` is unnecessary (always headless on the grid); there is no `remote_device` event. Overhead is ~15 s of setup plus the tests' own time; a mobile job adds a minute or more for device boot.
- **One job = one runtime.** A selection that mixes web and device members, emulator and simulator members, or emulator members on several Android versions is refused with a split suggestion (`--match`/`--tags`). Simulator members may differ in iOS version as long as they land on one HyperExecute pool (`mobile_pool_split` otherwise).
- **Mobile app on the grid**: a member's local build (`.apk` for emulator, `.zip` for simulator, anywhere on disk) is uploaded from the laptop at preflight and handed to the grid as `--app <id>` (one `remote_app` event per distinct build); an `APP…` id is used as-is. Nothing has to be inside the project or un-gitignored; `--dry-run` uploads nothing. Details and the preflight codes: `references/mobile.md` §Remote.
- Grid member flags include `--author` and `--no-adaptive-heal`. `--name` labels suite metadata.
- The dispatch writes `.hyperexecute/`, `hyperexecute-cli.log`, and `.updatedhyperexecute.yaml` into the cwd — suggest gitignoring them; they are not inputs.

Remote preflight refusals arrive as one `remote_error` per reason (then `testrun_done` failed, exit 2):

| `code` | Meaning | Fix to suggest |
|---|---|---|
| `mobile_remote_mixed` | more than one kind in one selection: web, emulator/simulator, real-device | one run per kind |
| `mobile_app_required` | a real-device member has no `app:` | add `app:` to the file (testrun has no `--app`) |
| `mobile_remote_mixed_platform` | emulator + simulator members | one run per platform |
| `mobile_os_version_split` | emulator members on different Android versions | one run per version, or `--os-version` |
| `mobile_pool_split` | simulator members whose iOS versions need different HyperExecute pools | one run per pool, or `--os-version` |
| `mobile_remote_unsupported` | a device target the grid can't provide | run locally or deselect |
| `mobile_app_missing` | a member's local build is not on this machine | fix the path, or use an `APP…` id |
| `mobile_app_not_uploadable` | the build is not one the cloud takes for that target | `.apk` for emulator, `.zip` of the `.app` for simulator, `.apk`/`.aab` for android, `.ipa` for ios, or an `APP…` id |
| `mobile_app_upload_failed` | the laptop-side upload failed | fix the upload (network/auth), or use an `APP…` id |
| `member_outside_payload` | a member outside the dispatched cwd | run from a directory that contains it |
| `gitignored_inputs` | recordings gitignored | un-ignore (`!output-*/`) or commit |
| `on_grid` | already on a HyperExecute grid | drop `--remote` |
| `test_data_missing` | *(0.11.0)* a value or environment a member needs doesn't exist (`missing[]`) | `references/test-data.md` |
| `secret_files_in_upload` | *(0.11.0)* a file with secret values would be uploaded | add `.testmuai/variables/` and `.testmuai/environments/` to `.gitignore`, after asking |
| `secret_in_repository_diff` | *(0.11.0)* uncommitted or unpushed changes hold a secret's value | `detail` names each file and what to do. A value already in the history means the person should change that secret |
| `geolocation_unknown` / `geolocation_unsupported` | *(0.11.0)* no such location / a member that can't be given one | another code, or leave those members out |
| `private_device_required` | *(0.11.0)* `app:` is a bundle id and no private device fits it | `references/mobile.md` §Real devices |
| `invalid_plan` / `project_authority_conflict` | normal preflight failed / project mismatch with the configured one | fix the plan / `kane-cli config project` |

## Events the grid adds

With `--remote`, the stream is wrapped in typed `remote_*` events (all on stdout):

| `type` | Payload | Notes |
|---|---|---|
| `remote_start` | `backend`, `log_path`; ignore any other field | Dispatch begins. `log_path` is the grid client's own log on this machine, useful when a dispatch fails before a job exists |
| `remote_device` | `platform`, `slug`, `name`, `os_version`, `avd_id?`, `pool?` | The resolved grid device (emulator/simulator only). Present it as the device line. |
| `remote_member_device` | `path`, `kind: emulator\|simulator\|real-device`, `platform`, `name?`, `os_version?`, `name_source`, `os_version_source` | One per device member before dispatch. Sources: `flag`, `file`, `config` (saved device), `default`, `hub` (that half left to the hub, no value). Present as one device line per member. |
| `remote_device_hint` | `reason: device_name_ignored\|catalog_stale\|saved_device_unavailable\|real_device_list_unavailable`, `detail` | Informational; `device_name_ignored` is emulator-only; `real_device_list_unavailable` = devices dispatched unchecked |
| `remote_app` | `path`, `app_id`, `source: uploaded\|cache\|dry-run` | One per distinct local build uploaded from the laptop (mobile); `app_id` is empty on a dry run |
| `remote_dispatched` | `job_id`, `job_url` | The HyperExecute job exists — give the user `job_url` |
| member events on remote | `testrun_start`, then a start and end event per test, each with `post_hoc: true` | The grid reports per-test detail **after the job ends**, in plan order, just before `testrun_summary`. Their `ts` is the grid's own time. Same fields as local, including `log_path` and `failure`. `testrun_progress` is not emitted on remote. `remote_dispatched` arrives as soon as the job exists, not at the end |
| `remote_error` | `code`, `detail`, `remedy?`, `support_id?` | Remote preflight refused (table above), or a designed test can't run on its case (`references/shared-runs.md`); expect `testrun_done` failed + exit 2. `code: "internal_error"` is a crash of the remote run itself: `testrun_done` and `remote_done` failed, exit 1. *(0.10.3+)* `code: "tunnel_refused"` comes after the job, when `--tunnel`/`--tunnel-name` was passed and HyperExecute or the device hub refused the LT tunnel; `detail` lists what to check (`references/mobile.md` §A private or local backend) |
| `remote_import_tape`, `remote_exec_sync`, `remote_coverage` | `status`, `reason`, `detail?` | Informational; sync/coverage are `skipped` when the project has no `.context` store |
| `remote_done` | `status`, `exit`, `job_id`, `sessions_path` | Follows `testrun_done`; `sessions_path` holds the members' grid session logs |

`testrun_summary` additionally carries `remote: {backend, jobId, jobUrl, sessionsPath}`. A member `status: "broken"` with `execution: null` and `upload: "skipped"` means the grid-side kane-cli refused before launching — send the user to `job_url` for the scenario log and check that the app id belongs to this account (`kane-cli apps list --target <kind> --agent`).

### Remote flags that don't reach the tests

On `--remote`, `--bug-detection` and `--on-failure` don't reach the tests on the grid: don't rely on them there. For
dispatched runs, read through `remote_done` and the process exit after `testrun_done`, and keep the remote status and
the session-log path. A preflight refusal or a dry run can end without `remote_done`.

## From another country (`--geolocation`, 0.11.0+)

`--geolocation <code>` sends the tests' traffic through a country (`US`, `DE`) or a place in one (`US/AL`); any case. Codes: `https://api.lambdatest.com/api/v1/geolocation`. Use it when the person asks how something looks or behaves from a country, and ask which one if they didn't say.

- Works on real devices (`testmd run`, `testrun run`, with or without `--remote`) and on web tests **only with `--remote`**. Not on `kane-cli run`, a local Chrome, an emulator or a simulator: those are refused, never run from the wrong place.
- Not with a tunnel. With a saved tunnel add `--no-tunnel`.
- It isn't saved anywhere: no config setting, no `_test.md` key. Pass it on every run.
- It doesn't move a phone's GPS, and a site decides the country from its own IP database, so one may still disagree. Say so instead of calling it a bug.
- Refusals: `GEOLOCATION_UNSUPPORTED` locally; `geolocation_unknown` / `geolocation_unsupported` as `remote_error`. Exit `2`.
