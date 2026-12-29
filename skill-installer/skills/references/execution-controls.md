<!-- Read this for a `kane-cli run` flag that SKILL.md §3 doesn't list, for assertion mode and final validation, to check the page that is already open, or to capture WebSocket and SSE traffic. -->

# Execution controls

## Every common `run` flag

| Flag | Purpose | Default |
|---|---|---|
| `--url <url>` | Start URL. Overrides the config `default_url`; bare domains get `https://` | config `default_url` |
| `--allow-missing-url` | Start from the page that is open now, instead of failing when nothing gives a start URL | off |
| `--headless` | No browser window | off |
| `--max-steps <n>` | Cap on the agent's reasoning steps | 50 |
| `--timeout <s>` | Hard stop after this many seconds | none |
| `--name <slug>` | Keep the run as a `_test.md` (letters, digits, `_`, `-`) | not kept |
| `--variables <json>` / `--variables-file <path>` | Values for `{{name}}`. Full order: `references/setup-and-config.md` | none |
| `--global-context` / `--local-context` | Extra instructions for this run (`references/setup-and-config.md`) | the saved files |
| `--ws-endpoint <url>` / `--cdp-endpoint <url>` | A remote browser (LambdaTest grid) / a Chrome that is already running | local Chrome |
| `--code-export` | Generate Playwright code after the upload | config (on) |
| `--bug-detection off\|stop\|continue` | Flag likely product bugs while the steps are written: `stop` halts on a confirmed one, `continue` records it | config (off) |
| `--target`, `--app`, `--device-name`, `--os-version` | Mobile (`references/mobile.md`) | desktop |

**Start URL.** First match wins: `--url`, then the config, then a site named in the objective. There is no default site: with none of them, a run without a terminal fails.

## Assertion controls and current-page analysis

`run` and `testmd run` support `--assertion-mode dom|visual` (default `dom` with vision fallback) and `--final-validation on|off` (default off). Persist with `config set-assertion-mode` and `config set-final-validation`. Final validation controls the synthesized `cp_final` checkpoint independently of action/testing mode; keep explicit terminal assertions in objectives.

`run --analyzer-only --condition "<condition>"` checks the current desktop browser page without an objective, action steps or saved test. Repeat `--condition` for multiple checks. Use `--agent` or non-TTY input. Results contain `condition_results: (boolean | null)[]`, one per condition; `null` means that condition couldn't be judged, and `condition_reasons` says why. Exit `0` means all conditions were judged, **not** that all are true. Exit `1` means a result was missing or `null`, and `3` means cancelled. This mode rejects mobile target/app/device options and code-export/name options.

Experimental `run --network-ws` and `run --network-sse` enable WebSocket and SSE capture; both default off. Persist with `config set-network-ws on|off` and `config set-network-sse on|off`. SSE capture is Chromium-only. Do not copy these run-only flags onto `testmd` or `testrun` commands.

Code export defaults to enabled, subject to saved configuration, and supports `python` (default) or `javascript`. `run`/`testmd run` use `--code-language`; `testmd export` uses `--language`. Upload eligibility is independent of action/testing mode.
