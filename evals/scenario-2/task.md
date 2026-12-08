# Why is the release build red?

A developer messages you: "The release build went red on the Kane suite step, but the log looks like every test passed. What happened, and what do I do?"

The CI job's Kane CLI output is in `resources/`: the run's output (`ci-output.ndjson`), the command, exit code and last stderr lines (`ci-meta.txt`), and the release policy's verdict file (`release-gate.verdict.json`).

Write `RESULT.md`: your reply to the developer, as you would post it in chat.
