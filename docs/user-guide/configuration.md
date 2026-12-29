# Configuration

kane-cli stores persistent settings at `~/.testmuai/kaneai/tui-config.json`. Most settings are managed through `kane-cli config` subcommands, and many also through interactive pickers in TUI mode.

This page covers the persistent settings stored in `tui-config.json`. Authentication credentials are managed separately under `~/.testmuai/kaneai/profiles/` — see [authentication.md](./authentication.md).

## Viewing settings

Print the current configuration with:

```bash
kane-cli config show
```

The output groups settings under three headings:

```text
Configuration

Auth
  method   oauth | basic (user@example.com) | not configured
  profile  default
  env      prod

Defaults
  url      https://kaneai-playground.lambdatest.io
  model    v16-alpha
  mode     testing
  window   1920x1080
  project  (none)
  folder   (none)

Paths
  chrome   /Users/you/.testmuai/kaneai/chrome-profiles/work
```

Empty fields are shown as `(none)`. The `chrome` path is empty by default, in which case kane-cli launches Chrome with a temporary profile each run.

## Settings reference

Every field in `tui-config.json`:

| Field | Type | Default | Description | How to change |
|-------|------|---------|-------------|---------------|
| `window_size.width` | integer | `1920` | Chrome window width in pixels (800–3840) | `kane-cli config set-window <WxH>` |
| `window_size.height` | integer | `1080` | Chrome window height in pixels (600–2160) | `kane-cli config set-window <WxH>` |
| `chrome_profile_path` | string | `""` | Filesystem path to a Chrome user-data dir. Empty means a fresh, temporary profile is used per run. | `kane-cli config chrome-profile [path]` |
| `default_url` | string \| null | `https://kaneai-playground.lambdatest.io` | Default start URL for a run, used when neither `--url` nor a test.md `url:` key supplies one. The built-in playground value is treated as "unset". See [Default start URL](#default-start-url). | `kane-cli config set-url <url>` |
| `target` | `"desktop"` \| `"emulator"` \| `"simulator"` \| `"android"` \| `"ios"` | `"desktop"` | Default run target. `desktop` runs the Chrome browser (the default); `emulator` and `simulator` run against a virtual Android or iOS device on this machine (macOS Apple Silicon only; other hosts use [`testrun run --remote`](./remote-execution.md)); `android` and `ios` run on a [real device](./mobile/real-device.md) in the TestMu AI cloud from any machine. Changing the target clears the saved device and app. See [Mobile target](#mobile-target). | `kane-cli config set-target <desktop\|emulator\|simulator\|android\|ios>` |
| `device_name` | string \| null | `null` | Default mobile device, by the name `kane-cli devices list --target <kind>` prints. Pairs with `os_version`. When empty, a TTY run prompts once and saves the choice; a non-interactive run needs `--device-name` or this key set. Ignored on the `desktop` target. | `kane-cli config set-device-name <name>` |
| `os_version` | string \| null | `null` | OS version of the default mobile device (`14`, `17.5`). Required alongside `device_name`. | `kane-cli config set-os-version <version>` |
| `app` | string \| null | `null` | Default app under test for mobile runs: a build path (`.apk` / `.zip`) or an uploaded app id. Ignored on the `desktop` target. | `kane-cli config set-app <path\|APPid>` |
| `model` | string | `"v16-alpha"` | Reasoning + vision model used by the agent. | (internal default) |
| `project_id` | string \| null | `null` | TestmuAI TMS project ID for upload | `kane-cli config project [id]` |
| `project_name` | string \| null | `null` | Display name of the selected project (set automatically by the picker) | set by `kane-cli config project` |
| `folder_id` | string \| null | `null` | TestmuAI TMS folder ID for upload | `kane-cli config folder [id]` |
| `folder_name` | string \| null | `null` | Display name of the selected folder (set automatically by the picker) | set by `kane-cli config folder` |
| `mode` | `"action"` \| `"testing"` | `"testing"` | Agent behaviour when the run hits an authentication wall, blocked page, or error page. See below. | `kane-cli config set-mode <action\|testing>` |
| `bug_detection` | `"off"` \| `"stop"` \| `"continue"` | `"off"` | Whether the agent flags suspected product bugs while authoring. See [Bug detection](#bug-detection). | `kane-cli config set-bug-detection <mode>`, or per-run `--bug-detection` |
| `test_inbox` | boolean | `false` | Whether runs get real email addresses that receive mail (`{{inbox.<name>}}`) and can read values from emails. See [Test Inbox](#test-inbox). | `kane-cli config set-test-inbox on\|off` |
| `assertion_failure_mode` | `"stop"` \| `"continue"` | `"stop"` | What a failed assertion does while authoring. `stop` ends the run there; `continue` keeps the check failed and runs the remaining steps. Replay always stops at the first failure. | `kane-cli config set-assertion-failure-mode <stop\|continue>`, or per-run `--assertion-failure-mode` |
| `fast_agent` | boolean | `false` | *(0.10.23)* Use the faster agent for web runs on this machine. See [Fast agent](#fast-agent). | `kane-cli config set-fast-agent <on\|off>` |
| `var_env` | string \| null | `null` | The Test Manager environment that `testmd run` and `testrun run` use by default *(0.11.0)*. `kane-cli run` ignores it. See [Environments](./test-data.md#environments). | `kane-cli config set-var-env <name\|none>`, or per-run `--var-env` |
| `max_local_browsers` | number | `3` | How many Chrome windows [fullscreen](./fullscreen.md#how-many-browsers-at-once) opens at once on this machine, 1 to 9 *(0.11.0)*. | `kane-cli config set-max-local-browsers <n>` |
| `hints_enabled` | boolean | `true` | Show kane-cli's tips *(0.11.0)*. | `kane-cli config set-hints <on\|off>` |
| `code_export.enabled` | boolean | `true` | Whether to generate a code export after the upload pipeline completes (requires a TMS upload). | TUI menu, `kane-cli config set-code-export <on\|off>` *(0.11.0)*, or per-run `--code-export` flag |
| `code_export.language` | `"python"` \| `"javascript"` | `"python"` | Output language for the generated code. | `kane-cli config set-code-export-language <python\|javascript>` *(0.11.0)*, or per-run `--code-language <lang>` |
| `code_export.skip_validation` | boolean | `true` | Skip the post-codegen worker-side validation step. | TUI menu, `kane-cli config set-code-export-validate <on\|off>` *(0.11.0)*, or per-run `--skip-code-validation` / `--no-skip-code-validation` |

## Updating settings

### Window size

The Chrome window is launched at the configured resolution. Update it from the CLI:

```bash
kane-cli config set-window 1280x800
```

The format is `WIDTHxHEIGHT` (lowercase `x` separator). Width must be between 800 and 3840; height must be between 600 and 2160. Invalid values are rejected without changing the saved config.

In TUI mode, the same setting can be edited through an interactive window-size picker that lets you type the width and height, validates the bounds, and previews the new size before saving.

### Default start URL

kane-cli needs a start URL for the first navigation of a run. It resolves one in this order, first match wins:

1. The `--url <url>` flag on `kane-cli run` / `kane-cli testmd run`.
2. (test.md only) the `url:` key in the file's frontmatter.
3. The configured `default_url` — set with `config set-url`.

```bash
kane-cli config set-url https://app.example.com
```

Bare domains are accepted and normalized — `config set-url example.com` stores `https://example.com`. The value is rejected without changing the saved config if it is not a valid URL. The built-in playground value (`https://kaneai-playground.lambdatest.io`) counts as "unset", so a fresh install behaves as if no default were configured. `kane-cli config reset-url` goes back to it.

In TUI mode, set the same value with `/config set-url <url>`, or pick **Default URL** from the interactive `/config` menu.

If none of the three sources supplies a URL, kane-cli falls back to a site named in the objective itself (e.g. "Go to amazon.com and …"). When nothing provides a start URL at all, an interactive terminal asks you for one, while a non-interactive (CI) run fails — pass `--allow-missing-url` to a non-TTY run to proceed from the browser's current page instead. See [running-tests.md](./running-tests.md#run-options).

### TMS project

```bash
kane-cli config project
```

In a TTY, this opens an interactive project picker. The picker fetches the projects available to your active profile, lets you search and arrow-key through them, and saves the chosen `project_id` and `project_name`. Either OAuth or basic-auth credentials are sufficient — you no longer have to also store a username/access-key pair to use the picker.

You can also set a project ID directly without the picker:

```bash
kane-cli config project <project-id>
```

From 0.11.0, the project's exact name works too: `kane-cli config project "Checkout revamp"`.

In a non-interactive shell (CI, pipes), pass an explicit `<project-id>`. To discover the right ID first, use `kane-cli projects list` (see [test-manager-integration.md](./test-manager-integration.md)).

If you don't configure a project at all, kane-cli auto-resolves a sensible default when the first run starts — see "Auto-default on first run" in [test-manager-integration.md](./test-manager-integration.md).

The project set here is your **profile's** project: `kane-cli run` uploads to it, in every folder. A folder linked to a [shared project](./assurance/shared-projects.md) keeps its own project in `.testmuai/assurance.json`, and `kane-cli config project` never changes it. See [Shared projects: a folder's own project](./test-manager-integration.md#shared-projects-a-folders-own-project).

### TMS folder

```bash
kane-cli config folder
```

Opens an interactive folder picker for the currently selected project. Folders are searchable and shown with their hierarchy. The picker writes both `folder_id` and `folder_name`. You must have a project selected first. OAuth and basic-auth profiles are both supported.

To set a folder ID without the picker:

```bash
kane-cli config folder <folder-id>
```

For scripted discovery in non-TTY contexts, use `kane-cli folders list` — see [test-manager-integration.md](./test-manager-integration.md).

### Self-healing for stale IDs

If a previously-configured project or folder later becomes unusable (deleted, renamed, you lost access, or you typed an invalid ID by accident), kane-cli detects the bad ID on the next run, clears it, and auto-resolves a new default instead of letting the run proceed with a dead value and silently failing the upload. To rebind explicitly, run `kane-cli config project` again (or `kane-cli projects list` followed by `kane-cli config project <id>`).

### Mode

```bash
kane-cli config set-mode action
kane-cli config set-mode testing
```

`mode` controls how the agent behaves when a run hits an authentication wall, a blocked page, or an error page:

- **`testing`** (default) — the agent treats those pages as part of the run and continues. Use this when you have set up the test and expect the agent to push through gates that would otherwise stop a real user.
- **`action`** — the agent hard-stops on authentication, blocked, and error pages so you can intervene manually before the run proceeds.

You can override the saved mode for a single run with `--mode <action|testing>` on `kane-cli run`.

### Fast agent

*(0.10.23)* Fast agent, or faster mode, is an opt-in agent for web runs. It plans several steps at once and starts on them while it is still planning, so there are fewer pauses between actions.

```bash
kane-cli config set-fast-agent on
```

In the TUI, use **Config → Fast Agent**. It is off by default while we keep improving it.

- It applies to web runs on your own machine. Mobile runs, `kane-cli explore` and `kane-cli testrun run --remote` keep using the standard agent.
- Pages with several fields gain the most. A flow where every click opens a new page gains less.
- To switch it for one run only, set `V16_FAST_AGENT` to `1` (on) or `0` (off). It wins over the saved setting:

  ```bash
  V16_FAST_AGENT=1 kane-cli run "Go to https://app.example.com/signup, fill the form and verify the welcome page"
  ```

### Mobile target

On macOS Apple Silicon, kane-cli can run against a virtual mobile device on this machine instead of the desktop browser. Four settings persist the default target and how to reach it. They are a **separate axis** from `mode` above: `mode` tunes agent behaviour, while these choose *what device* a run drives.

```bash
kane-cli config set-target emulator            # desktop | emulator | simulator | android | ios
kane-cli config set-device-name "Pixel 7 API 35"   # as `kane-cli devices list --target emulator` prints it
kane-cli config set-os-version 15
kane-cli config set-app ./builds/app-debug.apk
```

- **`target`**: `desktop` (the default) runs Chrome; `emulator` runs a virtual Android device and `simulator` a virtual iOS device; `android` and `ios` run on a real device in the TestMu AI cloud. Existing web runs are unaffected.
- **Real-device settings**: `kane-cli config set-device-stream on|off` turns the real-device live view on or off (default on). `kane-cli config set-auto-grant-permissions on|off` (Android) and `set-auto-accept-alerts on|off` (iOS) change the setting for the saved target, and real and virtual devices keep separate values (default on). See [Real devices](./mobile/real-device.md).
- **`device_name`** + **`os_version`**: the device a mobile run selects, in the vocabulary of `kane-cli devices list --target <kind>`. On an emulator or simulator a name needs a version; a version alone matches any device on it. On a real device either one alone is enough, and with neither the hub picks. When unset, a TTY run prompts once and saves the choice; non-interactive runs need them set (or `--device-name` / `--os-version`).
- **`set-device`** *(0.11.0)*: `kane-cli config set-device "Pixel 7" 14` saves the name and the version in one command. Set the target first. On a real device the version is optional.
- **`set-no-reset`** *(0.11.0)*: `kane-cli config set-no-reset on|off` keeps an app's data between runs on an emulator or simulator.
- **`set-appium-url`** *(0.11.0)*: `kane-cli config set-appium-url <url>|off` uses an Appium server that you run yourself instead of the one kane-cli installs.
- **`app`**: the app under test for a mobile run: a build path (emulator `.apk`, simulator `.zip`, android `.apk`/`.aab`, ios `.ipa`) or an uploaded app id (`APP` followed by six or more digits). Required for every mobile run. On the `desktop` target, the device keys and `app` are ignored.

A run reads these as its defaults; override any of them for a single run with `--target`, `--device-name`, `--os-version`, and `--app`. Setup and the full list of accepted app formats are in [Mobile testing](./mobile/overview.md). These defaults describe *local* devices; a [`testrun run --remote`](./remote-execution.md) run names its device from the grid catalog with the same two flags.

### Bug detection

```bash
kane-cli config set-bug-detection continue
```

`bug_detection` controls whether the agent watches for **product bugs** — not test failures — while it authors steps. When enabled, the agent can flag a suspicious behaviour mid-run (a broken flow, a wrong value, an error where none should be); the suspicion is investigated, and either rejected (the run continues, nothing fails) or confirmed as a product bug:

- **`off`** (default) — no bug detection; behaviour is identical to previous releases.
- **`stop`** — a confirmed product bug fails the step and ends the run.
- **`continue`** — the confirmed bug is recorded (in the run result and the [evidence pack](./evidence.md)) and the run keeps going.

This applies to **authoring** steps only. Replayed steps don't need it: a failed replay is always investigated automatically, regardless of this setting.

Override the saved value for a single run with `--bug-detection <off|stop|continue>` on `kane-cli run`, `kane-cli testmd run`, or `kane-cli testrun run`. The setting appears in the TUI Config screen as **Bug Detection** and in `kane-cli config show` output.

### Test Inbox

```bash
kane-cli config set-test-inbox on
```

`test_inbox` (kane-cli 0.10.20+) turns on [email testing with Test Inbox](./features/test-inbox.md): a step can type `{{inbox.<name>}}` as a real address, and the agent can open the email that arrives and read a value from it. It is **off** by default. With it off, an `{{inbox.<name>}}` step fails with a message naming this command.

The setting appears in the TUI Config screen as **Test Inbox** (a change there applies from the next objective) and in `kane-cli config show` output. It is never used by `kane-cli explore`.

### Code export

The `code_export` block enables and configures generated code output that is produced after a successful TMS upload. Set it from one of:

- **The command line** *(0.11.0)*: `kane-cli config set-code-export on|off`, `set-code-export-language python|javascript` and `set-code-export-validate on|off`.
- **The TUI** — open the config menu, choose Code Export, and toggle the `enabled` and `skip_validation` switches. The TUI writes the change back to `tui-config.json`.
- **Per-run flags** on `kane-cli run`:
  - `--code-export` to enable for this run only.
  - `--code-language <lang>` to pick the output language (`python` or `javascript`; default `python`).
  - `--skip-code-validation` / `--no-skip-code-validation` to control post-codegen worker-side validation.

Code export requires a TMS upload to run, and a configured or auto-defaulted project/folder. Upload is not gated by `mode`: action/testing controls agent behavior. See [test-manager-integration.md](./test-manager-integration.md) for the full upload pipeline.

## Chrome management

### Chrome profile

By default, `chrome_profile_path` is empty and kane-cli launches Chrome with a fresh, temporary user-data directory each run. A clean per-run profile keeps state out of your everyday browser, isolates cookies and storage between runs, and prevents extensions, password autofill, or signed-in sessions from leaking into automation.

When you select a named Chrome profile, kane-cli stores it under `~/.testmuai/kaneai/chrome-profiles/<name>` and reuses that directory across runs. This is useful when a test depends on having a logged-in session, a saved address, or a specific extension installed.

### Choosing a different profile

```bash
kane-cli config chrome-profile
```

In a TTY, this opens an interactive Chrome-profile picker. The picker lists every profile under `~/.testmuai/kaneai/chrome-profiles/` plus a "temporary" entry that clears the path back to empty (per-run fresh profiles). You can also create a new named profile from the picker — kane-cli creates the directory under `~/.testmuai/kaneai/chrome-profiles/<name>` and saves the path.

To set a path directly without the picker:

```bash
kane-cli config chrome-profile /absolute/path/to/profile
```

### Headless mode

To run Chrome without a visible window, pass `--headless` on `kane-cli run`:

```bash
kane-cli run "Verify the home page loads" --headless
```

Headless mode is per-run; there is no persistent setting in `tui-config.json`. It is the right choice for CI and other environments without a display.

### Window size

The Chrome window dimensions used for both headed and headless modes come from the `window_size` setting. See [Window size](#window-size) above to update them.

### Which screen plain `kane-cli` opens

*(0.11.0)* Plain `kane-cli` opens [fullscreen](./fullscreen.md). Set the environment variable `KANE_CLI_UI=classic` to get the prompt it opened before 0.11.0. `kane-cli --tui` opens the classic TUI either way.

### Chrome environment variables

A handful of environment variables control how kane-cli locates and launches Chrome. They are read from the process environment, not from `tui-config.json`, so they are convenient for CI and one-off overrides.

| Variable | Effect |
|----------|--------|
| `KANE_CLI_CHROME_PATH` | Absolute path to the Chrome binary. Use it when Chrome is installed somewhere kane-cli does not search by default. |
| `KANE_CLI_SKIP_BROWSER_DOWNLOAD` | Any truthy value (`1` / `true` / `yes`) bypasses the Chrome-availability startup check; kane-cli then uses whatever `chrome` resolves on `PATH`. Useful in air-gapped or pre-provisioned CI images. |
| `KANE_CLI_CDP_TIMEOUT_MS` | Per-attempt timeout, in milliseconds, for Chrome to become reachable over the DevTools Protocol. Default `30000`. Raise it on slow or cold CI runners. |
| `KANE_CLI_CDP_RETRIES` | Extra Chrome launch attempts after the first when CDP readiness fails. Default `2` (so up to three attempts total); set `0` for a single attempt. Each retry uses a short backoff. |

The CDP timeout and retry settings only affect transient launch failures (Chrome started but did not become reachable in time) — a missing or invalid binary fails immediately without retrying. See [Chrome failed to launch](./troubleshooting.md#chrome-failed-to-launch) for the matching troubleshooting steps.

<a name="context-sync-environment-variables"></a>
## Context sync environment variables *(0.8.14)*

[Sharing the context graph](./assurance/sharing.md) reads a few environment variables — never `tui-config.json`.

| Variable | Effect |
|----------|--------|
| `KANE_SYNC_GIT_TOKEN` | A token for a GitHub location over HTTPS in CI: a repository-scoped personal access token with **Contents read/write**, or a GitHub App installation token. Read at use time, never written to disk or put on a command line. A workflow's own `GITHUB_TOKEN` reaches only that workflow's repository, so a separate context repository needs its own token or an SSH deploy key. |
| `KANE_SYNC_S3_ACCESS_KEY_ID` and `KANE_SYNC_S3_SECRET_ACCESS_KEY` | The access key pair for an S3-compatible location, read at use time; both must be set, and together they win over the saved credential file. Never written to disk — the CI form. |
| `KANE_SYNC_GUARD` | `0` turns off the advisory line a write command prints when a teammate has pushed past this machine (`origin has moved past this machine — run kane-cli context pull origin`, or `this store and origin have diverged — run kane-cli context pull origin --rebase`). The check writes nothing, refuses nothing, and gives up silently after 1.5 seconds. |
| `KANE_SYNC_GIT_TRANSFER_TIMEOUT_SECONDS` | How long one Git transfer (fetch, push) may take, `60` to `3600`. Default 15 minutes. Raise it for a slow link or a very large first fetch. |
| `KANE_SYNC_GIT_HTTP_POST_BUFFER` | Git's HTTP upload buffer in bytes for that command (1 MiB to 512 MiB), for an HTTPS proxy that rejects chunked uploads — `33554432` is 32 MiB. Larger values cost memory; the default is unchanged. |
| `KANE_CONTEXT_GITIGNORE` | `0` stops kane-cli from adding `.context/` to your `.gitignore` when it creates the store inside a git repository. |

Two places on disk belong to sharing and are not touched by a settings reset:

| Path | Holds |
|------|-------|
| `~/.testmuai/kaneai/context-sync/<name>.json` | the saved S3 key pair for the location named `<name>`, readable by you only (mode `0600`). `kane-cli context sync remove <name>` deletes it. The file belongs to the name, not to one store: every store on this machine whose location is called `<name>` reads it, and binding another bucket under that name from any store replaces it — give each bucket its own name. |
| `~/.testmuai/kaneai/context-sync/mirrors/` | kane-cli's own cache of each GitHub location (bare Git objects, no checkout). Safe to delete; the next command fetches again. |

## Resetting settings

There is no `kane-cli config reset` subcommand today. To reset persistent settings to defaults, delete the config file:

```bash
rm ~/.testmuai/kaneai/tui-config.json
```

kane-cli will recreate the file with defaults the next time it writes a setting. This only resets `tui-config.json`. It does **not** affect:

- Authentication credentials under `~/.testmuai/kaneai/profiles/` (use `kane-cli logout` to remove those).
- Session history under `~/.testmuai/kaneai/sessions/`.
- Variables under `~/.testmuai/kaneai/variables/` and `.testmuai/variables/`.
- Chrome profiles under `~/.testmuai/kaneai/chrome-profiles/`.
- Context sync credentials and caches under `~/.testmuai/kaneai/context-sync/` (use `kane-cli context sync remove <name>` to delete a location's keys).

### Assertion and capture controls

- `kane-cli config set-assertion-mode dom|visual`: default `dom`, with vision fallback. Override with `--assertion-mode dom|visual` on `run` or `testmd run`.
- `kane-cli config set-final-validation on|off`: default off. Override with `--final-validation on|off` on `run` or `testmd run`. Controls the synthesized final checkpoint (`cp_final`) independently of action/testing mode; continue writing explicit terminal assertions.
- `kane-cli config set-network-ws on|off` and `set-network-sse on|off`: experimental capture, both off by default. `run` also exposes `--network-ws` and `--network-sse`; SSE capture is Chromium-only. These flags are not registered on `testmd run` or `testrun run`.

Code export is enabled by default; existing saved configuration can override this. The 0.2.11 migration enabled it for migrated profiles. Both Python and JavaScript exports are supported.
