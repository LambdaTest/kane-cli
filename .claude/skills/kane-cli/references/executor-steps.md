<!-- Read this before you write or fix an `@executor` step in a _test.md: a step that runs a command on the machine, to seed data, call an internal API, query a database or compute a value. Needs kane-cli 0.10.17 or later. -->

# `@executor` script steps (0.10.17+)

A step whose body starts with `@executor <command>` runs that command on the machine (no agent): kane-cli starts it, captures stdout and stderr, and passes the step on exit `0` plus any `assert:` checks. Use it for what a browser step does badly: seeding or cleaning test data, calling an internal API, querying a database, generating a file, computing a value. **Never** write a browser action as `@executor` (no Playwright or Selenium scripts driving the page): page work stays plain-English steps.

````markdown
## Seed an order
```yaml
executor:
  id: seed                  # names the output + log (executor-seed.log); letters, digits, - _ .
  env:                      # the ONLY way variables reach the script
    REGION: "eu-west"
    API_TOKEN: "{{api_token}}"       # must have a value on this machine for a local run
  timeout: 30               # seconds, default 60; pre_setup gets the same again
  assert:                   # exit (default 0), stdout_contains, stderr_contains
    exit: 0
    stdout_contains: ORDER_ID=
  setup:
    pre_setup: "pip install -q requests"   # bash -c, every run and replay; non-zero fails the step
    runtime: "python 3.11"                 # local: interpreter must be on PATH; --remote: grid runtime
  include: [scripts/seed.py]               # repo-relative files a --remote run must carry
```
@executor python3
```python
import os
print("ORDER_ID=7731")
```
````

Rules (each break is a parse error, exit `2`):
- `@executor` is the **first** line of the body: no prose before it, at most one per step, never with `@import`.
- After the command: nothing, or **one** fenced script block, which is fed to the command on **stdin** (`python3`, `node`, `bash`, `sqlite3 db.sqlite`). Without a block the command runs as-is (`@executor ./scripts/seed.sh --orders 3`).
- The command line is split like shell words but **not run through a shell**: no pipes, `&&`, or `$VAR` there. Put shell logic in a `bash` script block.
- `executor:` keys are only `id`, `env`, `timeout`, `assert`, `setup` (`pre_setup`, `runtime`), `include`. `optional: true` sits beside `executor:`, not under it.
- Runs in the directory kane-cli was started from, with kane-cli's environment plus `env:`. Each step is its own process.

**Variables in `env:`** (the only place `{{name}}` is replaced: never in the command line or the script):
- Local run (authoring and replay): only values on this machine resolve: the test file's `variables:`, `.testmuai/variables/` / `~/.testmuai/kaneai/variables/`, `--variables`, or a value an earlier step stored. Test Manager is **not** read locally: a name with no local value reaches the script as the literal `{{name}}` when authoring and as an empty string on replay (the run warns `unresolved_variables`). Before a first run, make sure every `env:` name has a local value.
- `testrun run --remote`: file-declared variables travel with the file; secrets from variables files are pushed to HyperExecute Secrets; plain ones are Test Manager globals read on the grid.
- Never print a secret: nothing masks script output, and it lands in `stdout.log` / `executor-<id>.log` in the evidence pack. `step.json` records env **names** only.

**Using the output later**: print `NAME=value` lines, then a plain-English step after it reads them, naming the script by `id`: `Store the ORDER_ID from the seed script output as {{order_id}}`, or `Assert the TOTAL from the invoice script output is 118.00`. Give every executor an explicit `id` when a test has more than one. The default id is the heading slug (`## Seed an order` → `seed_an_order`).

**Replay**: an `@executor` step re-runs its command on every replay (never cached); a step that read its output re-reads it with no agent call. Editing the command, script or `executor:` block re-authors from that step on (cascade rule).

**Where the output is**: `Result.md` shows `✓ passed (@executor python3 — 0.9s)`. In the evidence pack: `tests/<id>/steps/<n>-…/stdout.log` (stdout, then `--- stderr ---` and stderr), `step.json` → `executor` block (exit code, each check, `outcome`: `passed | exit_mismatch | assert_failed | timed_out | not_started`, `failure`, env **names** only), and `logs/executor-<id>.log`. During the run: `<tmp>/kaneai/run-*/executor-<id>.log` (`KANE_EXECUTOR_LOG_DIR` overrides).

**Failure messages** (in `Result.md` and `step.json`): `assert failed — exit 1 != expected 0`, `assert failed — stdout missing '…'`, `timed out after 60s`, `command not found: …`, `pre_setup failed (exit N): …`, `runtime not present: …`. Read `stdout.log` before changing the test: it is usually the script, not kane-cli.

**Limits to tell the user**:
- Test Manager marks the test as not runnable in **Classic** test runs (reason `executor`); a Classic run or schedule that includes it is refused. It runs with Evidence Reporting, locally, or with `testrun run --remote`. Removing the `@executor` step and saving a new version clears the mark.
- `kane-cli testmd sync` refuses a test whose executors list `include:` files (the bundle cannot carry them yet); inline scripts sync fine.
- `--remote` preflight refuses `include:` paths that are absolute (`executor_include_absolute`), outside the project (`executor_include_escapes_root`) or missing (`executor_include_missing`).
