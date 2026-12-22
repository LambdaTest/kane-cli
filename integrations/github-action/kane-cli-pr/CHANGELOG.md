# Changelog

What changed in the kane-cli-pr action. Each version is the tag `kane-cli-pr-v<version>`; `kane-cli-pr-v1` is the current 1.x. kane-cli's own changes are in [the repository's changelog](../../../CHANGELOG.md).

## 1.1.0

A new look for kane's comments, tests named by their Test Manager case, a note on each new PR, and `@KaneAI` as the default trigger word.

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

### Trigger word

- kane now answers `@KaneAI` by default. **A repo that uses `@kane-cli` must set `mention: "@kane-cli"` on every kane step**, or comments with `@kane-cli` go unanswered after this release.
- The `mention` input takes `@KaneAI` (the default) or `@kane-cli`, in any case. Any other value warns and uses `@KaneAI`.
- kane answers only the chosen word, and its comments, hints, fallback lines and note on new PRs all name it; any other trigger word in its answers is rewritten to it. Set the same value on every kane step.
- The example workflow's `if` starts the job for either word.

## 1.0.1

- `auth: oidc` on prod uses the sign-in exchange's new address.
- Fixed: `@kane-cli show the results as a chart` draws the last run's results.
- Removed the `impact.judge` setting: `false` made every impact check fail. A `.github/kane-cli.yml` that still has it keeps working, and the setting is ignored.

## 1.0.0

The first release.

- Answers `@kane-cli` comments on a pull request in one conversation per pull request, and falls back to simple word rules when the conversation can't be reached.
- Finds the tests a change affects, runs them against the pull request's own build, and can run any other test of the linked project.
- Posts results with the evidence pack, tables and charts, a policy verdict, and the checks `kane-cli / tests` and `kane-cli / policy`.
- Signs in with repository secrets, or without any through the Kane GitHub App (`auth: oidc`).
