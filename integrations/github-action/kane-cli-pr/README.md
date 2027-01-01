# kane-cli-pr

Ask Kane CLI about a pull request in a PR comment. A reviewer writes `@kane-cli does this break checkout?`; the action works out which of your tests the change affects (or writes a few when there are none), runs them in a real headless browser against the PR's own build, and answers in the PR with the results, a link to the sealed evidence pack, a policy verdict, and two checks you can require before merge.

> **Needs kane-cli 0.10.20 or newer**, which the default `kane-cli-version: latest` installs. With an older kane-cli, impact or the test run ends in an error reply on the PR.

## What it does

1. Starts on a new `issue_comment` or `pull_request_review_comment` that contains `@kane-cli` (bots and other comments never start a job), and on a new pull request when the workflow [asks for it](#check-new-pull-requests-without-a-comment). On a new pull request it leaves one note: what the PR changes, how kane is set up for the repository, and what to ask (`intro: false` turns it off)
2. Answers in kane's conversation for the PR: one conversation per pull request, so later comments carry on where earlier ones left off. When the conversation can't be reached, it falls back to simple word rules and says so under its reply
3. Checks impact: `kane-cli context impact` on the PR's diff names the existing tests the change affects, with a reason each, and splits them into **impacted** (the test exists on the base branch) and **new in this PR**
   When no test covers the change, kane writes up to 10 (`max_tests`) from the code the PR touches. See [No tests yet](#no-tests-yet)
4. Starts the PR's app on the runner (`app.start` in `.github/kane-cli.yml`) and runs those tests with `kane-cli testrun run --override-start-url <app.url> --policy <policy>`
5. Edits one comment with live progress while it works (a line per test with its status), then posts the result and completes the checks `kane-cli / tests` and `kane-cli / policy`. Tests are named by their Test Manager case (`TC-123`), linked to the case page; set the `test-manager-url` input when your Test Manager is not https://test-manager.lambdatest.com
6. Uploads the sealed evidence pack as an artifact and links it to the hosted viewer (https://evidence.lambdatest.com)

A result looks like this (trimmed):

```markdown
## kane-cli · gate-keeper                       ┌ 4 impacted │ 0 new │ ✕ 2 failing │ ✕ Failed policy ┐

> @octocat · does this break checkout?

> [!CAUTION]
> Merge blocked. 2 of 4 tests failed, so the checkout-pr policy failed.

@octocat **Yes — this PR breaks checkout.** Every test that reads the subtotal fails.
▸ More from kane

To merge
- [ ] Fix the change, or update Apply SPRING2026 without changing free shipping if the new behaviour is intended
- [ ] All tests pass · required 0 failed, this run 2 failed

▸ Tests · 4 ran · 2 failed
▸ Policy checkout-pr · ✕ failed · 1 of 3 blocking gates failed
▸ Why these tests · the change touches 2 requirements
Evidence · Open the evidence pack

Try next
- @kane-cli rerun the failed ones · after you push a fix
- @kane-cli why did “Apply SPRING2026 without changing free…” fail? · kane reads the evidence

kane-cli · ran on e9e1bf7 in 2 m 05 s · run log
```

## Setup

### 1. Secrets, or the TestMu AI Cloud GitHub App

With the TestMu AI Cloud GitHub App installed, set the repository up from the TestMu AI integrations page instead: the App opens a PR with the three files below and a workflow that uses `auth: oidc`, so the repository needs no secrets. Each kane step then trades the job's GitHub OIDC token (`permissions: id-token: write`) at the Kane exchange for a GitHub App token scoped to this repository and a TestMu AI token that lasts an hour. Replies and checks come from TestMu AI Cloud.

With `auth: oidc` the workflow differs from [examples/kane.yml](examples/kane.yml) in its permissions and in `auth: oidc` on both kane steps. Both steps need it, because each one exchanges its own tokens:

```yaml
permissions:
  contents: read
  id-token: write
  issues: write # only to tell the PR when kane-cli can't sign in

# ...
      - name: kane-cli
        id: kane
        uses: LambdaTest/kane-cli/integrations/github-action/kane-cli-pr@kane-cli-pr-v1
        with:
          phase: run
          auth: oidc
          # exchange-url is optional; empty uses the exchange for kane-env
          pr-path: pr

# ... the two upload steps and the pictures job, unchanged

      - name: kane-cli report
        if: always()
        uses: LambdaTest/kane-cli/integrations/github-action/kane-cli-pr@kane-cli-pr-v1
        with:
          phase: report
          auth: oidc
          artifact-id: ${{ steps.evidence.outputs.artifact-id }}
```

The GitHub App token does the GitHub writes. The workflow token needs `contents: read`, plus `issues: write` for one case: when the exchange refuses a step's sign-in, kane-cli posts the reason on the PR with the workflow token, since there is no App token to post with. A network error, a 429 or a 5xx from the exchange is retried once first. With `auth: oidc` the bot login comes from the exchange (the `bot-login` input is ignored). Both tokens last about an hour, and a long run exchanges new ones halfway.

With the App you can also link each repository to a Test Manager project on the TestMu AI integrations page. When the PR checkout has no `.testmuai/assurance.json`, kane writes one from that link before it runs. A committed file always wins.

Without the App:
Add `LT_USERNAME` and `LT_ACCESS_KEY` as repository secrets (TestMu AI dashboard, Settings > Keys). The action signs kane-cli in with `kane-cli login --username … --access-key …` in a per-job home directory and removes that login when the job ends.

### 2. Tests in a linked folder (optional)

You can skip this step: without a linked project, kane writes the tests itself ([No tests yet](#no-tests-yet)).

Impact compares the PR's diff with the requirements your tests verify, so for your own tests the repository must be a folder linked to a Test Manager project (it holds `.testmuai/assurance.json`) with its designed tests committed in `.testmuai/tests/*_test.md`. Commit each test's `output-<name>/` directory beside it so CI replays the recorded steps instead of re-authoring them. Linking and designing tests: [shared projects](../../../skill-installer/skills/references/shared-projects.md) and [assurance](../../../docs/user-guide/assurance/overview.md).

### 3. `.github/kane-cli.yml`

Copy [examples/kane-cli.yml](examples/kane-cli.yml) to `.github/kane-cli.yml` on the default branch and set `app.start` and `app.url` to how your app is built and served on the runner. Every key is described in [Configuration](#configuration-githubkane-cliyml).

### 4. A policy file

Copy [examples/checkout-policy.yaml](examples/checkout-policy.yaml) to `.github/kane/checkout-policy.yaml` (or any path you name in `.github/kane-cli.yml`) and adjust the gates. kane-cli judges the run's sealed evidence pack against it, and the verdict sets the `kane-cli / policy` check. Make that check required in your branch protection to block merges on a failed policy.

### 5. The workflow, then the first comment

Copy [examples/kane.yml](examples/kane.yml) to `.github/workflows/kane.yml` on the default branch. Then open a pull request and comment:

```text
@kane-cli does this break checkout?
```

kane reacts with 👀, edits one working comment while it checks impact and runs the tests, then posts its answer with `@you` so you are notified.

## No tests yet

A repository needs no Test Manager project, requirements or tests to start. With `write_tests: true` in `.github/kane-cli.yml`, when none covers a change `@kane-cli check impact` does this instead:

1. Reads the code the PR changes, as it was **before** the PR, and the files that use it. A bug in the PR can't become the expected result
2. Opens the first pages of the running app (8 at most, by following links; it skips links whose words or address suggest signing out, deleting, clearing or cancelling) and writes up to 10 tests (`max_tests`) for what a person can see and do there. The PR's title, description and new lines only help choose what to test. A test that doesn't pass without the PR is written once more
3. Runs them on the app without the PR. A test that fails there keeps only the steps that worked, or is left out
4. Runs the rest with the PR, and a failing one a second time. A test that failed twice also has to pass without the PR once more, so data left by the runs isn't taken for a break

The comment shows each test without and with the PR. `kane-cli / tests` fails when something that worked before fails twice with the PR, or when the app starts without the PR but not with it. It is neutral when kane couldn't finish, a test gave no clear answer, a page shows something different, or there was nothing to test (only docs or new files changed). An intended change to what a page does can also show up as broken: read the test before you act on it.

For the first thing the PR breaks, the comment also shows the page without and with the PR, cut to the part that differs. The `pictures` job in [examples/kane.yml](examples/kane.yml) adds them after the result is posted. GitHub lets a workflow upload a picture only with `contents: write`, so that job is the only one that has it, and it never checks out or runs the PR's code. Whoever can read the repository can see the pictures, so on a public repository everyone can. Without the job, or when the upload fails, the comment comes without pictures.

It is off unless the setting is there; the TestMu AI Cloud GitHub App's setup pull request adds it. It needs `app.start`, because kane has to start both versions. The tests are listed in the comment but not kept, so asking again writes them again and uses credits again. For tests that stay, link a project (step 2 above).

## Check new pull requests without a comment

kane can check each pull request by itself, once, when it is opened or marked ready for review. It does what `@kane-cli check impact` does, so with `auto_continue: false` it lists the tests and waits. After a later push, comment to check again.

With the TestMu AI Cloud GitHub App this is a choice on the integrations page, and its setup pull request adds it. In a workflow of your own, add the event and let it through the `kane` job's `if`:

```yaml
on:
  pull_request:
    types: [opened, ready_for_review]

jobs:
  kane:
    if: >-
      (github.event_name == 'pull_request' && !github.event.pull_request.draft &&
      github.event.pull_request.user.type != 'Bot' &&
      github.event.pull_request.head.repo.full_name == github.repository) ||
      (github.event.comment.user.type != 'Bot' && contains(github.event.comment.body, '@kane-cli'))
```

To turn it off, remove the event. kane skips drafts, pull requests from forks or by bots, and authors who aren't in `access.run`. GitHub starts no workflow for a pull request with merge conflicts. With `auth: oidc`, kane also skips a pull request that changes `.github/workflows/kane.yml`; a comment still works there. Each check uses runner minutes, and credits when kane writes tests.

## What `@kane-cli` understands

Write `@kane-cli` at the start of a line, then ask in your own words. kane answers questions about the pull request and its linked Test Manager project, and starts work with these:

| Ask | What happens |
|---|---|
| `@kane-cli check impact` / `@kane-cli does this break checkout?` | Lists the tests the change affects, with the judge's reason for each. With `auto_continue: true` it runs them straight away. With no test for the change, kane [writes some](#no-tests-yet) |
| `@kane-cli go ahead` / `@kane-cli run them` | Runs the impacted tests on the PR's build |
| `@kane-cli rerun the failed ones` | Runs only the tests that failed last time |
| `@kane-cli run them with the checkout policy` | Runs and judges against a named policy from `policies:` |
| `@kane-cli run the "Apply a promo code" tests` | Runs any designed test of the linked project on the PR's build. A test that isn't committed in the branch is pulled first with `kane-cli context pull --use-case` |
| `@kane-cli why did <test> fail?` | Answers from the last run's results without running anything |
| `@kane-cli what does this PR change?` | Reads the PR's description, changed files and diff, and answers |
| `@kane-cli help` | Lists what kane can do |

A check or a run is work that outlasts the reply: kane says it has started, and posts the result with its answer when the work is done. One request starts at most one test run per job.

When the conversation can't be reached (or the credentials are empty, or the repository links no project), kane falls back to word rules: `help`; `go ahead` / `run` / `rerun` (with `fail` → the failed tests); `test this PR`; `check` / `impact` / `break` / `affect`. Anything else gets a short reply; with no linked project it says that questions need one. When the conversation couldn't be reached, the reply carries the note *kane's reader was unavailable; matched by keywords*, and the job log carries a warning when an admin needs to fix the credentials.

Who may ask and who may run is set by `access` in `.github/kane-cli.yml`. Anyone else gets a one-line refusal. A comment edited to add `@kane-cli` does not trigger a run (GitHub sends no event for it); post a new comment instead.

## Inputs

| Input | Required | Default | Description |
|---|---|---|---|
| `auth` | no | `secrets` | `secrets`: sign in with `username` and `access-key`. `oidc`: no secrets, see Setup step 1 |
| `exchange-url` | no | | The Kane exchange for `oidc`; empty uses the one for `kane-env` |
| `username` | with `secrets` | | TestMu AI username (`secrets.LT_USERNAME`) |
| `access-key` | with `secrets` | | TestMu AI access key (`secrets.LT_ACCESS_KEY`) |
| `phase` | no | `run` | `run` answers the comment, checks impact and runs tests. `report` posts a run's result and completes the checks; call it after uploading the evidence pack so the result can link to it. `pictures` adds the before and after screenshots, in a job of its own |
| `github-token` | no | `github.token` | Token for reading the PR and writing comments, reactions and checks |
| `kane-cli-version` | no | `latest` | Version of `@testmuai/kane-cli` to install. Ignored when `kane-cli` is set |
| `kane-cli` | no | `""` | A kane-cli command to use instead of installing one, e.g. `/opt/kane/bin/kane-cli`. Split like a shell would, never run through one |
| `kane-env` | no | `prod` | TestMu AI environment kane-cli signs in to. Also picks the default `conversation-url` |
| `conversation-url` | no | `""` | Base URL of kane's conversation API, ending in `/v1`. Empty uses the kane controller for `kane-env`: `https://kaneai-api.lambdatest.com/v16-controller/v1` |
| `impact-base-url` | no | `""` | Advanced: point only the impact step at another controller. Leave empty |
| `mention` | no | `@kane-cli` | The trigger word. The workflow's job-level `if` must test for the same word |
| `bot-login` | no | `github-actions[bot]` | The login `github-token` writes as, so kane recognises its own comments. Change it with a GitHub App or user token |
| `pipeline` | no | `true` | `false` is a dry run: kane says what it would do and runs nothing |
| `pr-path` | no | `pr` | Where the workflow checked out the PR head, relative to the workspace |
| `artifact-id` | no | `""` | `report` phase: the evidence artifact's id (`actions/upload-artifact`'s `artifact-id` output) |
| `pictures-path` | no | `""` | `pictures` phase: the `pictures` folder of the downloaded run log |
| `node-version` | no | `24` | Node.js version for the action and kane-cli (20 or newer) |
| `install-chrome` | no | `true` | Install Chrome (stable) with `browser-actions/setup-chrome` and export `KANE_CLI_CHROME_PATH`. Set `false` when the runner already has Chrome |

## Outputs

| Output | Description |
|---|---|
| `evidence-path` | `run` phase: the sealed evidence pack of the turn that ran tests, for `actions/upload-artifact`. Empty when nothing ran |
| `logs-path` | `run` phase: kane-cli's raw `testrun` NDJSON for that turn. Empty when nothing ran |
| `pictures` | `run` phase: `true` when the run log holds screenshots for the comment |

## Evidence viewer artifact

The report step also publishes the evidence pack to the pull request's Artifacts tab (a GitHub preview feature): the Evidence Viewer from evidence.lambdatest.com, fetched when the job runs, with the pack built in, so reviewers open it without downloading anything. It is skipped when the upload would be over 9.5 MB. The result comment is posted first and gains a link to the viewer, next to the evidence pack, once it is published; if publishing fails the comment stays as it is. Each workflow run publishes its own viewer, named `kane-evidence-viewer-<run id>-<attempt>`.

## Checks

| Check | Conclusion |
|---|---|
| `kane-cli / tests` | Success when every test that ran passed; failure on any failed test or an error; neutral when nothing ran; cancelled when the job stopped mid-run |
| `kane-cli / policy` | Created only when a policy verdict came back: success on `pass`, failure otherwise. A missing verdict never turns it green or red |

## Configuration: `.github/kane-cli.yml`

kane reads this file from the default branch on every run, so a pull request cannot change who may run tests or which policy applies. A missing file uses the defaults below; an invalid one gets a reply naming the bad key.

| Key | Default | Meaning |
|---|---|---|
| `version` | `1` | Must be `1` |
| `access.ask` | `[OWNER, MEMBER, COLLABORATOR]` | GitHub author associations that may ask kane. When the list allows `MEMBER`, a commenter with write access or above counts as `MEMBER` |
| `access.run` | `[OWNER, MEMBER, COLLABORATOR]` | Associations that may make kane run tests |
| `policies` | `{}` | Named policies a request can pick: `name: path` |
| `policy` | none | The policy file every run is judged against. Applied only when the installed kane-cli has `testrun run --policy` |
| `intro` | `true` | `true`: kane leaves a note on each new PR (opened, reopened, or marked ready for review) with what it changes, the linked project and policy, and what to ask. Built from the PR and these files, with no sign-in and no credits. `false`: no note |
| `write_tests` | `false` | `true`: when no test covers a change, kane [writes some](#no-tests-yet). It sends code to TestMu AI and uses credits |
| `max_tests` | `10` | The most tests kane writes for one pull request (1 to 15). Each takes about a minute and a half per run, and runs at least twice, so more tests take longer and use more credits |
| `auto_continue` | `true` | `true`: an impact check runs the impacted tests straight away. `false`: kane lists them and waits for `go ahead` |
| `heal` | `true` | `true` lets adaptive heal re-record a step that no longer matches the page; a healed test is marked 🩹 in the comment. `false` passes `--no-adaptive-heal`, so the gate reports what it saw |
| `parallel` | `1` | Tests run at once on the runner (1 to 8), one Chrome each |
| `app.start` | none | Command that builds and serves the PR's app from the PR checkout. Without `app`, tests run against their own `url:` |
| `app.url` | `http://127.0.0.1:3000` | Where the app answers. Every test opens this URL first (`--override-start-url`) |
| `app.ready_path` | `/` | Path polled until the app answers |
| `app.timeout_seconds` | `60` | How long to wait for the app (1 to 900). Allow for the build |

The app runs with its own empty home directory and none of the job's secrets or tokens in its environment, and is stopped when the job ends.

### When the app needs more to start

Pass a value under `env:` on the workflow's `phase: run` step, and use it in `app.start`. The pull request's code can read what you pass, so use test values and read-only tokens.

| The app needs | On the `phase: run` step | At the start of `app.start` |
|---|---|---|
| A private npm package | `NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}` | `npm config set //npm.pkg.github.com/:_authToken "$NODE_AUTH_TOKEN" &&` |
| A settings file | | `cp .env.example .env &&` |
| An environment variable | `API_URL: ${{ secrets.API_URL }}` | |

When the app's output names one of these, kane's comment says which and where to add it.

kane can't be given an account to sign in with yet. It checks pages behind a login only when the code it reads has a test account; otherwise the comment names what was missing, and the check is neutral unless something broke.

## Runners

The examples use `ubuntu-latest`: the app under test is built and started on the runner, and Chrome is installed by the action. On a self-hosted runner, keep `install-chrome: "true"` or point `KANE_CLI_CHROME_PATH` at Chrome, make sure `app.url`'s port is free, and expect kane to wait while another kane-cli test run on the same machine finishes.

## Security

- **The PR's code runs on the runner.** `app.start` builds and serves the pull request's own code, as the runner user. Only people listed in `access.run` can make that happen, by a comment or, when the workflow checks new pull requests, by opening one, and kane refuses on pull requests from forks (the workflow carries secrets). Keep **Run workflows from fork pull requests** off for private repositories, and use an ephemeral runner (such as `ubuntu-latest`) rather than a long-lived machine that holds other credentials.
- **The policy comes from the default branch.** The workflow's first checkout is the default branch by name, and kane reads `.github/kane-cli.yml` and the policy files from there, never from the PR.
- **Secrets stay out of the app.** kane-cli signs in from flags into a per-job home directory that is removed when the job ends; the PR's app gets a separate home and an environment without `LT_*`, `GITHUB_TOKEN`, `ACTIONS_*` or the runner's output files. It does see what you pass under `env:` on the step yourself.
- kane's conversation receives the comment, the asker's login and association, the repository, PR number and head commit, and the linked project's id, authenticated with your TestMu AI credentials. It reads the PR's description, changed files and diff, test results and the list of tests only when its tools ask for them; those tools run inside the action, on the runner, and check `access` themselves, so the conversation can never run a test the asker may not run.

- When kane writes tests, it sends to TestMu AI, with your TestMu AI credentials: the changed code and files that use it as they are before the PR, the PR's title, description and new lines, the text and form field values of the app's first pages (never a password field's), and, when a test is written again, what happened when it ran. Large files are cut or left out. Text that differs on those pages is shown in the comment. None of this happens unless `write_tests: true` is set. Set `auto_continue: false` to be asked first.

## Development

The action is plain Node.js (20+) with one dependency, `yaml`. Run its unit tests with:

```bash
cd integrations/github-action/kane-cli-pr
npm ci
npm test
```

The tools the conversation may call live in `conversation-pack/` (one JSON file per tool, a guide and the rules). `npm run pack:register` rebuilds `src/conversation/pack.json` from them and prints its sha256 hash; kane's controller accepts only packs whose hash it lists, so a changed tool needs its new hash listed before a release. `npm test` fails when `pack.json` is out of date.

The `kane-cli-pr check` workflow ([.github/workflows/kane-cli-pr-check.yml](../../../.github/workflows/kane-cli-pr-check.yml)) runs the same tests on every pull request that touches the action, and on demand from the Actions tab. `SNAPSHOT_UPDATE=1 npm test` rewrites the final-comment snapshots in `test/snapshots/`; review the diff before committing.

### Releasing

Releases are git tags made by the `kane-cli-pr release` workflow ([.github/workflows/kane-cli-pr-release.yml](../../../.github/workflows/kane-cli-pr-release.yml)), started from the Actions tab on `main`. The action has no GitHub releases: that page is kane-cli's.

1. Add a `## <version>` section to [CHANGELOG.md](CHANGELOG.md) in the pull request. If the tool pack changed, get its new hash listed by kane's controller first, and keep the old hash listed for the versions still in use.
2. After the merge, run the workflow with `release` and the version. It runs the tests and creates `kane-cli-pr-v<version>`. Nobody on `kane-cli-pr-v1` is moved yet.
3. Try that exact tag on a pull request, then run the workflow with `promote` and the same version. `kane-cli-pr-v1` now points to it.

To roll back, `promote` the previous version. A change that makes people edit their workflow or `.github/kane-cli.yml` is a new major version. A stable release is refused while this README or the example workflow names any ref other than its major tag.

## Versioning

| Ref | What you get |
|---|---|
| `kane-cli-pr-v1` | The current 1.x: fixes and new features, nothing that breaks your setup |
| `kane-cli-pr-v1.2.0` | Exactly that version, for good |
| `main` | Unreleased changes |

These tags exist from the first release on; [CHANGELOG.md](CHANGELOG.md) lists what each version changed.
