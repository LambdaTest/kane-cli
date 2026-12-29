<!-- Read this when a saved test's result needs explaining: why a step was authored, replayed or healed, what a `Check failed`, `Repair refused`, `Not observed` or `Stopped` message means, or whether to edit the test, re-record it or report a bug. Behaviour marked (0.11.1+) is different on earlier releases. -->

# Replay and heal: read a saved test's result

Each step of a `_test.md` runs in one of three ways. A one-off `kane-cli run` is always authored.

| | When | Cost |
|---|---|---|
| **Authored** | The step has no recording, its text or its `yaml` block changed, an earlier step in the file is authored, or `--author` | Minutes, most credits |
| **Replayed** | The recording in `output-<name>/` still matches the step | Seconds, few credits or none |
| **Healed** | A replayed step can't be done as recorded any more | Like authoring, for the steps it writes |

- An authored step is judged on its checks and on doing what it says (`references/debug.md`, **A first run checks itself**). *(0.11.1+)* So is a healed step.
- A replay is a real run: it clicks, types and submits again, and every check is read again.
- Heal is off on real devices, with `--no-adaptive-heal`, and for replay-only steps (`@api`, `@db` and the like). There, a replayed step that fails, fails the test.

## What heals and what fails (0.11.1+)

A heal repairs how a step is done, not what it has to prove.

| What happened | Result |
|---|---|
| A control moved or was renamed, or a menu or cookie banner is in the way | Heals, with the same control only |
| What a check looks for can't be found | Heals if it is found, fails if not |
| A check on a value the author wrote is false (also a value from `{{name}}` or `${name}`) | Fails, with both values |
| A check is false on a value the step doesn't give | Judged on the step's own words: heals, or fails and asks for the value |
| The control is gone, or the repair would do or check less than the recording | Fails |
| The app is down, answers 500 or above, or shows a sign-in page the test doesn't expect (web), or the credits ran out | Stops, with no repair |

Up to 0.11.0, a false check could be healed too, so a test that passed there can fail now. Steps recorded before 0.11.0, or healed by 0.11.0, can still heal the old way until they are recorded again with `--author`.

## Read the result

Under `--agent`, on each `test_md_step_end`: `status`, `how` (`replayed` or `written`), and *(0.11.1+)* `reason` when it failed or `note` when it passed. `Result.md` has the same text as `Reason:` and `Note:`. `test_md_summary` has `adaptive_heal.triggered`. In a suite, use the member's `failure.message`, then its `log_path`. A failed or stopped test exits `1`, and a healed one exits `0`.

| Text | Tell the person | Then |
|---|---|---|
| `Passed after repair: <what changed>` | It passed, and what changed in the app | Ask whether that change was meant. If so, offer to commit `output-<name>/` |
| `Check failed: … expected "…", the page shows "…"` | Both values | Find out which one is right. App wrong: a product bug. Test out of date: offer to edit the step |
| `… the step does not say which value to expect` | The step is too vague to judge | Offer to write the value in the step |
| `Step N looks wrong: it opened …, the recording opened …` | An earlier step led to another page | Look at step N before the failed one |
| `Repair refused: <why>` | The flow changed too much to repair safely | If the change was meant, offer to edit the step to the new flow |
| `Not observed: … wasn't found on the page` | What the check needs isn't there | Look at the screenshot, then at the app or the wording |
| `Stopped: <why>` | The app wasn't tested, and why | Fix that (the app, the sign-in, the credits) and run again. Don't edit the test |

## Rules

- **Never make a failure pass by weakening the test.** Don't drop a check, change an expected value, or add `--author` to get a pass. Do it only when the person says that the app was meant to change.
- **Don't rerun a `Check failed` or `Repair refused` unchanged.** It fails again. A `Stopped` run is the one to run again, once its cause is fixed.
- **A heal starts again from step 1.** Earlier steps run again, so an order or a form can be sent more than once. Say so before you run a test with side effects against anything but a test environment.
- **A step that failed keeps its old recording.** A step that healed has a new one, also when a later step failed: check `git diff` on `output-<name>/` before you commit.
- **Write checks that can be judged:** the value and its place, `verify the Total row shows $42.00`, not `verify the total is correct`.
- **When a changed page should fail the build**, offer `--no-adaptive-heal`, or a policy gate on `metrics.heal.healed_tests` (`references/policy.md`).
