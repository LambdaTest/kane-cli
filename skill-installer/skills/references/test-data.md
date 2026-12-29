<!-- Read this when a test needs values that differ per environment, a test parameter (${name}) or a dataset, when a run stopped with TEST_DATA_MISSING or a VAR_ENV_* code, or before you save, check or push values with `kane-cli variables`, `var-env`, `params` or `datasets`. Needs kane-cli 0.11.0 or later. -->

# Test data: variables, parameters, environments and datasets

**Needs kane-cli 0.11.0 or later.** On 0.10.23 and earlier none of these commands or keys exist: use variable files (`references/setup-and-config.md`) and `--dataset-id`/`--dataset-row` with an existing Test Manager dataset.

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

`--var-env <name>` on `testmd run` and `testrun run` beats `var_env:` in the file, which beats `ENVIRONMENT_ID` in the environment *(0.11.1, a cloud job can set it)*, which beats the saved default (`kane-cli config set-var-env <name>|none`), which beats the environment the test was last recorded with. It is not `--env`. An environment with a local folder that Test Manager doesn't have yet is created by the first run that uses it.

In CI, pass environment secrets as `KANE_ENV_<ENV>__<name>` (`KANE_ENV_STAGING__api_key`).

## Parameters and datasets

```yaml
---
var_env: staging
parameters:            # root only: name: value (text, number, true/false), never secret
  email: buyer@example.com
---
```

- `${name}` is filled by the first of: the dataset row, the file's `parameters:`, `.testmuai/parameters/`, `~/.testmuai/kaneai/parameters/`, Test Manager. With a dataset, the default one included, every `${name}` must be one of its columns: nothing falls back.
- Saving a test that writes `${name}` makes its **default dataset** in Test Manager (event `test_md_default_dataset`). *(0.11.1)* From then on a run takes the values from its first row, and a new value under `parameters:` in the file isn't used: tell the person to change the row in Test Manager. A new `${name}` that is only in the file stops the run (`TEST_DATA_MISSING`, `not_a_dataset_column`, exit `2`) until the dataset has its column. The file's `parameters:` still count with `--local`, without a sign-in, and for a test that isn't saved yet or has no default dataset. To run another row: `datasets show <id>`, then `--dataset-id <id> --dataset-row <row _id>`.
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
