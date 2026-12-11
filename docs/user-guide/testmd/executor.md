# Script steps with `@executor` *(0.10.17)*

An `@executor` step runs a command or script on the machine the test runs on, as one step of a `_test.md` file. The agent is not involved. kane-cli starts the process, waits for it, captures what it printed, and passes or fails the step on its exit code and the checks you declare.

Use it for the parts of a test a browser cannot do well: seed or clean up test data, call an internal API, read a database, generate a file to upload, or compute a value the next step needs. The browser steps around it stay ordinary plain-English steps, and later steps can read what the script printed.

````markdown
---
url: https://the-internet.herokuapp.com/
---

# Order flow with seeded data

## Seed an order
```yaml
executor:
  id: seed
  env:
    REGION: "eu-west"
  timeout: 30
  assert:
    exit: 0
    stdout_contains: ORDER_ID=
```
@executor python3
```python
import os
print("creating order in " + os.environ["REGION"])
print("ORDER_ID=7731")
```

## Open the checkboxes page
Click the "Checkboxes" link and assert the page heading says Checkboxes
````

## Step shape

An `@executor` step has three parts, in this order:

1. **An optional `yaml` block** under the heading, with the settings under an `executor:` key (and `optional:` beside it, if you want the step to soft-fail).
2. **The `@executor <command>` line.** It must be the first line of the step body: no prose before it. The rest of the line is the command and its arguments, split the way a shell splits words (quotes group words), but not run through a shell, so pipes, `&&` and `$VAR` expansion do not apply on this line.
3. **An optional fenced script block.** When present, its contents are sent to the command on **stdin**. That is how `@executor python3`, `@executor node`, `@executor bash` or `@executor sqlite3 test.db` run an inline script. Without a script block, the command runs as it is, for example `@executor ./scripts/seed.sh --orders 3`.

Nothing may follow the script block, a step holds at most one `@executor`, and a step cannot mix `@executor` with prose or `@import`.

## The `executor:` block

Every key is optional.

| Key | Type | Default | What it does |
|---|---|---|---|
| `id` | string | from the heading | Names the step's output and its log file (`executor-<id>.log`). Letters, digits, `-`, `_` and `.` only. Without one, the heading is turned into an id (`## Seed an order` becomes `seed_an_order`); give an explicit `id` when later steps refer to this output. |
| `env` | mapping | none | Environment variables for the command, the script and `pre_setup`. Values may be literals or `{{variables}}` ([Passing values in](#passing-values-in)). The process also inherits kane-cli's own environment. |
| `timeout` | number | `60` | Seconds before the process (and everything it started) is killed and the step fails. `pre_setup` gets its own timeout of the same length. |
| `assert` | mapping | exit `0` | Checks on the result: `exit` (the expected exit code), `stdout_contains` and `stderr_contains` (text that must appear). Every check must hold for the step to pass. |
| `setup.pre_setup` | string | none | A shell command run with `bash -c` before the command, on every run and replay, for example `pip install -r requirements.txt`. A non-zero exit fails the step. Keep it safe to run more than once. |
| `setup.runtime` | string | none | The runtime the script needs, as `<language> <version>`, for example `python 3.11`. Locally, kane-cli checks the language's interpreter is on `PATH` and fails the step if it is not. On a [remote run](#remote-runs) it picks the grid's runtime. |
| `include` | list | none | Files or folders the script needs (repo-relative paths), so a [remote run](#remote-runs) carries them to the grid. |

A misspelt or unknown key is a parse error, so a typo never silently drops a check.

Without an `assert` block, the step passes when the command exits `0`. With one, `exit` defaults to `0` unless you set it, so a step that is meant to fail can assert `exit: 1`.

## Where it runs

- **Working directory:** the directory you run kane-cli from. Relative paths in the command or the script resolve from there.
- **Environment:** kane-cli's environment plus the step's `env:`.
- **Each run is its own process.** Nothing carries over between `@executor` steps except what you write to disk or print for later steps.
- **Targets:** the same step works in web and mobile tests.

## Passing values in

`env:` is the only way a value reaches a script. Write `{{name}}`, alone or inside a longer string, and the script reads an ordinary environment variable (`os.environ["DUE"]`, `$DUE`, `process.env.DUE`):

````markdown
---
variables:
  api_host: "api.staging.example.com"
  api_token:
    value: "sk-test-123"
    secret: true
---

## Seed an order
```yaml
executor:
  id: seed
  env:
    API_URL: "https://{{api_host}}/v1"   # a variable inside a string
    API_TOKEN: "{{api_token}}"           # a secret
    DUE: "{{due}}"                       # stored by an earlier step
```
@executor python3
```python
import os
print("ORDER_ID=7731")
```
````

`{{name}}` is replaced only in `env:` values. The command line and the script itself are sent as written: `@executor curl -H "Authorization: {{api_token}}"` sends the literal text. Pass the value through `env:` and read it in the script.

### Where a value comes from

**A run on your machine** (authoring and replay) uses only the values on this machine:

- variables declared in the test file (`variables:` in the frontmatter or the step's `yaml` block);
- your variables files (`.testmuai/variables/` in the project, `~/.testmuai/kaneai/variables/`);
- `--variables` / `--variables-file`;
- a value an earlier step stored, for example `Store the order total as {{due}}`.

A local run does not read Test Manager. A name with no value on this machine reaches the script as the literal text `{{name}}` while the step is authored, and as an empty string when it replays; kane-cli warns before the run starts (`unresolved_variables`). Give every variable a value locally before the test's first run. See [Variables and context](../variables-and-context.md).

**A run on HyperExecute** (`kane-cli testrun run --remote`) takes:

- variables declared in the test file: they travel with the file;
- secrets from your variables files: kane-cli pushes them to HyperExecute Secrets before the job starts, and the job reads them from there;
- plain variables from your variables files: they are Test Manager global variables, and the grid reads their values from Test Manager.

### Secrets

Declare a secret with `secret: true`. The evidence records only the **names** of the variables a step received, never their values, and exported code keeps the `{{name}}` reference, so the value is read when the code runs.

**Do not print a secret.** Nothing masks what the script prints: a secret written to stdout or stderr lands in the log under your temp folder and in `stdout.log` and `executor-<id>.log` inside the evidence pack, where anyone who opens the pack can read it. Print only the values later steps need.

## Using the output in later steps

Print what later steps need, one value per line in a `NAME=value` form, then ask for it in a plain-English step after the `@executor` step. Name the script by its `id` when the test has more than one:

````markdown
## Fetch the account
```yaml
executor:
  id: vault
  assert:
    stdout_contains: USERNAME=
```
@executor python3
```python
print("USERNAME=tomsmith")
print("PASSWORD=SuperSecretPassword!")
```

## Keep the account details
Store the USERNAME from the vault script output as {{username}} and the PASSWORD as {{password}}

## Log in
Click the "Form Authentication" link, type {{username}} and {{password}} into the form, click Login, and assert the page says You logged into a secure area!
````

The agent reads the value from the script's output, not from the page, and records how it did so. On replay, the value is read again from the new output with no agent call, so a script that prints a different value on the next run passes the new value along.

You can assert on the output the same way: `Assert the TOTAL from the invoice script output is 118.00`.

## Replay

A recorded `@executor` step re-runs its command on every replay: its output is never cached. The step's text (the command, the script and its `executor:` block) is part of what replay compares, so editing any of them re-runs the step and the steps after it follow the usual [cascade rule](./running.md#edits-cascade-to-the-rest-of-the-file).

## What you get after a run

- **`Result.md`** shows the step with its command and duration, for example `## Seed an order ✓ passed (@executor python3 — 0.9s)`.
- **The evidence pack** keeps the full output (see [Evidence packs](../evidence.md#inside-the-pack)):
  - `steps/<ordinal>-<step-id>/stdout.log`: what the command printed on stdout, then its stderr after a `--- stderr ---` line;
  - `steps/<ordinal>-<step-id>/step.json`: an `executor` block with the command, the names of the env variables, the exit code, each assert check and its result, the outcome (`passed`, `exit_mismatch`, `assert_failed`, `timed_out` or `not_started`), and the failure message;
  - `logs/executor-<id>.log`: the same output, named by the step's id.
- **While the run is going**, the log is written under your system temp folder (`<temp>/kaneai/run-<random>/executor-<id>.log`). Each run gets its own folder. Set `KANE_EXECUTOR_LOG_DIR` to put the logs somewhere else.

## Failures

The step fails, with the reason in `Result.md` and in the step's evidence, when:

| Reason | Message starts with |
|---|---|
| The exit code is not the expected one | `assert failed — exit 1 != expected 0` |
| An output check does not hold | `assert failed — stdout missing 'ORDER_ID='` |
| The command ran past `timeout` | `timed out after 60s` (the output printed before the kill is kept) |
| The command does not exist or cannot start | `command not found: …` / `command failed to start: …` |
| `pre_setup` exited non-zero | `pre_setup failed (exit 2): …` |
| The declared runtime is not on `PATH` (local runs) | `runtime not present: …` |

Like any step, a failed `@executor` step stops the test unless it is marked `optional: true`.

## Remote runs

`kane-cli testrun run --remote` runs `@executor` steps on the HyperExecute grid:

- The grid's runtime comes from the members' `setup.runtime` values (all of them, deduplicated). With none declared, the grid uses Python 3.11.9.
- Files the script needs must be listed under `include:` as paths inside the project. The pre-run check refuses an absolute path, a path outside the project, or a path that does not exist.
- Values reach the grid as described in [Where a value comes from](#where-a-value-comes-from): secrets through HyperExecute Secrets, plain variables from Test Manager.

## Test Manager and code export

- **Test Manager:** a test with an `@executor` step is marked as not runnable in **Classic** test runs, with the reason `executor`. Classic runs execute exported code on HyperExecute, which does not have your script's files or runtime. Starting or scheduling a Classic run that includes such a test is refused with a message naming the tests; run them with Evidence Reporting instead. Remove the `@executor` step and save a new version, and the test can run in Classic again.
- **`kane-cli testmd sync`** refuses a test whose `@executor` steps list `include:` files, because a synced bundle cannot carry them yet. The test still runs locally and with `--remote`. An inline script travels inside the test file, so a test without `include:` syncs as usual.
- **Code export** turns an `@executor` step into a call that runs the same command and script with the same env, timeout, `pre_setup` and checks (Playwright Python and JavaScript, and Appium for mobile tests). A later step that read the script's output becomes a call that reads it again from the log.

## Common parse errors

| Message | Cause |
|---|---|
| `@executor must be the step body's first line (no prose before it)` | Prose sits above the `@executor` line. Move it into the heading, or into its own step. |
| `a step may contain at most one @executor` | Two commands in one step. Split them into two steps. |
| `step body cannot mix @import and @executor` | An `@import` and an `@executor` share a step. |
| `@executor body after the command must be a fenced script block or empty` | Loose text after the command. Put the script in a fenced block. |
| `@executor fenced script block is not closed` | The script block is missing its closing fence. |
| `unexpected content after @executor script block` | Text after the script block. |
| `unknown @executor key executor.<key>` | A key outside `id`, `setup`, `include`, `env`, `timeout`, `assert`. |
| `unknown @executor key assert.<key>` | A check other than `exit`, `stdout_contains`, `stderr_contains`. |
| `@executor id "<id>" must be letters, digits, '-', '_' or '.'` | The id cannot name a log file. |
| `@executor timeout must be a positive number of seconds` | `timeout` is zero, negative or not a number. |
| `@executor env must be a mapping of NAME: value` | `env` is a list or a string. |

## Next steps

- [Writing test.md files](./overview.md): the rest of the file format.
- [Running a test.md](./running.md): replay, caching, CI.
- [Variables and context](../variables-and-context.md): every way a value reaches a step.
- [Evidence packs](../evidence.md): opening and sharing what a run recorded.
