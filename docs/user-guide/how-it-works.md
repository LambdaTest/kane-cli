# How authoring, replay and heal work

kane-cli runs each step of a saved test in one of three ways. An agent works it out the first time (**authoring**). After that the recording is played back (**replay**). When the page has changed and a replayed step breaks, the agent writes that part again (**heal**). This page says what each one does, what passes or fails, and what to do next.

| | Authoring | Replay | Heal |
|---|---|---|---|
| **When** | The step has no recording, or you changed its text | The step has a recording that still matches its text | A replayed step can't be done any more |
| **Who chooses the clicks** | The agent, from your words | Nobody: the recorded actions run again | The agent, for the part that broke |
| **Speed and credits** | Minutes, most credits | Seconds, few credits or none | Like authoring, for the steps it writes |
| **What a pass means** | The agent did what your step says, and its checks held | The recorded actions and checks still work | The step works again, with a new recording |

A one-off `kane-cli run` is always authored. Replay and heal belong to saved tests: `testmd run`, `testrun run`, and saved tests you run from [fullscreen](./fullscreen.md).

## An example

```markdown
# Checkout

## Log in
Log in as {{user}} and verify the dashboard shows.

## Add an item
Search for "headset", open the first result, click "Add to Cart", and verify the cart shows 1 item.

## Pay
Open the cart, click "Checkout", and verify the page shows "Order placed".
```

| What happens | What kane-cli does | Result |
|---|---|---|
| First run | Authors all three steps and saves a recording in `output-checkout/`, next to the file | Passes or fails on your checks |
| Next runs | Replays all three steps | Passes in seconds |
| The app renames Checkout to Buy now | Heals step 3: the agent confirms that it is the same button, and records it | Passes, with the note `Passed after repair` |
| The page no longer shows "Order placed" | Nothing to repair: the check you wrote is false | Fails, and shows what it expected and what the page shows |
| The site answers with a 503 | Loads the page once more, then stops | Fails with `Stopped: the app answered 503 …` |
| You reword step 2 | Replays step 1, and authors steps 2 and 3 again | Passes or fails like a first run |

## Authoring: the first run

The agent reads your step, looks at the page, and acts until the step is done or it runs out of steps (`--max-steps`). You choose the goal and the checks. The agent chooses the clicks, so two first runs of the same step can take different routes.

**A first run also checks its own work** *(0.11.0)*. The step fails when, for example, the run needed an action that your step doesn't mention, typed a different number, or a check quotes text that isn't on the page in exactly those words. The failure says what happened, and usually the fix is in the wording. The full list is in [What a first run checks about itself](./running-tests.md#what-a-first-run-checks-about-itself). From 0.11.1 these checks also run on steps that heal.

## Replay: every run after that

### When a step replays

A step replays when its recording is in `output-<name>/`, its text and its `yaml` settings haven't changed since, and no step before it in the file has to be authored. Otherwise it is authored, and so is every step after it, because each step starts from the page the last one left.

Steps with a marker such as `@api` or `@db` always replay. See [Replay-only steps](./testmd/running.md#replay-policy-and-completion).

### What happens again, and what doesn't

A replay is a real run on your real app. It clicks, types and submits again, so it creates another order or another user each time.

| Done again on every replay | Taken from the recording |
|---|---|
| Every action, in a real browser or on a device | Which actions to take, and in what order |
| Reading the page for each check | What each check compares with |
| Values such as `{{smart.random_email}}` and `{{environment.base_url}}` | The step's own text |
| `@executor` commands and scripts | |
| Which branch of an `@if` to take | |

Most replays use few credits or none. A check that needs an agent to look at the page uses some each time, and so does a heal.

## When a replayed step fails

*(0.11.1)* A heal repairs **how** a step is done, not **what it has to prove**.

| What happened | Result |
|---|---|
| A button moved or was renamed, or a menu or cookie banner is in the way | **Heals.** Another control is used only when it is the same one, renamed or moved |
| What a check looks for can't be found on the page | **Heals** if the agent finds it. Fails if it doesn't |
| A check on a value you wrote is false: the step says `$42`, the page shows `$43` | **Fails**, and shows both values. Values from `{{name}}` and `${name}` count as written by you |
| A check is false on a value that your step doesn't give | The step's own words decide. **Heals** if they still hold on the page, **fails** if they don't, or if they don't say which value to expect |
| The button is gone, and another one leads to a similar page | **Fails** |
| The repair would do less than the recording, check less strictly, or need an action that does more than clear the way | **Fails** with `Repair refused` and the reason |
| Two things are compared, and both are empty now but weren't when recorded | **Fails**: nothing was compared |
| The app can't be reached, answers with a server error (500 or above), or shows a sign-in page that the test doesn't expect *(web)* | **Stops** without a repair |

Two things to know:

- **Tests that passed before can fail now.** Up to 0.11.0, a false check could be repaired too, and the test passed. Now it fails, so look at the values before you change the test.
- **Older recordings can still heal the old way.** That goes for steps recorded before 0.11.0, and for steps that 0.11.0 healed. Run the test once with `--author` to record it again.

### What the messages mean

You see them in `Result.md`, and with `--agent` in `reason` or `note` on the step's `test_md_step_end` event.

| Message | What it means | What to do |
|---|---|---|
| `Passed after repair: …` | The step healed. The message says what changed, for example that a button has a new name | Check that the change in your app was meant, then commit the new recording |
| `Check failed: … expected "…", the page shows "…"` | The app shows another value from the one in the test | If the app is wrong, report the bug. If the value was meant to change, edit the step |
| `… the step does not say which value to expect` | The step's words can't settle the check | Write the value in the step |
| `Step N looks wrong: it opened …, the recording opened …` | An earlier step led to another page | Look at step N first |
| `Repair refused: …` | The agent found a way to go on, but it wasn't the same test any more | If the app's flow has changed, edit the step to describe the new one |
| `Not observed: … wasn't found on the page` | The thing to check isn't there | Check the page, then the wording |
| `Stopped: …` | The app wasn't tested: it was down, answered with an error, or asked for a sign-in, or you're out of credits | Fix that, and run again. Don't change the test |

A failed or stopped test exits `1`. When a page answers 502, 503 or 504, kane-cli loads it once more before it stops, which can send a form twice.

### What to know before you rely on heal

- **Earlier steps run again.** A heal starts from step 1 in a fresh browser, so an order or a form that an earlier step sends can be sent more than once in one run. Point tests at an environment where that is fine.
- **Later steps can be written again too,** because they start from the page the healed step left.
- **A step that fails keeps its old recording.** A step that healed gets a new one, also when a later step fails.

### Where heal is off

- On **real devices**. A replayed step that fails, fails the test.
- With **`--no-adaptive-heal`**, on `testmd run` and `testrun run`.
- For **replay-only steps** such as `@api` and `@db`.

### How to see that a test healed

- `Result.md` has the note `Passed after repair: …` on the step *(0.11.1)*, and the terminal summary shows `adaptive heal: yes`.
- With `--agent`, read `note` on `test_md_step_end` *(0.11.1)* and `adaptive_heal.triggered` on `test_md_summary`. `how` on `test_md_step_end` says whether a step was `replayed` or `written`.
- The exit code is `0` with and without a heal. To make a heal count, judge the run with a [policy](./policies.md) that has a gate on `metrics.heal.healed_tests`.

## What to expect, and what not to

| You can expect | Don't expect |
|---|---|
| A check on exactly what your step says | A check on something you didn't write. If the total matters, write the total |
| Every check you wrote to be judged on every run | A replay to notice a new problem that no check looks at |
| The same actions on every replay | The same route on two first runs |
| Heal to follow a moved or renamed button | Heal to tell you whether the change was meant |
| Real clicks, orders and sign-ups | kane-cli to clean up what a test created. Use fresh values such as `{{smart.random_email}}`, or an [`@executor`](./testmd/executor.md) step |

## Write tests that hold up

1. **End each step in a check of the result:** `verify the cart shows 1 item`, not only `click "Add to Cart"`.
2. **Write the value and name its place:** `verify the Total row shows $42.00`, not `verify the total is correct`.
3. **Commit the test and its `output-<name>/` folder together,** and review a new recording like any other change.
4. **Decide what CI should do when the page changes.** Leave heal on to keep the suite running, or use `--no-adaptive-heal` when a changed page should fail the build.

## Which command does what

| You want to | Do this |
|---|---|
| Replay, and heal if needed | `kane-cli testmd run <file>` |
| Replay, and fail when a recorded step breaks | `kane-cli testmd run <file> --no-adaptive-heal` |
| Record everything again | `kane-cli testmd run <file> --author` |
| Record from one step on | Edit that step |
| See why a replay failed | Open the run's [evidence pack](./evidence.md#debugging-a-failed-run-from-its-pack) |

## Next steps

- [Writing objectives](./running-tests.md#writing-objectives): the wording that makes a step reliable.
- [Running test.md files](./testmd/running.md): every flag, the output folder and exit codes.
- [Batch runs](./testrun.md): the same rules for a whole suite.
- [Real devices](./mobile/real-device.md): what differs there.
