# Changelog

What changed in the kane-cli-pr action. Each version is the tag `kane-cli-pr-v<version>`; `kane-cli-pr-v1` is the current 1.x. kane-cli's own changes are in [the repository's changelog](../../../CHANGELOG.md).

## 1.2.0

kane works on a pull request with no tests, and no Test Manager project, set up.

- With the new setting `write_tests: true`, when no test covers a change kane writes up to 10 from the code the PR touches (`max_tests` changes the limit), runs them without and with the PR, and says what the PR breaks.
- kane can check a new pull request once without a comment. The workflow turns it on: see [Check new pull requests without a comment](README.md#check-new-pull-requests-without-a-comment). Existing workflows stay as they are.
- kane opens the app's first pages without and with the PR, and the comment names a page that shows something different. The check is then neutral unless something broke.
- A test that fails without the PR is written once more. If it still fails it is left out, and a failure with the PR counts only when a second run fails too and the test still passes without the PR.
- When the app can't start for want of a private package's token, a settings file or environment variables, the comment names it and says where to add it.
- A test that needs a value kane doesn't have, such as an account to sign in with, isn't run. The comment names the value, and the check is neutral unless something broke.
- For the first thing the PR breaks, the comment shows the page without and with the PR. This needs the new `pictures` job from `examples/kane.yml`; it is the only job with `contents: write`, and it never runs the PR's code.
- With `auth: oidc`, a run that takes longer than an hour no longer loses its sign-in.
- `rerun the failed ones` after such a run writes and runs the tests again.
- With no linked project, `test this PR` works, and a question about the last run no longer starts a new one.
- With `auto_continue: false`, a question after a new push no longer runs tests.
- The note on a new PR no longer asks for a linked project.
- Shorter comments: an answer that ran nothing ends with one Next line, and Try next no longer repeats what kane can do.
- `write_tests` is off by default, so nothing changes for a repository that doesn't set it. It needs `app.start` in `.github/kane-cli.yml`. The tests are not kept.

## 1.1.0

A new look for kane's comments, tests named by their Test Manager case, and a note on each new PR.

### Comments

- A small scorecard at the top right replaces the badges: impacted, new, failing or passing, healed, policy.
- The ask is quoted on one line, naming who asked without notifying them.
- A judged run opens with an alert: a red "Merge blocked" when the policy failed, a green "Clear to merge" when it passed.
- A run with failures lists what to do before merging, as a checklist.
- Tests and Policy are folded, with the counts and the result in each title. Above a run report, kane's answer keeps its first paragraph; the rest is folded.
- Status marks are small line icons in GitHub's alert colours, also in kane's own answer.
- Every comment ends with Try next: up to three asks that fit what just happened.
- Charts are horizontal bars in blue, with failing verdicts in red and the value on each bar, readable on GitHub's light and dark themes.

### Test Manager cases

- Tests are named by their Test Manager case (`TC-123`), linked to the case page, in the report, the progress lines and kane's answer.
- New input `test-manager-url` for a Test Manager at another address.

### A note on each new PR

- kane leaves one note on a new PR (opened, reopened, or marked ready for review): what it changes, the linked project and policy, and what to ask. It needs no sign-in and no credits.
- `intro: false` in `.github/kane-cli.yml` turns it off. The example workflow adds the `pull_request` event and a small `intro` job; a repo needs both to get the note.

## 1.0.1

- `auth: oidc` on prod uses the sign-in exchange's new address.
- Fixed: `@kane-cli show the results as a chart` draws the last run's results.
- Removed the `impact.judge` setting: `false` made every impact check fail. A `.github/kane-cli.yml` that still has it keeps working, and the setting is ignored.

## 1.0.0

The first release.

- Answers `@kane-cli` comments on a pull request in one conversation per pull request, and falls back to simple word rules when the conversation can't be reached.
- Finds the tests a change affects, runs them against the pull request's own build, and can run any other test of the linked project.
- Posts results with the evidence pack, tables and charts, a policy verdict, and the checks `kane-cli / tests` and `kane-cli / policy`.
- Signs in with repository secrets, or without any through the TestMu AI Cloud GitHub App (`auth: oidc`).
