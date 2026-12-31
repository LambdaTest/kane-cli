<!-- Read this for first-time install, auth flows (basic / OAuth / interactive), config commands, full variables precedence chain, global/local context files, making kane-cli the default in a project's CLAUDE.md / AGENTS.md (only when the person asks), the Chrome management notes, and the ~/.testmuai directory layout. Rarely needed once a user is set up. -->

# kane-cli Setup, Variables, and Config Reference

## Install and auth


Before first use, verify installation and auth.

> **Local mobile setup (macOS Apple Silicon)** is separate: install Xcode 16+ (iOS) or Android Studio with one `arm64-v8a` AVD (Android), then `kane-cli login` and `kane-cli doctor --target emulator|simulator --install` (installs kane-cli's managed test tooling); `kane-cli doctor --target <kind>` checks readiness. Not needed for `testrun run --remote`, which runs mobile suites on the cloud grid from any machine (see §Remote execution plugin), nor for **real devices** (`--target android|ios`), which need only `kane-cli login` and a KaneAI Max or KaneAI credits + Real Device Plus Automation Cloud plan. Read `references/mobile.md`.

### Install

```bash
npm install -g @testmuai/kane-cli
```

Node 18+ runs the install. The package brings its own Node, so the `EBADENGINE` warnings npm may print on Node 18 or 20 (0.11.0+) are harmless; `kane-cli requires Node >= 22` means that bundled Node is missing or can't start: reinstall, or install Node 22+.

### Check Auth Status

The preflight script covers this along with credits and settings in one call (`references/ready-check.md`). On its own:

```bash
kane-cli whoami
```

`whoami` prints a box, not JSON, even when piped. Show the person only its header and the `User` row; never the `Token` row.

If this shows "not configured" or errors, run login:

### Login (Basic Auth)

```bash
kane-cli login --username <user> --access-key <key>
```

This creates the default profile with basic auth, auto-selects the KaneAI project, and marks setup complete. Credentials come from the user's TestmuAI dashboard (Settings → Keys).

Optional flag:
- `--profile <name>` — profile name (default: `default`; pass a name to sign in to another profile)

### Login (OAuth)

```bash
kane-cli login --oauth
```

This opens the browser for OAuth consent and waits for the callback. Works in both TTY and non-TTY (agent) mode.

**This is the sign-in you run for the person.** Offer to open the sign-in page, then run the command yourself with a generous timeout: it returns once they finish in the browser. When there is no display (an SSH session, a container), ask them to run `kane-cli login` in their own terminal instead. **Never ask for an access key or password in chat**: it would land in the transcript. The full flow is in `references/ready-check.md` §5.

### No account yet

`kane-cli --help --free-onboarding` (JSON with `--agent`) lists the steps to start without an account and log in to kane-cli. Use it only when the person has no account and wants to try kane-cli; ask them first. Someone with an account signs in with it (above).

### Login (Interactive — TTY only)

In a terminal, run `kane-cli login` with no flags for the interactive wizard (auth method → project picker → folder picker). If the user needs this, ask them to run it directly:

> Please run `! kane-cli login` and complete the sign-in.

### Verify

```bash
kane-cli whoami          # Auth status
kane-cli config show     # Current configuration
```

## Variables — full precedence chain

Variables parameterize objectives with reusable values and secrets. Use `{{key}}` syntax in objectives.

**Format:**
```json
{
  "username": { "value": "alice", "secret": false },
  "password": { "value": "s3cret!", "secret": true }
}
```

`secret: true` masks the value in logs and routes it to TestmuAI's secrets store instead of being synced as plain TMS variables.

**Loading order** (later wins):
1. `~/.testmuai/kaneai/variables/*.json` (global, alphabetical)
2. `{cwd}/.testmuai/variables/*.json` (local project overrides)
3. `--variables-file <path>`
4. `--variables '{...}'` (inline JSON)
5. a saved test's own `variables:` frontmatter (`testmd run`, `testrun run`)
6. a step's own `variables:` (that step only)

A Test Manager dataset row's `${col}` values also win over a pool entry of the same name (pick the row with `--dataset-id <id> --dataset-row <_id>` on `run`, `testmd run` or `testrun run`, or `dataset:` in the test file; a row is named by its `_id`, never by position). When a value you changed in a pool file doesn't reach the test, look for a higher layer that sets the same name.

**Values (0.8.12+):** a string is a value when non-empty; a number is accepted and loaded as its string; a boolean, object or array is not a value. An empty `value` is a declared-but-unfilled key.

**Before a run (0.8.15+):** `run`, `testmd run` and `testrun run` check every `{{name}}` an authored step references before launching anything. A name with no value is a warning (with `--agent`, one `warning` event with `code: "unresolved_variables"`; SKILL.md §3): the run goes ahead and types the name as written unless a step sets it first.

**Environments, parameters and the commands that manage values (0.11.0+):** `references/test-data.md`.

**`assurance.json`:** `kane-cli design tests` writes empty stubs (`{"name":{"value":"","secret":false,"description":"…"}}`) into `{cwd}/.testmuai/variables/assurance.json` for every variable it declares, never a value, and never over a key that already exists in any pool file. Fill those before authoring the designed tests.

**Always parameterize:** credentials, API keys, tokens, environment-specific URLs.
**OK to hardcode:** one-off URLs, static UI text, navigation paths.

## Context files

Context files provide additional instructions to the agent:
- **Global:** `~/.testmuai/kaneai/global-memory.md` — shared across all runs
- **Local:** `.testmuai/context.md` in cwd — project-specific

Override per-run with `--global-context` / `--local-context` flags.

## Make kane-cli the default in a project (CLAUDE.md / AGENTS.md)

The skill only reaches the person who installed it. A short block in the project's own instruction files reaches every agent that opens the project, for every teammate. Those files belong to the person and their team, so this happens **only when the person asks** ("always use kane for E2E here", "set this repo up for kane", "add kane to CLAUDE.md / AGENTS.md"). Never do it during install, a first session, or a ready check, and never add hooks or settings.

**1. Check you are in a project repository.**

```bash
git rev-parse --show-toplevel
```

A path is the repository root: every file below is written there, never in a subfolder. If it fails you are not in a project (a home folder, a scratch folder): say so in one sentence and stop. Never write to a global file (`~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md`): a global line would apply to every project the person has.

**2. Look at what is already there.** At the root, check for `CLAUDE.md` and `AGENTS.md`, and search both for the marker `<!-- kane-cli:start -->`.

| What you find | What you do |
|---|---|
| The marker is in a file | The block is already there. Same text as below: say it is set up and stop. Different text: offer to update it, and ask as in step 3 |
| A file exists, no marker | It is a candidate for the block |
| Neither file exists | Ask which to create. `CLAUDE.md` is read by Claude Code; `AGENTS.md` by Codex, Cursor and most other agents. Recommend the one for the agent you are running in |

**3. Show the block and the files, and ask once**, as the last thing in your turn. The block, word for word:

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

The question, in your own words: "This adds the block above to `<files>` at the root of `<repo name>`. Everyone whose agent opens this repository will see it. Add it?" Without a clear yes, write nothing. If the person asked for one file only, write one file only.

**4. Write only what was approved.** Append the block to the end of each approved file, with one blank line before it, and leave every existing line as it is. To update an existing block, replace only the text between the two markers. Do not stage, commit or push: the change is the person's to review.

**5. Say what changed and how to undo it.** Name the files, say the change is not committed, and say that deleting everything between the two markers removes it. When the person asks you to remove it, delete the block and its markers and leave the rest of the file alone.

## Config commands

```bash
kane-cli config show                          # Show all current settings (includes default_url)
kane-cli config set-window <W>x<H>           # Browser window size (e.g. 1920x1080)
kane-cli config set-url <url>                 # Default start URL (bare domains get https://; used when --url / test.md url: is absent)
kane-cli config set-bug-detection <mode>      # off | stop | continue (default off) — flag product bugs while authoring; per-run --bug-detection overrides
kane-cli config set-test-inbox on|off         # default off (0.10.20+): real email addresses ({{inbox.<name>}}) and email reads; see references/test-inbox.md
kane-cli config set-assertion-failure-mode <stop|continue>   # what a failed assertion does while authoring (default stop); replay always stops
kane-cli config set-var-env <name|none>       # 0.11.0+: the default environment for testmd run / testrun run (references/test-data.md)
kane-cli config set-code-export <on|off>      # 0.11.0+; also set-code-export-language python|javascript, set-code-export-validate on|off
kane-cli config set-max-local-browsers <1-9>  # 0.11.0+: browsers fullscreen opens at once (default 3)
kane-cli config set-device "<name>" <os>      # 0.11.0+: device name and OS version in one command (set-target first)
kane-cli config chrome-profile <path>         # Chrome profile path (or interactive picker in TTY)
kane-cli config project <project-id>          # TMS project ID, or its exact name from 0.11.0 (interactive picker in TTY)
kane-cli config folder <folder-id>            # TMS folder ID (or interactive picker in TTY)
kane-cli config set-fast-agent <on|off>       # (0.10.23+) Faster agent for local web runs (default off)
```

**Fast agent (0.10.23+), also called faster mode:** an opt-in agent that plans several steps at once. It applies to web runs on this machine; mobile, `explore` and `testrun run --remote` keep the standard agent. Pages with several fields gain the most. When the person says web runs are slow, offer it once; it is a saved setting, so change it only after a yes. For a single run, put `V16_FAST_AGENT=1` (or `0`) in front of the command: it wins over the setting.

**Start URL resolution** (first match wins): `--url <url>` flag → (test.md only) `url:` frontmatter → config `default_url`. The built-in playground default counts as "unset". With none of these set, the agent uses a site named in the objective; if nothing supplies a URL, a TTY run asks and a non-TTY run fails — pass `--allow-missing-url` to a non-TTY run to start from the current page instead.

> **Project / folder management — Read `references/test-manager.md`** for the full agent surface: `kane-cli projects list|create` and `kane-cli folders list|create` (with `--search` / `--limit` / `--offset` / `--description`), the NDJSON wire shape for `--agent` callers, and the `project_folder_auto_defaulted` event the run-startup gate emits when nothing is configured.

### Feedback

Submit feedback on a completed test run:
```bash
kane-cli feedback --test-id <id> --feedback-type <positive|negative> --details "..."
```

## Directory structure

```text
~/.testmuai/kaneai/
├── tui-config.json              # Persistent CLI settings
├── config.json                  # Shared auth configuration
├── global-memory.md             # Global agent context
├── chrome-profile/              # Default Chrome user profile
├── profiles/                    # Stored credentials, one folder per profile
│   └── {profile}/
├── sessions/                    # Session history
│   └── {session-id}/
│       ├── session.json         # Metadata, run list, upload status
│       ├── tui.log              # Session event log
│       ├── evidence/            # Sealed evidence pack — the ONLY home of run logs,
│       │                        #   actions, screenshots (see references/evidence.md)
│       └── code-export/         # (when --code-export) generated code files
└── variables/                   # Global variable files
    └── *.json

# Project-local overrides (in cwd):
.testmuai/
├── context.md                   # Project-specific agent context
├── evidence/                    # Sealed evidence packs for saved runs — do NOT commit
│   └── *.evidence
├── variables/
│   └── *.json                   # Project-specific variables
├── environments/<env>/*.json    # (0.11.0+) one environment's values — can hold secrets, gitignore
└── parameters/*.json            # (0.11.0+) ${name} values shared by tests, never secret
```

Debugging env var: `KANE_TESTRUN_MEMBER_DEBUG=1` routes `testrun` members' otherwise-silent output to stderr (`[member]` prefix).

## Remote execution plugin (`testrun run --remote`)

`--remote` dispatches a `testrun` suite to LambdaTest HyperExecute — a grid browser for web members, a grid Android emulator / iOS simulator (on a macOS host) for mobile members, so mobile suites run **from any machine**. One-time setup, then readiness:

```bash
kane-cli plugin install remote-execution      # installs the plugin + the HyperExecute binary it owns
kane-cli plugin doctor remote-execution       # NDJSON checks: installed, binary-present, logged-in
kane-cli plugin list                          # {"type":"plugin_list","plugins":[{"name":"remote-execution",...}]}
kane-cli devices list --target emulator --remote --agent    # grid device catalog (name + os_versions); --os-version <v> filters
kane-cli apps list --target simulator --agent               # the account's uploaded builds (app_id is what app:/--app take)
```

Requirements: a LambdaTest plan with HyperExecute (macOS runners for mobile members); a LambdaTest username + access key (an OAuth profile is exchanged automatically; or `--username`/`--access-key`); any `APP…` id must belong to the same organisation. Runs are dispatched from the **cwd** (it becomes the payload; `.gitignore` is respected). Full flags, events, and refusal codes: `references/testrun.md` §Remote; mobile rules: `references/mobile.md` §Remote.

## Chrome management

kane-cli auto-launches Chrome with CDP (DevTools Protocol): on a free port that Chrome picks from 0.11.0, on ports 9222–9230 in earlier releases. Chrome runs as a detached process and outlives the CLI.

- `--headless` — runs Chrome in headless mode (no visible window)
- `--cdp-endpoint <url>` — connect to an already-running Chrome instance
- `--ws-endpoint <url>` — connect to a remote browser (LambdaTest grid)

If Chrome fails to launch, ensure Google Chrome is installed. On 0.10.23 or earlier, also check that ports 9222–9230 aren't all taken. `The Chrome profile <folder> is already open in another Chrome` (0.11.0+): the person closes that Chrome, or the run uses another profile.

### Chrome environment variables

Read from the process environment (not `tui-config.json`) — handy for CI:

| Variable | Effect |
|---|---|
| `KANE_CLI_CHROME_PATH` | Absolute path to the Chrome binary, for non-standard installs. |
| `KANE_CLI_SKIP_BROWSER_DOWNLOAD` | Truthy (`1`/`true`/`yes`) skips the Chrome-availability startup check; uses whatever `chrome` is on PATH. |
| `KANE_CLI_CDP_TIMEOUT_MS` | Per-attempt CDP readiness timeout in ms (default `30000`). Raise on slow/cold CI runners. |
| `KANE_CLI_CDP_RETRIES` | Extra Chrome launch attempts after the first on a CDP-readiness failure (default `2`; `0` = single attempt). |

CDP timeout/retries only help with transient startup slowness — a missing or invalid binary fails immediately without retrying.
