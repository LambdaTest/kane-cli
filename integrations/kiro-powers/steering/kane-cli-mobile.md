# Kane CLI: mobile steering (driving a native app or a website on a real or virtual device)

Load this file when the user wants a `kane-cli run` (or a saved `_test.md`) to drive a **native mobile app**, or a **website in the device's own browser**, on a real Android or iOS device in the TestMu AI cloud, or on a virtual Android or iOS device, instead of the desktop browser. For ordinary web work, stay on the **`kane-cli-run`** steering file. Desktop (the browser) is the **default** target and is unaffected by everything here.

The single rule that scopes this file: **mobile is opt-in.** A run with no `--target` still drives Chrome exactly as before. Only reach for this file once the user asks to test a native app, or a website on a phone.

---

# Availability (check first)

| Where the device runs | Host | Commands |
|---|---|---|
| **Real device** — a real Android/iOS device in the TestMu AI cloud | **Any machine**, no mobile tooling; only `kane-cli login` (`--remote` also needs the remote-execution plugin and a HyperExecute plan). Needs **KaneAI Max** or **KaneAI credits + Real Device Plus Automation Cloud** (see "Real devices" below) | `kane-cli run --target android\|ios`, `kane-cli testmd run`, `kane-cli testrun run` (local or `--remote`) |
| **Local** — a simulator/emulator on this machine | **macOS on Apple Silicon (arm64) only.** Not Intel Macs, Linux, or Windows | `kane-cli run --target …`, `kane-cli testmd run`, `kane-cli testrun run` |
| **Cloud grid** — a virtual device on a LambdaTest HyperExecute macOS host | **Any machine**; no Xcode or Android Studio needed. The account needs a HyperExecute plan with macOS runners | `kane-cli testrun run <paths> --remote --device-name "<grid device>" --os-version <v> < /dev/null` — see "Running a mobile suite on the cloud grid" below |

- **Desktop stays the default.** The `--target` flag is what selects mobile. Leave it off and every run drives the browser, unchanged.
- If the user is not on a mac-arm64 machine, local emulator/simulator is not an option — **offer a real device** (`--target android|ios`, plan permitting) or **the grid**: save the objective as a `_test.md` (`target: emulator|simulator` + `app:`) and run it with `--remote`. Do not tell them mobile is unavailable.

---

# The five targets

`--target` picks what the run drives:

| Target | Drives | Notes |
|---|---|---|
| `desktop` | The browser (Chrome) | **Default.** Everything in the `kane-cli-run` steering file applies unchanged. |
| `emulator` | A virtual **Android** device | Runs an Android app you provide, or a website in Chrome. |
| `simulator` | A virtual **iOS** device | Runs an iOS app you provide, or a website in Safari. |
| `android` | A **real Android** device in the TestMu AI cloud | Any machine. See "Real devices". |
| `ios` | A **real iOS** device in the TestMu AI cloud | Any machine. See "Real devices". |

`emulator` = virtual Android, `simulator` = virtual iOS, `android` / `ios` = real devices. A mobile run opens either an **app** (`--app`) or a **website in the device's browser** (`--browser`, see "Mobile web" below). WebViews inside an app are handled normally.

---

# Selecting a target on `run`

```bash
kane-cli run "<objective>" --agent --target emulator  --app ./builds/app-debug.apk
kane-cli run "<objective>" --agent --target simulator --app ./builds/MyApp.zip
kane-cli run "<objective>" --agent --target simulator --app APP123456
```

| Flag | Purpose |
|---|---|
| `--target desktop\|emulator\|simulator\|android\|ios` | Pick the target. Default is the saved session target, else `desktop`. |
| `--device-name <name>` | Which device, as `kane-cli devices list --target emulator\|simulator` prints it. Needs `--os-version` on an emulator/simulator (on a real device it stands alone). In a TTY, omitting it opens a one-time picker whose answer is saved; in `--agent`/non-TTY runs a device must already be set (flags, `config set-device-name` + `set-os-version`, or the file's `device_name:`/`os_version:`) or the run exits 2 naming the fix. |
| `--os-version <version>` | The device's OS version (`14`, `17.5`). Alone = any device on that version. |
| `--app <path\|APPid>` | The app under test. **Required for every native app run** (see below). |
| `--browser chrome\|safari` | Test a website in the device's browser instead of an app (see "Mobile web"). Not together with `--app`. |

On **desktop**, the device flags and `--app` are ignored (they only apply to mobile targets).

Persist defaults so you don't repeat the flags each run:

```bash
kane-cli config set-target desktop|emulator|simulator|android|ios
kane-cli config set-device-name "<name>"
kane-cli config set-os-version <version>
kane-cli config set-app    <path|APPid>
```

In the interactive TUI, `/mobile` and `/desktop` switch the surface and `/doctor` runs readiness checks. (`config set-mode action|testing` is an **unrelated** axis: it controls auth-wall behavior, not the target.)

---

# Mobile web: a website in the device's browser

When the user wants a **website** tested on a phone, name the browser instead of an app. Nothing is installed and no build is needed:

```bash
kane-cli run "<objective>" --agent --target emulator --browser chrome --url https://example.com    # Chrome, virtual Android
kane-cli run "<objective>" --agent --target simulator --browser safari --url https://example.com   # Safari, virtual iOS
kane-cli run "<objective>" --agent --target android --browser chrome --url https://example.com     # Chrome, real Android
kane-cli run "<objective>" --agent --target ios --browser safari --url https://example.com         # Safari, real iPhone
```

- **Browser by platform:** `chrome` on `emulator` / `android`, `safari` on `simulator` / `ios`. Any other pair exits 2.
- **An app or a browser, never both:** `--app` with `--browser` exits 2.
- **Start page:** pass `--url`, or name the site in the objective.
- **Saved test:** `browser: chrome` (or `safari`) in place of `app:`, plus `url:`. It runs with `testmd run` and `testrun run`, local or `--remote`.
- **Saved default:** `kane-cli config set-browser chrome|safari` (after `config set-target`). It replaces the saved app.
- **Emulator:** the AVD's image must include Chrome. On `Chrome is not installed (or is disabled) on …`, have the user create an AVD from an image with Google Play.
- **Not on mobile:** JavaScript steps. They run on desktop web only.
- "Test my site on mobile" means this. A narrow desktop window is not a phone; use it only if the user asks for it.

---

# The app under test: required for a native app, and its formats

A browser run navigates to a URL. A mobile run drives an **app**. Every mobile run needs one, supplied one of two ways:

1. **A local build** passed to `--app` (or `app:` in a `_test.md`):
   - Android (`emulator`): a `.apk`
   - iOS (`simulator`): a `.zip`
   - Real Android (`android`): a `.apk` or `.aab`
   - Real iOS (`ios`): a `.ipa`
2. **An uploaded app id** from a previous upload: the literal `APP` followed by **6 or more digits** (e.g. `APP123456`).

kane-cli installs that app on the device and runs the objective against it. `kane-cli apps list --target emulator|simulator|android|ios --agent` lists the account's uploads (the `app_id` field is what `--app`/`app:` take). There is no upload subcommand: any run with a local build — local or `--remote` — uploads it (once per build; a per-machine cache skips a build the account already has) and prints the `APP…` id. Uploads belong to an organisation; `apps list` for the active profile is the authority.

**Not accepted:** a package / bundle id (e.g. `com.example.app`), a `.ipa` on a simulator (it is a device build — use `--target ios`), or a `.app` bundle. There is **no default app**: a mobile run without a valid build or `APP…` id cannot start.

---

# One-time setup

Two halves, and kane-cli owns the second:

1. **You provide the virtual device** (one-time, per platform):
   - **iOS:** install the full **Xcode** app (version **16 or newer**). It bundles the iOS Simulator.
   - **Android:** install **Android Studio** (or the command-line SDK) and create one AVD from an **`arm64-v8a`** system image. x86 / x86_64 images do not run natively on Apple Silicon.
   - Set up only the platform(s) you intend to test.
2. **kane-cli installs the test tooling it manages and drives the device.** Sign in, then install:

   ```bash
   kane-cli login
   kane-cli doctor --target emulator --install     # or --target simulator
   ```

   From then on kane-cli discovers the device, boots it, installs your app, and runs the test. **You do not boot the simulator or emulator by hand.** None of this is needed for `--remote` runs.

## `kane-cli doctor` and `kane-cli devices list`: readiness

`kane-cli doctor --target emulator|simulator` (the target is required) prints one line per required check, each failing row carrying its fix. Run it first when a local mobile run fails with a setup-looking error.

| Command | Effect |
|---|---|
| `kane-cli doctor --target <kind>` | Readiness checks for that toolchain. |
| `kane-cli doctor --target <kind> --install` | Install or repair the test tooling kane-cli manages (the one-time step above). |
| `kane-cli devices list --target <kind> --agent` | The devices on this machine (name + OS version — the `--device-name`/`--os-version` vocabulary). |
| `kane-cli devices list --target <kind> --remote --agent` | The devices the cloud grid can provision. `--os-version <v>` filters. |
| `kane-cli plugin doctor remote-execution` | Readiness for `--remote`. |

---

# Committing a mobile test (`_test.md`)

A `_test.md` selects its surface through the **`target:`** frontmatter key — **one scalar**, sharing the `--target` vocabulary:

- `chrome`, `cdp`, or `ws` is a **browser** transport: the desktop path, used by every existing test.
- `emulator` (Android) or `simulator` (iOS) is **mobile**, with the app as its own root key:

  ```yaml
  ---
  target: emulator               # emulator | simulator (virtual) · android | ios (real device)
  app: ./builds/app-debug.apk    # a build (.apk / .zip) or an APP… id, never a package id
  device_name: Pixel 7           # optional per-test default (local list or grid catalog vocabulary)
  os_version: "14"               # optional; --device-name / --os-version override both
  no_reset: false                # optional
  ---
  ```

  `app:` follows the same rule as `--app` and is **required** with a mobile target unless the file sets `browser: chrome|safari` for a website — and refused with a browser target; `no_reset:`, `device_name:` and `os_version:` pair with a mobile target the same way. The platform never appears in the file: `emulator`/`android` are Android, `simulator`/`ios` are iOS. `no_reset:` is refused with `android`/`ios`. The nested form (`target: {platform, app}`) is not accepted — the parser refuses it and spells out this flat shape.

Author it once, then replay from cache. Everything else about the `_test.md` format is unchanged. Load the **`kane-cli-testmd`** steering file. Run a mobile test with `kane-cli testmd run <path> --agent`.

**Mobile members in `kane-cli testrun`.** A mobile `_test.md` is a normal batch member (0.8.7+). Locally (mac-arm64 with the setup above): `kane-cli testrun run <paths> --device-name "<name>" --os-version <v> < /dev/null`. On the cloud grid, from any machine: add `--remote` (next section). Load the **`kane-cli-testrun`** steering file for the flags, events, and rollup.

---

# Running a mobile suite on the cloud grid (`testrun run --remote`)

One command turns a mobile suite into a LambdaTest HyperExecute job on a macOS host that boots the emulator/simulator, installs the app, runs the members, and returns the recordings (`output-<stem>/`) and the sealed evidence pack to the project. The user's machine needs **no** Xcode, Android Studio, or Chrome. Requirements: a HyperExecute plan with macOS runners, `kane-cli plugin install remote-execution`, and a LambdaTest username + access key (an OAuth profile is exchanged automatically).

```bash
kane-cli plugin install remote-execution                                    # once; `kane-cli plugin doctor remote-execution` checks it
kane-cli devices list --target emulator --remote --agent                    # grid catalog: name + os_versions per row
kane-cli testrun run --match '^tests/app/' --remote --device-name "Pixel 7" --os-version 14 --dry-run < /dev/null   # validate + resolve device, no job
kane-cli testrun run --match '^tests/app/' --remote --device-name "Pixel 7" --os-version 14 < /dev/null
kane-cli testrun run --match '^tests/ios/' --remote --device-name "iPhone 15" --os-version 17.5 < /dev/null
```

**Always `--dry-run` first** — it runs the remote preflight and resolves the device against the catalog at no cost. Allow several minutes for the real run.

Rules that differ from a local run (a violation is a `remote_error` before dispatch, exit 2, with the offending paths and the fix):

| Rule | Detail | Preflight code |
|---|---|---|
| **Device comes from the grid catalog** | `--device-name` must match a `devices list … --remote` row; `--os-version` alone = any device on that version; the file's `device_name:`/`os_version:` are the fallback; neither → a catalog default, reported in the `remote_device` event. **Emulator**: one device for the whole job; a local AVD name in a file is ignored (`remote_device_hint`, `device_name_ignored`). **Simulator**: each member binds its own `device_name:`/`os_version:` inside its task's VM (validated against the catalog); the flags, when passed, apply to every member. | — |
| **One job = one platform, one pool** | Split emulator vs simulator and web vs device into separate runs (`--match`/`--tags`). Emulator members must agree on one Android version, or force one with `--os-version`. Simulator members may differ in iOS version as long as their iOS majors map to one HyperExecute pool (the catalog decides; today 17 and 18 share one, 26 is another) — otherwise split, or `--os-version`. | `mobile_remote_mixed_platform`, `mobile_remote_mixed`, `mobile_os_version_split`, `mobile_pool_split` |
| **App** | A local build anywhere on disk — `.apk` for an emulator, `.zip` of the `.app` for a simulator — is **uploaded from the laptop at preflight** (once per distinct file; per-machine cache) and handed to the grid as `--app <id>`; it never rides the payload, so it may be gitignored or outside the project. An `APP…` id is used as-is. Each member gets its own id, so members naming different builds may share a run. A `.ipa` is refused for emulator/simulator members (use `target: ios`). `--dry-run` uploads nothing. | `mobile_app_missing`, `mobile_app_not_uploadable`, `mobile_app_upload_failed` |
| **Payload** | Members must live under the cwd being dispatched; recordings must not be gitignored (`!output-*/`). Builds are not payload. | `member_outside_payload`, `gitignored_inputs` |

Present after `testrun_done`/`remote_done`: the suite rollup, the device line (`remote_device` name + OS; for simulators the pool and each member's own pair), each uploaded build (`remote_app` path → `app_id`), and the job link (`remote_dispatched.job_url`). A member `broken` with zero steps means the grid-side run refused before launching — check the app id's environment and the scenario log at the job link.

---

# Real devices (`--target android|ios`)

A real Android or iOS device in the TestMu AI cloud, driven from **any machine** (macOS, Linux, Windows) with no Xcode, Android Studio, or `doctor --install`. kane-cli asks the TestMu AI device hub for a device, installs the app, and drives it. Requires kane-cli 0.9.0 or later (check `kane-cli --version`).

## Plan requirements (read before the first real-device run)

The account needs one of these ([pricing](https://www.testmuai.com/pricing/)):

| Plan | Real devices |
|---|---|
| **KaneAI Max** | **One** real device: one real-device session at a time. |
| **KaneAI credits + Real Device Plus Automation Cloud** | As many at once as the automation plan's parallel tests. Credits are account-wide, so credits from any KaneAI plan qualify. |

A session beyond the plan's devices **queues for up to 15 minutes**; if a device frees up it runs, otherwise the run fails with `failed to open the mobile hub session: <reason>`. An account with neither plan fails the same way.

How to act on it:

- **Before suggesting a real-device run**, if the user hasn't said which plan they have, mention the requirement once in a sentence. Do not block on it or quiz them.
- **On `failed to open the mobile hub session: …`**: stop. Do not retry. Show the hub's reason and tell the user a real-device run needs KaneAI Max or KaneAI credits + Real Device Plus Automation Cloud, and that a session over the plan's devices queues for up to 15 minutes before failing. Link the pricing page.
- **On KaneAI Max (one device)**: never pass `--parallel` above 1 for real-device members, and never start a second real-device run while one is open (including a TUI session the user left open) — the second one just queues and can fail after 15 minutes.
- **On Real Device Plus Automation Cloud**: `--parallel N` is fine up to the plan's parallel tests.

## Running

```bash
kane-cli devices list --target android --remote --agent        # real devices; no login needed. Add --os-version <v> to filter
kane-cli apps list --target android --agent                    # your real-device uploads (app_id)
kane-cli run "<objective>" --agent --target android --app ./builds/app-release.apk
kane-cli run "<objective>" --agent --target ios --device-name "iPhone 15" --app APP1234567
kane-cli testmd run tests/login_test.md --agent --target android   # override the file's target
```

- **Device choice:** `--device-name` and `--os-version` each stand alone; with neither the hub picks any free device. A name the list carries exactly is that device; otherwise it is a case-insensitive regex (`Pixel.*`). Versions match by major (`17.5` → any 17). Precedence per half: flag > saved config / file > the hub picks. kane-cli checks the pair against the device list first; if the list can't be read it warns and runs anyway.
- **App:** required. `android` takes `.apk` / `.aab`, `ios` takes `.ipa`, or an `APP…` id. A local build is uploaded once (per-machine cache). In `--agent`/non-TTY mode a missing app exits 2 with the fix. Every session is a fresh install.
- **Confirm the device from the output**, since agent runs get no live view: stderr prints `Connecting to a real Android device…` then `Running on: Real device · <name> · Android <ver> · App <APP id>`, and the evidence pack's environment records the allocated `device`. Report that name to the user, not the pattern you asked for.
- **Live view:** at a terminal (TUI, or `run`/`testmd run` in a TTY) a view-only Chrome window shows the device. Never for `--agent`/non-TTY runs, and its address is never printed — don't promise the user a link. `--no-stream` or `config set-device-stream off` turns it off.
- **Settings:** `config set-auto-grant-permissions on|off` (Android) and `config set-auto-accept-alerts on|off` (iOS) change the value for the **saved** target, default on; real and virtual devices keep separate values, so `config set-target android|ios` first.
- **`_test.md`:** `target: android|ios`, `app:` (required, or `browser:` for a website), optional `device_name:` (name or pattern) and `os_version:`. `no_reset:` is refused.
- **testrun:** real-device members run locally from any host, each with its own session, so `--parallel` is allowed (plan permitting). `--remote` makes a HyperExecute job on **Linux** runners; per member flag > file > hub, printed as a `Devices:` block and one `remote_member_device` event each. Android and iOS real devices can share a job; mixing with web or emulator/simulator members is `mobile_remote_mixed`. No `--app` on testrun (each file's `app:`; missing = `mobile_app_required`), and `--device-slug` is refused.

## A private or local backend (LT tunnel)

When the app's backend is on `localhost` or a private network, the cloud device or browser reaches it through a LambdaTest tunnel (LT) the user runs on their own machine, with `--tunnel` / `--tunnel-name <name>` on `run`, `testmd run`, `testrun run` (local and `--remote`) or `explore run`. kane-cli never starts the tunnel, and you never handle the user's key: ask them to start it in their own terminal.

**Where the run happens decides the `--env`.** From this machine: LT with **no `--env`**. On HyperExecute (`--remote`, explorations): LT with **`--env ht-prod`**.

| What runs | From this machine | On HyperExecute (`--remote`) |
|---|---|---|
| Real device (`--target android\|ios`) | LT, no `--env` | LT `--env ht-prod` |
| Web (Chrome) | not needed: the local Chrome reaches the machine (the flag only warns) | LT `--env ht-prod` |
| Emulator / simulator | not needed: the device runs on the Mac | not supported |
| Exploration (`explore run`) | `--local-orchestration --browser remote`: LT `--env ht-prod`; with local Chrome `--tunnel` is refused | LT `--env ht-prod` |

```bash
LT --user "$LT_USERNAME" --key "$LT_ACCESS_KEY" --tunnelName <name>                 # from this machine
LT --user "$LT_USERNAME" --key "$LT_ACCESS_KEY" --env ht-prod --tunnelName <name>   # --remote / exploration
```

```bash
kane-cli run "<objective>" --agent --target android --app ./builds/app-debug.apk --tunnel-name <name>
kane-cli testrun run --match '^tests/devices/' --remote --tunnel-name <name> < /dev/null
kane-cli testrun run --tags smoke --remote --tunnel-name <name> --override-start-url http://localhost:3000 < /dev/null   # a web suite
```

- `--tunnel-name` must match LT's `--tunnelName` and implies `--tunnel`; `--tunnel` alone takes the user's one running tunnel. stderr confirms it: `Connecting to a real Android device through LT tunnel <name>…`.
- On `testrun`, every real-device member uses it, and on `--remote` every web member too. On `--remote` with a name, HyperExecute checks the tunnel before the job starts; a refused tunnel is `remote_error` `tunnel_refused`, with the steps in `detail`.
- Ignored on a local `desktop` run (with a warning), and on `emulator` and `simulator`. On `--remote` and `explore run` pass it on every run; `config set-tunnel` saves it for real devices run from this machine only. The tunnel and the user's machine must stay up until the run ends.

## Limits

- **No adaptive heal**: a replay step that fails fails the test (`note: adaptive heal is off on real devices…`). Don't suggest heal retries on a real device; re-author with `--author` instead.
- No `no_reset`. The hub drops an idle session; in the TUI the next objective reopens it. A device or app change mid-TUI-session needs `/new`.

## Errors and fixes

| Message | Fix |
|---|---|
| `failed to open the mobile hub session: <reason>` | Plan or concurrency — see "Plan requirements" above. Don't retry. |
| `a real-device run needs your TestMu AI username and access key, and none were found.` | `kane-cli login`, or `--username` / `--access-key`. |
| `"X" is not available as a real Android device.` / `no real Android device runs Android 9.` | Pick from `devices list --target android --remote`, or drop the flag and let the hub pick. |
| `no real Android devices are listed right now — try again later.` | Nothing free on the hub for that platform. Tell the user; retry later. |
| `… cannot run on a real iOS device — use an .ipa file, or an iOS app ID …` | Wrong build type for the platform. |
| `no app for this real-device test — add app: …` | Add `app:` to the file or pass `--app`; for a website, `browser:` or `--browser`. |
| `… has to be uploaded before it can run on a real device, but your account's org id was not found.` | `kane-cli login` again, or use an `APP…` id. |
| `error: real devices are not listed from this machine — add --remote` | Add `--remote` to `devices list`. |
| `failed to start: the mobile hub refused the tunnel (hub: either tunnel is not running or disconnected)` | Walk the user through the `next: check that` list: LT running under the same account; one tunnel, or pass `--tunnel-name`; no `--env` for a run from this machine, `--env ht-prod` for `--remote`. |
| `remote_error` `tunnel_refused` | The grid couldn't find the tunnel: restart LT with `--env ht-prod` and the same `--tunnelName`, as the same user. |

---

# What works on mobile

The **same natural-language objective grammar** applies: action verbs, assertions, extractions ("store … as '<name>'"), if/else, chaining, and variables all carry over. A mobile run just drives a device instead of a desktop page. Parsing, `--agent` output, and results presentation are identical to a web run (see the **`kane-cli-run`** steering file).

Checkpoint support depends on platform and app. Native network operations and Android storage/cookie paths for visible Chrome or debuggable WebViews exist in the implementation. Full desktop DevTools parity, general native DOM support and equivalent iOS support are not established; verify the specific checkpoint and prerequisites on the intended device.

Write mobile objectives around what the app or page shows and does (open a screen, tap, type, assert visible text or state, store a value). To test a website, pass `--browser`, never `--app`.

In the interactive TUI, `/mobile` (emulator, simulator, or a real Android/iOS device, on any host) and `/desktop` can switch targets before the first dispatch. The target locks after dispatch; use `/new` to start a new session before switching.
