# Test data: variables, parameters and environments

A test should say *what* it needs (`{{environment.base_url}}`, `${email}`) and leave the value outside the file. kane-cli can keep those values on your machine, share them through Test Manager, and check that every one exists before a browser opens.

> Requires kane-cli 0.11.0 or later. Check with `kane-cli --version`.

This page covers the commands that manage values, environments such as `staging`, parameters and datasets, and the check before a run. For `{{name}}` basics, file formats and smart variables, see [Variables and context](./variables-and-context.md).

## Which kind of value

| Write | For | On your machine | In Test Manager |
|---|---|---|---|
| `{{name}}` | A value the test uses | `.testmuai/variables/` | Global variable |
| `{{global.name}}` | The same, and the run stops if it doesn't exist | `.testmuai/variables/` | Global variable |
| `{{secrets.user.name}}` | A password, token or key | `.testmuai/variables/`, marked `"secret": true` | Not there: in your HyperExecute secrets |
| `{{environment.name}}` | A value that differs between staging, production and so on | `.testmuai/environments/<environment>/` | That environment's variable |
| `{{secrets.env.name}}` | A secret that differs per environment | `.testmuai/environments/<environment>/`, marked `"secret": true` | That environment's secret |
| `${name}` | A test parameter, or a dataset column | the test's `parameters:`, or `.testmuai/parameters/` | Parameter, or dataset column |

All the folders use the same JSON shape as [variable files](./variables-and-context.md#variable-format). Your local value wins over the one in Test Manager.

## Quick start: one test, two environments

```bash
kane-cli var-env create staging
kane-cli var-env set staging base_url=https://staging.example.com
kane-cli var-env set staging admin_password --secret      # asks for the value, hidden
```

Use the names in a test:

```markdown
---
var_env: staging
---

# Admin sign-in

## Sign in
Go to {{environment.base_url}}/login and sign in as admin@example.com with password {{secrets.env.admin_password}}.
Verify the dashboard loads.
```

```bash
kane-cli var-env check staging sign_in_test.md                    # is every value there?
kane-cli testmd run sign_in_test.md                               # uses var_env: staging
kane-cli testmd run sign_in_test.md --var-env production          # the same test somewhere else
```

## Manage values from the command line

`variables`, `var-env` and `params` share one set of commands. `var-env` takes the environment's name first.

| Command | What it does |
|---|---|
| `kane-cli variables list` | Every name, and whether it is on this machine, in Test Manager or both. Secrets show by name only |
| `kane-cli variables set <name>=<value>` | Saves the value in `.testmuai/variables/`, then sends it to Test Manager. `--local` only saves the file |
| `kane-cli variables set <name> --secret` | Saves a secret. It asks for the value on a hidden prompt, or reads it from stdin. A secret's value on the command line is refused |
| `kane-cli variables unset <name>` | Removes it from your local files. Test Manager keeps its value, and runs use that from then on. A secret can't be read back, so save it again before a test needs it |
| `kane-cli variables push` | Sends every local value to Test Manager without running a test |
| `kane-cli variables check [tests...]` | Checks that every value the tests write exists. Nothing is sent and no browser opens. Without a path, it checks every `*_test.md` here. A bare `{{name}}` with no value only warns |
| `kane-cli var-env list` | Your environments. `kane-cli var-env list <environment>` lists one environment's values |
| `kane-cli var-env create <environment>` | Creates the environment in Test Manager, and its folder here |
| `kane-cli var-env set\|unset\|push\|check <environment> …` | The same commands for one environment |
| `kane-cli params list\|set\|unset\|push\|check` | The same commands for parameters. `--secret` is refused |

In a script, pipe a secret in instead of typing it:

```bash
printf '%s' "$API_KEY" | kane-cli var-env set staging api_key --secret
```

Every command takes `--username` and `--access-key`. With `--json` or `--agent`, or with no terminal, it prints one JSON line.

| Exit code | Meaning |
|---|---|
| `0` | Done |
| `1` | Refused, or a value couldn't be sent. For `check`: an explicit reference or a parameter is missing |
| `2` | The command was written wrong. For `check`: no tests were found |

## Environments

### Which environment a run uses

`kane-cli testmd run` and `kane-cli testrun run` take the first of these that is set:

1. `--var-env <name>`
2. `var_env:` in the test file
3. `ENVIRONMENT_ID` *(0.11.1)*: the environment of the cloud job, or of the shell, that starts kane-cli
4. Your saved default: `kane-cli config set-var-env <name>` (`none` clears it)
5. The environment the test was last recorded with

`--var-env` is not `--env`. An environment that has a folder on your machine but doesn't exist in Test Manager yet is created there by the first run that uses it.

`kane-cli run` has no environment: it takes no `--var-env` and ignores the saved default. Save the objective as a test first.

### Environment secrets

- Only an organization admin can add or change an environment secret in Test Manager. For anyone else, the value stays on this machine, the run still uses it, and kane-cli says so.
- A secret's value is never downloaded from Test Manager. It has to be in a local file, or in the shell that starts kane-cli.
- In CI, set it as `KANE_ENV_<ENVIRONMENT>__<name>`, with the environment's name in capitals and anything that isn't a letter or digit written as `_`. Keep the secret's own name as it is: `api_key` for `Staging EU` is `KANE_ENV_STAGING_EU__api_key`.

## Parameters and datasets

### Parameters

`${name}` is a parameter. Give its default in the test file:

```yaml
---
parameters:
  email: buyer@example.com
  quantity: 2
---
```

A value can be text, a number or true/false. A parameter can't be secret. A value that several tests share goes in `.testmuai/parameters/*.json`.

kane-cli takes the value from the first of these that has it: the dataset row, the test's `parameters:`, `.testmuai/parameters/`, `~/.testmuai/kaneai/parameters/`, then Test Manager.

### Datasets

When a test that writes `${name}` is saved to Test Manager, its parameters become the test's **default dataset**, with your values as the first row.

*(0.11.1)* From then on, `testmd run` and `testrun run` take the test's values from that row, unless you name another dataset:

- **To change a value,** edit the first row in Test Manager. A new value under `parameters:` in the file isn't used.
- **To add a `${name}`,** add its column in Test Manager too. With the name only in the file, the run stops with `TEST_DATA_MISSING` and exit `2`.
- **The file's `parameters:` still count** for a test that isn't saved in Test Manager yet, a test with no default dataset, and a run with `--local` or without a sign-in.

To use other values, add rows in Test Manager and run with one:

```bash
kane-cli datasets list                                  # this project's datasets
kane-cli datasets show <dataset id>                     # its columns and rows, with each row's _id
kane-cli testmd run checkout_test.md --dataset-id <dataset id> --dataset-row <row _id>
```

- `datasets list` takes `--search <text>` and `--project <id>`. `datasets show` takes `--version <id>` and `--rows <n>` (100 by default).
- Datasets are read-only here: create and edit them in Test Manager. Editing one gives its rows new ids.
- One run uses one row. Running a test once for every row isn't supported yet.
- With a dataset, the default one included, every `${name}` must be one of its columns. A missing column doesn't fall back to `parameters:`.

## The check before a run

Before anything is sent and before a browser opens, `testmd run` and `testrun run` look for every value the test writes in one of the forms above. `testrun run` checks all its tests at once.

| Written as | Not found |
|---|---|
| `{{name}}` | A warning. The run goes on and types the name as written, unless a step stores it first |
| `{{global.name}}`, `{{secrets.user.name}}`, `{{environment.name}}`, `{{secrets.env.name}}`, `${name}` | The run stops with exit `2`, and says where to add each one |

```text
error: 2 value(s) the test uses can't be found:
  {{environment.base_url}}  (sign_in_test.md step 1)
      add it to .testmuai/environments/staging/*.json, or create it in Test Manager's environment staging
  {{secrets.env.admin_password}}  (sign_in_test.md step 1)
      add it with "secret": true to .testmuai/environments/staging/*.json, or set KANE_ENV_STAGING__admin_password
Nothing was pushed and no browser was opened.
```

If Test Manager can't be reached, kane-cli says which names it couldn't check and goes on with your local values.

`kane-cli run` doesn't make this check. It only warns about a `{{name}}` with no value, or a `${name}` its dataset row has no column for.

For agents, the stop is one `error` event with `code: "TEST_DATA_MISSING"` and a `missing` list: `ref`, `form`, `name`, `reason`, `used_by` and `remedy`. It never holds a value. An environment that can't be used is `VAR_ENV_INVALID`, `VAR_ENV_NOT_FOUND` or `VAR_ENV_UNREACHABLE`.

## What a run sends to Test Manager

- **Variables and secrets:** only the ones the objective or the test writes. The rest of your local files stay on your machine. (kane-cli 0.10.23 and earlier sent every variable it loaded.)
- **The chosen environment:** all the values in its folder.
- **Parameters:** all the values in `.testmuai/parameters/`.

Test Manager keeps one value per name for your whole organisation, so the newest run's value replaces the one before it.

## Keep secrets out of git and out of the cloud upload

Add the folders that hold secrets to `.gitignore`:

```gitignore
.testmuai/variables/
.testmuai/environments/
```

`kane-cli testrun run --remote` uploads your project folder, so it checks first. It refuses to start while a file that holds a secret would be uploaded (`secret_files_in_upload`), or while your repository's uncommitted or unpushed changes contain a secret's value (`secret_in_repository_diff`). The grid gets secrets separately, so ignoring these files doesn't affect the run.

## Next steps

- [Variables and context](./variables-and-context.md): formats, loading order and smart variables.
- [Writing test.md files](./testmd/overview.md#frontmatter): `var_env:`, `parameters:` and `dataset:`.
- [CI/CD recipes](./cicd.md): passing values from your CI's secrets.
