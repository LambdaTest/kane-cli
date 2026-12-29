<!-- Read this before you run designed tests (files with an `assurance:` block) in a folder linked to a shared project, or when one of them stopped with a TEST_* code. -->

# Designed tests in a shared project (kane-cli 0.10.0+)

In a folder linked to a shared project (`shared-projects.md`), a designed test (its file sits directly in `.testmuai/tests/`
and carries an `assurance:` block) runs **on its scenario's Test Manager case**. Before the browser opens, kane-cli finds
that case from the test's `id` and `base`.

| The test here | What its run does | Cost |
|---|---|---|
| no `output-<test>/` beside it (never run in this folder: just saved, or pulled) | a **first run**: it attaches a new KaneAI test to the case and writes every step in a real browser, then commits it | minutes, and about 30–85 credits per test (each input it checks is its own browser run); tell the person before running it |
| has `output-<test>/` from a first run here that finished | a **replay** of the recorded steps; a step whose text changed since the recording (edited here, or replaced by a save or a pull) is written again, as on a first run | a few credits; more for each step written again |
| a replayed step fails | **heal**: it rewrites from that step, up to 3 times, then the whole test | about a first run's cost |

- Before a first run, tell the person how many tests will write their steps and the likely cost
  (`shared-projects.md` §4), and let them choose. Don't add `--no-adaptive-heal`, `--author` or other flags that change
  what the run does on your own (`--headless` from the watch preference is fine); heal is on by default.
- **Credits.** A local run's own stream carries no credits total: note `kane-cli balance`
  before the run and again after it, and give the person the difference. (A `--remote` run's `testrun_summary.totals.creditsConsumed`,
  when present, adds up what the grid's runs reported.)
- Run the files a save or a pull named: `kane-cli testrun run <files> --agent`. A bare `testrun run` takes
  every `*_test.md` here, and a folder that also holds a `kane-cli run` test saved to another project (the profile's)
  refuses `PROJECT_MISMATCH` (`references/testrun.md` §Preflight).
- A designed test moved into a subfolder of `.testmuai/tests/` runs as an ordinary test, off its case, and doesn't count.
- **Counting.** A finished run counts toward the project's coverage once Test Manager has its evidence; `cover` can take
  up to 5 minutes to show it. The run's own `coverage` event (`computed_by: "project"`) shows what this run reached
  when its `status` is `written`; any other status has no figure yet (`cards.md` §8).
- **A test that can't run on its case** stops before the browser, and its member ends `failed`; in agent mode its
  `failure.message` says why. That test's own log (`log_path`) holds the refusal as an `error` event with its `code` and
  a `remedy`; for a missing or gone case the remedy names the session to save (add `--yes --mode agent`). When it names
  none, run `kane-cli context sessions --mode agent` and find the person's session. The codes and what to do:

| Code | Means | Do |
|---|---|---|
| `TEST_CASE_MISSING` | the design that made this test was never saved, so it has no case | save that session: `kane-cli context sessions save <sid> --yes --mode agent` (the person's own session) |
| `TEST_CASE_GONE` | its case was deleted or moved to another project in Test Manager | save the session that designed it again: `kane-cli context sessions save <sid> --yes --mode agent` (free; it makes a new case) |
| `TEST_CASE_ARCHIVED` | its case is archived in Test Manager | ask the person to restore the case in Test Manager, then run the test again |
| `TEST_NOT_IN_PROJECT` | the test isn't in this folder's project, the project has no work yet, or the design it came from can't be saved any more | do what the refusal's message says: run it in the folder linked to its own project, or design the use case again on the person's word (`kane-cli design tests --use-case <uc> --force --mode agent`; add `--allow-unreviewed` when the use-case is still proposed) |
| `TEST_MANAGER_OUTDATED` | Test Manager can't attach this run (for example a device target: it attaches web runs only), or it made a case of its own for the run | a device target: run it on desktop web. Otherwise tell the person Test Manager needs an update before this test can run, and give the support id |
| `TEST_CASE_ATTACH_FAILED`, `TEST_RUN_NOT_SAVED` | the run couldn't be recorded on the case (the verdict stands for the second) | try once more; then give the person the support id |
| `PROJECT_NO_ACCESS`, `ASSURANCE_OFF`, `CREDENTIALS_MISSING`, `CREDENTIALS_REJECTED`, `CONNECTION_FAILED` | the case lookup on a first run failed | `agent-contract.md` |

- In a terminal the person sees only "failed" for such a member; the reason is in that member's own log (the
  `log_path` of its end event, `testrun_member_end` or `testrun_authored_member_end`). Read it before you report the
  failure.
- **With `--remote`**, every designed test's case is looked up on this machine before anything is sent (`--dry-run`
  too). If any test would stop, nothing is sent: each such test arrives as one `remote_error` with the code above,
  `detail` naming the file, and its `remedy`, then `testrun_done` failed and exit `2`. Fix those tests, or leave them out with `--match`
  or `--tags`.
