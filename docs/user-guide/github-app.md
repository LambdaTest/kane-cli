# kane-cli on GitHub pull requests

<!-- release: needs kane-cli-pr 1.2.0 (tests written for a pull request that has none, the page without and with the change) -->

kane-cli tests a pull request when someone comments `@kane-cli` on it. kane-cli works out which of your team's existing tests the change affects, starts the pull request's own build on a GitHub runner, runs those tests in Chrome, and answers in the pull request with the results, the sealed evidence pack, a policy verdict and two checks you can require before merge.

This page is the integration guide: how the pieces fit, how to set a repository up, what to write in a comment, and worked examples. Every input and output of the underlying GitHub Action is listed in the [kane-cli-pr README](../../integrations/github-action/kane-cli-pr/README.md).

- [How it works](#how-it-works)
- [Before you start](#before-you-start)
- [Set up with the TestMu AI Cloud GitHub App](#set-up-with-the-testmu-ai-cloud-github-app)
- [Set up without the App](#set-up-without-the-app)
- [What to write in a comment](#what-to-write-in-a-comment)
- [Examples](#examples)
- [Results, checks and evidence](#results-checks-and-evidence)
- [Configuration](#configuration)
- [Security](#security)
- [Troubleshooting](#troubleshooting)

## How it works

1. A reviewer posts a new comment on a pull request that starts a line with `@kane-cli`.
2. The `kane-cli` workflow in the repository starts on a GitHub runner. Comments from bots, and comments without the trigger word, never start a job.
3. kane-cli reads the comment in one conversation per pull request, so a later comment carries on where the earlier one left off.
4. To check impact, Kane CLI runs `kane-cli context impact` on the pull request's diff. It names the tests the change affects, with a reason for each, and splits them into **impacted** (the test exists on the base branch) and **new in this PR**.
5. The workflow starts the pull request's app with the `app.start` command from `.github/kane-cli.yml`. Kane CLI then runs the tests against that build with `kane-cli testrun run --override-start-url <app.url> --policy <policy>`.
6. While it works, kane-cli edits one comment with live progress. It then posts the result and completes the checks `kane-cli / tests` and `kane-cli / policy`.
7. The sealed evidence pack is uploaded as a workflow artifact and linked to the hosted viewer at https://evidence.lambdatest.com.

When a pull request opens, kane-cli also leaves one note on it: what the pull request changes, the linked project and policy, and what to ask. See [The note on a new pull request](#the-note-on-a-new-pull-request).

The tests are the ones your team designed in Test Manager. When none of them covers the change, or the repository has no tests or project yet, kane-cli can write its own.

### When there are no tests for the change

With `write_tests: true` in `.github/kane-cli.yml`, kane-cli writes up to 3 tests from the code the pull request touches, runs them on the app without the pull request and then with it, and says what the pull request breaks. A failure counts only when a second run fails too and the test still passes without the pull request. The tests are not kept.

- **Code is sent to TestMu AI.** To write the tests, kane-cli sends the changed files, the files that use them, the pull request's title, description and new lines, and the text and form field values of the app's first pages. Set `auto_continue: false` in `.github/kane-cli.yml` to be asked first.
- **The check is red only for a break:** something that worked before fails, or the app no longer starts. It is neutral when kane-cli couldn't finish, a test gave no clear answer or needs a value kane-cli doesn't have, such as an account to sign in with.
- **The comment shows the page without and with the pull request** for the first break. This needs the `pictures` job in the workflow. It is the only job with `contents: write`, and it never runs the pull request's code. A workflow added before 1.2.0 doesn't have it: copy the job, and the `outputs` of the `kane` job, from [examples/kane.yml](../../integrations/github-action/kane-cli-pr/examples/kane.yml).

## Before you start

- A TestMu AI account with KaneAI access.
- Optionally, a Test Manager project that holds the designed tests for the app. See [Shared projects](./assurance/shared-projects.md) to link a folder to a project, and [The assurance lifecycle](./assurance/overview.md) to design tests from your requirements.
- A command that builds and serves the app on a Linux runner, such as `npm ci && npm run build && npm start`.
- For the GitHub App route: an owner of the GitHub organization, who approves the install.
- Kane CLI 0.10.20 or newer on the runner. The default `kane-cli-version: latest` installs it. With an older Kane CLI, the impact check or the test run ends in an error reply on the pull request.

## Set up with the TestMu AI Cloud GitHub App

This is the recommended route. The repository needs no secrets, and replies and checks come from TestMu AI Cloud. Setup takes about 3 minutes per organization.

### 1. Connect GitHub

Open the Integrations page in your TestMu AI account and choose **Connect GitHub**. Pick the repositories kane-cli should test. An owner of the GitHub organization approves the install.

### 2. Link each repository to a Test Manager project (optional)

In the repository table on the Integrations page, choose **Link project** for each repository and pick the Test Manager project that holds its tests.

When the pull request checkout has no `.testmuai/assurance.json`, kane-cli writes one from this link before it runs. A committed `.testmuai/assurance.json` always wins.

### 3. Fill in `app.start`

`app.start` is the command that builds and serves the pull request's app on the runner. Type it yourself, or turn on **Fill in app.start for me**: kane-cli reads build files such as `package.json` or a `Dockerfile` to suggest how the app starts. It never reads `.env` files.

### 4. Review and merge the setup pull request

Choose **Open setup PR**. kane-cli opens a pull request on the repository with the workflow and the kane-cli configuration (`.github/kane-cli.yml`). The setup pull request adds no secrets.

The workflow signs in with `auth: oidc`. Each Kane step trades the job's GitHub OIDC token (`permissions: id-token: write`) at the Kane exchange for a GitHub App token scoped to this repository and a TestMu AI token that lasts one hour. A long run exchanges new tokens before the old ones expire.

The relevant part of the workflow looks like this:

```yaml
permissions:
  contents: read
  id-token: write
  issues: write # only to tell the PR when Kane CLI can't sign in

# ...
      - name: kane-cli
        id: kane
        uses: LambdaTest/kane-cli/integrations/github-action/kane-cli-pr@kane-cli-pr-v1
        with:
          phase: run
          auth: oidc
          pr-path: pr

# ... the two upload steps

      - name: kane-cli report
        if: always()
        uses: LambdaTest/kane-cli/integrations/github-action/kane-cli-pr@kane-cli-pr-v1
        with:
          phase: report
          auth: oidc
          artifact-id: ${{ steps.evidence.outputs.artifact-id }}
```

Both Kane steps need `auth: oidc`, because each one exchanges its own tokens. Merge the setup pull request into the default branch.

### 5. Commit the designed tests (optional)

Impact compares the pull request's diff with the requirements your tests verify. Commit the designed tests in `.testmuai/tests/*_test.md`, and commit each test's `output-<name>/` folder beside it so CI replays the recorded steps instead of authoring them again.

A test that is in the linked project but not committed in the branch can still run: ask for it by name, and kane-cli pulls it first with `kane-cli context pull --use-case`.

### 6. Comment on a pull request

Open a pull request and comment:

```text
@kane-cli does this break checkout?
```

kane-cli reacts with 👀, edits one working comment while it checks impact and runs the tests, then posts its answer and mentions you so you are notified.

## Set up without the App

Without the TestMu AI Cloud GitHub App, the workflow signs in with a TestMu AI username and access key.

1. Add `LT_USERNAME` and `LT_ACCESS_KEY` as repository secrets. The values are on the TestMu AI dashboard under **Settings > Keys**.
2. Copy [examples/kane.yml](../../integrations/github-action/kane-cli-pr/examples/kane.yml) to `.github/workflows/kane.yml` on the default branch.
3. Copy [examples/kane-cli.yml](../../integrations/github-action/kane-cli-pr/examples/kane-cli.yml) to `.github/kane-cli.yml` on the default branch, and set `app.start` and `app.url`.
4. Optionally, copy [examples/checkout-policy.yaml](../../integrations/github-action/kane-cli-pr/examples/checkout-policy.yaml) to `.github/kane/checkout-policy.yaml` and name it in `.github/kane-cli.yml`.
5. Optionally, link the repository folder to a Test Manager project and commit the designed tests, as in step 5 above.

The action signs Kane CLI in with `kane-cli login --username … --access-key …` in a per-job home directory and removes that login when the job ends.

## What to write in a comment

Write `@kane-cli` at the start of a line, then ask in your own words. kane-cli answers questions about the pull request and its linked Test Manager project, and starts work with asks like these. With no linked project it tests the pull request but can't answer questions:

| Ask | What kane-cli does |
|---|---|
| `@kane-cli check impact` | Lists the tests the change affects, with the reason for each. With `auto_continue: true` it runs them straight away |
| `@kane-cli does this break checkout?` | Checks impact for the question, runs the affected tests and answers the question |
| `@kane-cli go ahead` or `@kane-cli run them` | Runs the impacted tests on the pull request's build |
| `@kane-cli rerun the failed ones` | Runs only the tests that failed last time |
| `@kane-cli run them with the checkout policy` | Runs and judges the run against a named policy from `policies:` |
| `@kane-cli run the "Apply a promo code" tests` | Runs any designed test of the linked project on the pull request's build |
| `@kane-cli why did <test> fail?` | Answers from the last run's results without running anything |
| `@kane-cli what does this PR change?` | Reads the pull request's description, changed files and diff, and answers |
| `@kane-cli help` | Lists what kane-cli can do |

A check or a run outlasts the reply: kane-cli says it has started, and posts the result with its answer when the work is done. One comment starts at most one test run per job.

A comment that is edited to add `@kane-cli` does not start a run, because GitHub sends no event for an edit. Post a new comment instead.

## Examples

### Check a risky change before review

A developer changes how the cart limits quantities and wants to know whether checkout still works.

```text
@kane-cli does this break checkout?
```

kane-cli checks impact, runs the affected tests against the pull request's build and answers. A trimmed result:

```markdown
## kane-cli · gate-keeper                 ┌ 4 impacted │ 0 new │ ✕ 2 failing │ ✕ Failed policy ┐

> @octocat · does this break checkout?

> [!CAUTION]
> Merge blocked. 2 of 4 tests failed, so the checkout-pr policy failed.

@octocat Yes, this PR breaks checkout. Every test that reads the subtotal fails.
▸ More from kane

To merge
- [ ] Fix the change, or update TC-111 · Apply SPRING2026 without changing free shipping if the new behaviour is intended
- [ ] All tests pass · required 0 failed, this run 2 failed

▸ Tests · 4 ran · 2 failed
▸ Policy checkout-pr · ✕ failed · 1 of 3 blocking gates failed
▸ Why these tests · the change touches 2 requirements
Evidence · Open the evidence pack

Try next
- @kane-cli rerun the failed ones · after you push a fix
- @kane-cli why did “Apply SPRING2026 without changing free…” fail? · kane reads the evidence
```

Each ▸ is a fold that opens on click.

### See the plan before anything runs

Set `auto_continue: false` in `.github/kane-cli.yml`, then ask for impact only:

```text
@kane-cli check impact
```

kane-cli lists the impacted tests and the tests new in this pull request, with a reason for each, and waits. Reply when the list looks right:

```text
@kane-cli go ahead
```

### Rerun after a fix

After pushing a fix, run only the tests that failed on the last run:

```text
@kane-cli rerun the failed ones
```

### Run a named test that the change did not touch

```text
@kane-cli run the "Apply a promo code" tests
```

If that test is in the linked project but not committed in the branch, kane-cli pulls it first.

### Ask about a failure without running anything

```text
@kane-cli why did "Change the quantity in the bag" fail?
```

kane-cli answers from the last run's results and evidence. No test runs and no runner time is spent on a new run.

### `.github/kane-cli.yml` for a Node.js app

```yaml
version: 1
access:
  ask: [OWNER, MEMBER, COLLABORATOR]
  run: [OWNER, MEMBER, COLLABORATOR]
policies:
  checkout: .github/kane/checkout-policy.yaml
policy: .github/kane/checkout-policy.yaml
auto_continue: true
write_tests: true
heal: true
parallel: 2
app:
  start: npm ci --no-audit --no-fund && npm run build && npm start
  url: http://127.0.0.1:3000
  ready_path: /
  timeout_seconds: 300
```

### `.github/kane-cli.yml` for an app started with Docker Compose

```yaml
version: 1
auto_continue: true
write_tests: true
app:
  start: docker compose up --build
  url: http://127.0.0.1:8080
  ready_path: /health
  timeout_seconds: 600
```

`app.timeout_seconds` is how long kane-cli waits for `app.url` to answer, from 1 to 900 seconds. Allow for the build.

### A policy that blocks merges on any failed checkout test

```yaml
policy: checkout-pr
gates:
  - id: no-broken-tests
    metric: totals.broken
    equals: 0
    severity: blocking
    message: Every checkout test must pass.
  - id: every-test-checks
    metric: metrics.tests_without_checks
    equals: 0
    severity: blocking
    message: Every test must assert something.
  - id: no-healed-tests
    metric: metrics.heal.healed_tests
    max: 0
    severity: warning
    message: A healed test means the UI moved under a recorded step; review the heal.
```

See [Policies and verdicts](./policies.md) for every metric a gate can use.

## Results, checks and evidence

The result comment opens with a small scorecard at the top right (impacted, new in PR, failing or passing, healed, policy) and the question it answers. A run judged by a policy then shows an alert: a red **Merge blocked** when the policy failed, a green **Clear to merge** when it passed. A run with failures lists what to do before merging as a checklist.

Below that, the **Tests**, **Policy** and **Why these tests** sections are folded, with the counts and the result in each title. **Evidence** is one line with the links, and **Try next** suggests up to three follow-up asks. A test that adaptive heal re-recorded is marked as healed.

Each test is named by its Test Manager case, such as `TC-111`, linked to the case page. The case number comes from the impact check and the link from the test's recorded files; a test without either shows its project id instead. When your Test Manager is not at https://test-manager.lambdatest.com, set the action's `test-manager-url` input.

The workflow completes two checks on the pull request's head commit:

| Check | Result |
|---|---|
| `kane-cli / tests` | Success when every test that ran passed. Failure on any failed test or an error. Neutral when nothing ran. Cancelled when the job stopped mid-run |
| `kane-cli / policy` | Created only when a policy verdict came back: success on `pass`, failure otherwise. A missing verdict never turns it green or red |

To block merges on a failed policy, make `kane-cli / policy` a required check in the branch protection rules (or the ruleset) of the default branch. Make `kane-cli / tests` required too if every pull request must pass its tests.

The report step uploads the sealed [evidence pack](./evidence.md) as a workflow artifact and publishes a copy of the Evidence Viewer with the pack built in to the pull request's Artifacts tab, so reviewers can open it without downloading anything. The viewer copy is skipped when the upload would be over 9.5 MB.

## The note on a new pull request

When a pull request is opened, reopened or marked ready for review, kane-cli posts one note on it:

- what the pull request changes: the number of files, the lines added and removed, and the target branch
- the linked Test Manager project, the policy that judges each run, and whether tests run straight after an impact check
- what to ask, as copyable `@kane-cli` comments

A draft gets the note when it is marked ready for review. The note is built from the pull request and the repository's files, so it needs no sign-in and uses no credits. It runs as its own small job (`phase: intro`) on the `pull_request` event, which the example workflow includes. To turn it off, set `intro: false` in `.github/kane-cli.yml`, or remove the `pull_request` event from the workflow.

## Configuration

kane-cli reads `.github/kane-cli.yml` from the default branch on every comment, so a pull request cannot change who may run tests or which policy applies. A missing file uses the defaults; an invalid one gets a reply that names the bad key.

| Key | Default | Meaning |
|---|---|---|
| `intro` | `true` | `true` posts the note on each new pull request; `false` turns it off |
| `access.ask` | `[OWNER, MEMBER, COLLABORATOR]` | Who may ask kane-cli questions. A commenter with write access or above counts as `MEMBER` |
| `access.run` | `[OWNER, MEMBER, COLLABORATOR]` | Who may make kane-cli run tests |
| `policies` | `{}` | Named policies a comment can pick: `name: path` |
| `policy` | none | The policy every run is judged against |
| `write_tests` | `false` | `true` lets kane-cli write tests when none covers a change. It sends code to TestMu AI and uses credits |
| `auto_continue` | `true` | `true` runs the impacted tests straight after an impact check; `false` lists them and waits for `go ahead` |
| `heal` | `true` | `false` turns adaptive heal off, so the gate reports what it saw |
| `parallel` | `1` | Tests run at once on the runner, 1 to 8, one Chrome each |
| `app.start` | none | Builds and serves the pull request's app from the PR checkout. Without `app`, tests run against their own `url:` |
| `app.url` | `http://127.0.0.1:3000` | Where the app answers. Every test opens this URL first |
| `app.ready_path` | `/` | Path polled until the app answers |
| `app.timeout_seconds` | `60` | How long to wait for the app, 1 to 900 |

The workflow inputs (`auth`, `kane-cli-version`, `install-chrome`, `test-manager-url` and the rest) are listed in the [kane-cli-pr README](../../integrations/github-action/kane-cli-pr/README.md#inputs).

## Security

- **The pull request's code runs on the runner.** `app.start` builds and serves the pull request's own code. Only people in `access.run` can make that happen, and kane-cli refuses pull requests from forks. Keep **Run workflows from fork pull requests** off for private repositories, and use an ephemeral runner such as `ubuntu-latest`.
- **The policy comes from the default branch.** The workflow checks out the default branch by name and reads `.github/kane-cli.yml` and the policy files from there, never from the pull request.
- **Secrets stay out of the app.** Kane CLI signs in to a per-job home directory that is removed when the job ends. The app gets its own home directory and an environment without `LT_*`, `GITHUB_TOKEN` or `ACTIONS_*` variables.
- **With the TestMu AI Cloud GitHub App, the repository stores no keys.** Each run trades GitHub's OIDC token for short-lived tokens, and the TestMu AI token lasts one hour.

## Troubleshooting

| What you see | What to do |
|---|---|
| No reply after a comment | Check that the comment is new (an edited comment does not trigger), that it contains `@kane-cli`, and that the workflow file is on the default branch |
| A one-line refusal | The commenter is not in `access.ask` or `access.run` in `.github/kane-cli.yml` |
| A reply that says kane-cli's reader was unavailable and matched by keywords | The conversation service could not be reached, or the credentials are empty. Check the job log for a warning |
| A reply that names something missing, such as a variable or a package token | The app could not start on the runner. Add the value where the reply says |
| An error reply about impact or the test run | The runner has a Kane CLI older than 0.10.20. Use `kane-cli-version: latest` |
| The run waits for the app and times out | Raise `app.timeout_seconds`, and check that `app.url` and `app.ready_path` match how the app serves |
| A reply on the pull request that Kane CLI could not sign in | With `auth: oidc`, the exchange refused the sign-in. Check that the TestMu AI Cloud GitHub App is installed on the repository and that the workflow has `id-token: write` |
| A pull request from a fork gets no run | By design: kane-cli refuses fork pull requests because the workflow runs the pull request's code |

On a self-hosted runner, keep `install-chrome: "true"` or point `KANE_CLI_CHROME_PATH` at Chrome, and make sure the port in `app.url` is free.

## Related

- [kane-cli-pr README](../../integrations/github-action/kane-cli-pr/README.md): every input, output and release ref of the action.
- [CI/CD recipes](./cicd.md): run Kane CLI suites on every push, outside pull request comments.
- [Policies and verdicts](./policies.md): write the gates the `kane-cli / policy` check uses.
- [Evidence packs](./evidence.md): what is inside the pack the result links to.
- [Shared projects](./assurance/shared-projects.md): link a repository folder to a Test Manager project.
