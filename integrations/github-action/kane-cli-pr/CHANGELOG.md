# Changelog

What changed in the kane-cli-pr action. Each version is the tag `kane-cli-pr-v<version>`; `kane-cli-pr-v1` is the current 1.x. kane-cli's own changes are in [the repository's changelog](../../../CHANGELOG.md).

## 1.1.0

- kane answers `@KaneAI` (and `@kane`) on pull requests, and its hints show `@KaneAI`. `@kane-cli` still works, so a workflow set up before keeps answering.
- The `mention` input takes several words, space or comma separated.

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
