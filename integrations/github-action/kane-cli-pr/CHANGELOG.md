# Changelog

What changed in the kane-cli-pr action. Each version is the tag `kane-cli-pr-v<version>`; `kane-cli-pr-v1` is the current 1.x. kane-cli's own changes are in [the repository's changelog](../../../CHANGELOG.md).

## 1.0.1

- Fixed: `auth: oidc` signs in through the right address on prod. In 1.0.0 it failed unless `exchange-url` was set.

## 1.0.0

The first release.

- Answers `@kane-cli` comments on a pull request in one conversation per pull request, and falls back to simple word rules when the conversation can't be reached.
- Finds the tests a change affects, runs them against the pull request's own build, and can run any other test of the linked project.
- Posts results with the evidence pack, tables and charts, a policy verdict, and the checks `kane-cli / tests` and `kane-cli / policy`.
- Signs in with repository secrets, or without any through the Kane GitHub App (`auth: oidc`).
