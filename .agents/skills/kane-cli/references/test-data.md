<!-- Read this before a run whose {{names}} may have no value, when a test needs values that differ per environment, a test parameter (${name}) or a dataset, when a run stopped with TEST_DATA_MISSING or a VAR_ENV_* code, or before you save, check or push values with `kane-cli variables`, `var-env`, `params` or `datasets`. -->

# Test data: variables, parameters, environments and datasets

## Fill the values before a run

Every release. Do this before `run`, `testmd run` and `testrun run`, and always before `--remote`, which books a grid job. It holds on a first session too.

kane-cli checks every `{{name}}` before it starts. One with no value is a **warning**: the run goes ahead and types the name as written, unless a step stores it first. With `--agent` it is one `{"type":"warning","code":"unresolved_variables"}` event before the first step, with `suggested_file` and `variables[]` (`name`, `used_by[]`, and `reason`: `value_missing` = the key is in `file` with no value, `not_declared` = it is in no file, so add it to `suggested_file`). It never covers `{{smart.*}}`, `{{totp.*}}`, a name an earlier step stores, or the explicit `{{global.*}}`, `{{environment.*}}` and `{{secrets.*}}` forms (from 0.11.0 `testmd run` and `testrun run` check those too, and stop on a missing one: below). A number counts as a value, a boolean doesn't.

1. **Collect the names with no value:** the warning, a dry run's `unresolved[]` rows, or a design's `variables_declared` and `variables_summary` rows. Design's rows are what design declared, not everything that is missing.
2. **Fill what you already have**, because the person said it or the requirement states it: write it into that key in the file the event names (for `run`, `--variables '{"name":{"value":"…"}}'` works too). Say what you filled and where.
3. **Ask once for the rest**, in one message, with each row's `description` when design gave one. Plain values the person tells you here or adds to the file. Secrets they fill in the file, and tell you when it's done: any row with `secret: true`, a description that names a credential, or a name with `password`, `secret`, `token` or `key`. Never ask for a secret in chat or echo it. Report names and file paths only.
4. **Check again.** For saved tests: `kane-cli testrun run <files> --dry-run --agent` on the exact selection. A plan with no `warning` is the check: `valid: true` says nothing about values. `run` and `testmd run` have no dry run, so their warning arrives before the first step.

A test whose values are all there may run while the others wait. Never fill a placeholder to silence the check: a throwaway value is right only when the description asks for one, such as a deliberately wrong password. An empty value in a test's own `variables:` also silences it, so look at the values a step uses. If a run failed at a step that typed a name as written, say so.

## Environments, parameters and datasets need 0.11.0 or later

On earlier releases none of the commands and keys below exist: use variable files (`references/setup-and-config.md`) and `--dataset-id`/`--dataset-row` with an existing Test Manager dataset.

## Which form to write

| Form | Use for | Where the value lives | Missing on `testmd run` / `testrun run` |
|---|---|---|---|
| `{{name}}` | a value the test uses | `.testmuai/variables/*.json` | warning only; typed as written unless a step stores it first |
| `{{global.name}}` | the same, and it must exist | the same, or a Test Manager global | **stops, exit 2** |
| `{{secrets.user.name}}` | a password, token or key | `.testmuai/variables/*.json` with `"secret": true` | **stops, exit 2** |
| `{{environment.name}}` | a value that differs per environment | `.testmuai/environments/<env>/*.json`, or that Test Manager environment | **stops, exit 2** |
| `{{secrets.env.name}}` | a secret that differs per environment | `.testmuai/environments/<env>/*.json` with `"secret": true`, or `KANE_ENV_<ENV>__name` in the environment | **stops, exit 2** |
| `${name}` | a test parameter or a dataset column | the file's `parameters:`, `.testmuai/parameters/*.json`, or a dataset row | **stops, exit 2** |

- All files use the same shape: `{"name": {"value": "…", "secret": false}}`. The local value wins over Test Manager's.
- A secret's value is never read back from Test Manager: it has to be on this machine or in the process environment.
- `kane-cli run` has no `--var-env`, ignores the saved environment, and only warns on a missing `${name}`. For environments, save a test and use `testmd run`.

## Commands

```bash
kane-cli variables list --agent                          # name, local, cloud, secret (never a secret's value; user secrets only when saved here)
kane-cli variables set <name>=<value> --agent            # saves locally, then in Test Manager (--local: file only)
kane-cli variables unset <name> --agent                  # local only; Test Manager keeps its value
kane-cli variables push --agent                          # send every local value
kane-cli variables check [tests...] --agent              # is every value there? sends nothing, opens no browser
kane-cli var-env list [<env>] --agent                    # environments, or one environment's values
kane-cli var-env create <env> --agent
kane-cli var-env set|unset|push|check <env> … --agent    # as above, for one environment
kane-cli params list|set|unset|push|check … --agent      # as above; never secret
kane-cli datasets list [--search <text>] [--project <id>] --agent
kane-cli datasets show <dataset id> [--rows <n>] --agent # columns, and rows with the _id that --dataset-row takes
```

One JSON line per command. Exit `0` done, `1` refused, not sent, or (`check`) an explicit reference or `${name}` missing, `2` wrong usage or (`check`) no tests found. A bare `{{name}}` only warns.

**Secrets.** `set <name> --secret` asks for the value on a hidden prompt or reads stdin; a value on the command line is refused (`SECRET_IN_ARGV`). Never ask for the value in chat and never put it in a command: give the person the `set … --secret` command to run in their own terminal, then run `check`. Only an organization admin can save an environment secret in Test Manager; for anyone else it stays on this machine, and the run still uses it.

Setting a plain value changes it for the whole organization in Test Manager. Say so, or use `--local`.

## Environments

`--var-env <name>` on `testmd run` and `testrun run` beats `var_env:` in the file, which beats the saved default (`kane-cli config set-var-env <name>|none`), which beats the environment the test was last recorded with. It is not `--env`. An environment with a local folder that Test Manager doesn't have yet is created by the first run that uses it.

In CI, pass environment secrets as `KANE_ENV_<ENV>__<name>` (`KANE_ENV_STAGING__api_key`).

## Parameters and datasets

```yaml
---
var_env: staging
parameters:            # root only: name: value (text, number, true/false), never secret
  email: buyer@example.com
---
```

- `${name}` is filled by the first of: the dataset row, the file's `parameters:`, `.testmuai/parameters/`, `~/.testmuai/kaneai/parameters/`, Test Manager. With a dataset, every `${name}` must be one of its columns: nothing falls back.
- Saving a test that writes `${name}` makes its **default dataset** in Test Manager (event `test_md_default_dataset`). To run another row: `datasets show <id>`, then `--dataset-id <id> --dataset-row <row _id>`.
- `--dataset-row` alone works only when the file has a `dataset:` key.
- One run uses one row. There is no "run every row": never promise it.

## When a run stops

`{"type":"error","code":"TEST_DATA_MISSING","missing":[…]}`, exit `2`: nothing was sent and no browser opened.

| Field of `missing[]` | Meaning |
|---|---|
| `ref`, `name` | the reference as written, and its name |
| `form` | `global`, `user_secret`, `environment`, `env_secret`, `parameter` |
| `reason` | `missing`, `no_environment` (the test uses an environment value and no environment is chosen), `not_a_dataset_column` |
| `used_by[]` | the files and steps |
| `remedy` | where to add it: tell the person this in plain words |

Fill the plain values you know (say what and where), ask once for the rest, let the person save secrets themselves, run `check`, then run again. Other codes: `VAR_ENV_INVALID` (a name takes letters, digits, spaces, `_`, `.` and `-`, up to 80), `VAR_ENV_NOT_FOUND` (no such environment here or in Test Manager), `VAR_ENV_UNREACHABLE` (Test Manager couldn't be asked). With `--remote` the same stop is a `remote_error` `test_data_missing`.

## What a run sends to Test Manager

Only the variables and secrets the objective or test writes; plus, on `testmd run` and `testrun run`, every value in the chosen environment's folder and in `.testmuai/parameters/`. (0.10.23 and earlier sent every non-secret variable it loaded.)

**Git.** `.testmuai/variables/` and `.testmuai/environments/` can hold secrets: offer to add both to `.gitignore`. `testrun run --remote` refuses to upload them (`secret_files_in_upload`), and refuses while the repository's uncommitted or unpushed changes hold a secret's value (`secret_in_repository_diff`). The grid gets the secrets separately.
