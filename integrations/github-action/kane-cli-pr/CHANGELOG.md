# Changelog

What changed in the kane-cli-pr action. Each version is the tag `kane-cli-pr-v<version>`; `kane-cli-pr-v1` is the current 1.x. kane-cli's own changes are in [the repository's changelog](../../../CHANGELOG.md).

## 1.1.0

A new look for kane's comments.

- The ask is quoted at the top like a GitHub quote reply, naming who asked without notifying them.
- A judged run opens with an alert: a red "Merge blocked" when the policy failed, a green "Clear to merge" when it passed.
- The badges are now a scorecard (impacted, new, failing or passing, healed, policy), and a run with failures lists what to do before merging.
- Status marks are small line icons instead of emoji. Only the policy gates that didn't pass are shown; the rest, and the policy file, are folded.
- Every comment ends with Try next: up to three `@kane-cli` asks that fit what just happened.
- Charts are horizontal bars in blue, with failing verdicts in red and the value on each bar, readable on GitHub's light and dark themes.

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
