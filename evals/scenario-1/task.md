# Gate releases on the Kane suite

Our end-to-end tests are Kane CLI tests in `tests/kane/` (see `resources/README.md` and the files under `resources/tests/kane/`, which are a copy of them). The release manager wants a CI step that runs the whole suite on every release branch and blocks the release unless:

1. no test fails,
2. the tests tagged `checkout` pass at a rate of at least 95%, and
3. every test actually checks something (a test with no assertion must block the release).

A test that only passed after Kane had to heal a step should not block the release, but it should show up as a warning.

Write:

- `ci/kane-release.sh`: the bash script the CI job runs from the repository root,
- any configuration file the script needs, under `ci/`, and
- `ci/NOTES.md`: a short note for the release manager on how the CI job decides pass or block, and how to tell "a test failed" apart from "the tests passed but a release rule failed".

Kane CLI is not installed in this environment, so do not try to run it.
