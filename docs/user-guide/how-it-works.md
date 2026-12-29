# How authoring, replay and heal work

kane-cli runs a step in one of three ways. An agent works it out the first time (**authoring**), the recording is played back after that (**replay**), and when the page has changed, the agent writes the broken part again (**heal**). This page says what to expect from each, and what not to.

| | Authoring | Replay | Heal |
|---|---|---|---|
| **When** | The step has no recording, or its text changed | The step has a recording that still matches its text | A replayed step fails |
| **Who decides what to click** | The agent, from your words | Nobody: the recorded actions run again | The agent, for the part that broke |
| **Speed and credits** | Minutes, most credits | Seconds, few credits or none | Like authoring, for the steps it writes |
| **What a pass means** | The agent did your step and its checks held | The recorded actions and checks still work | Your test passes again, with a new recording |

A one-off `kane-cli run` is always authored. It never replays and never heals. Replay and heal belong to saved tests: `testmd run`, `testrun run`, and saved tests you run from [fullscreen](./fullscreen.md).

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

1. **First run.** The agent works out all three steps in a real browser and saves a recording in `output-checkout/`, next to the file.
2. **Next runs.** All three steps replay from the recording.
3. **You rename Checkout to Buy now in the app.** Step 3 fails on replay. kane-cli opens a fresh browser, replays steps 1 and 2, and the agent writes step 3 again for the new page.
4. **You reword step 2.** Steps 2 and 3 are authored again on the next run, and step 1 still replays.

## Authoring: the first run

The agent reads your step, looks at the page, and acts until the step is done or it runs out of steps (`--max-steps`, 50 by default). You choose the goal and the checks. The agent chooses the clicks, so two first runs of the same step can take different routes.

### What a first run checks

*(0.11.0)* A first run also checks its own work, on web and on mobile. The step fails when:

- **An extra action got there.** The outcome was reached only through an action that the step didn't ask for.
- **A value changed.** The run typed a different number from the one in the test.
- **Quoted text isn't there.** A check quotes text that isn't on the page in exactly those words.
- **A check never ran,** or it passed on an empty reading.
- **It looked at the wrong item.** The step created or edited one item, and the check opened another one.
- **Nothing was done.** The step asked for an action and the run only waited or read the page.
- **It ended somewhere wrong:** on a server error page, on an address that didn't load, or on a different site.

The failure says which one it was. Usually the fix is in the wording: name the action the run had to add, quote text exactly as the page shows it, and give values in full. A passing run marks each action it added with `(added by the agent: …)`, so you can add it to the test.

These checks run on `kane-cli run`, on steps with no recording, on steps you edited, and on every step with `--author`. They don't run on replays, on steps that heal, or in explorations. A test with no recording yet can fail here although an earlier release passed it.

## Replay: every run after that

### When a step replays

A step replays when its recording is in `output-<name>/`, its text and its `yaml` settings are the same as when it was recorded, and no step before it in the file has to be authored. Otherwise it is authored, and so is every step after it, because each step starts from the page the last one left.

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

If a recorded element can't be found the way it was recorded, kane-cli looks for the same element on the page before it gives up.

**Most replays use few credits or none.** Two things on the web do use some: a check that was recorded from a picture of the page is looked at by an agent again each time, and a check whose recorded place on the page is gone gets a new place while the replay goes on. That changes where kane-cli looks. It doesn't change the expected value.

### When a replay stops

A failed step or check ends the replay, unless the step says `optional: true`: then the test goes on and the result marks the step `(optional)`. `--assertion-failure-mode continue` is for authoring only.

## Heal: when the page has changed

Heal starts when a replayed step fails, because an action didn't work or a check was false. It is on by default, and it works like this:

1. **Start fresh.** kane-cli restarts the browser it opened, or clears its cookies, site data and tabs.
2. **Replay up to the step that failed.**
3. **Write the rest again.** The agent authors that step, and the steps after it, from your words.

If an earlier step breaks this time, kane-cli starts again and writes from that earlier step instead. After three such tries it authors the whole test from step 1. When the agent can't do a step it is writing, the test fails, and there is no further try.

### What to know before you rely on it

- **Earlier steps run again.** Every try begins at step 1, so an order or a form that an earlier step sends can be sent more than once in one run. Point tests at an environment where that is fine.
- **The agent writes the step from its text in the file.** The more exact the text, the closer the new recording is to the old one.
- **The first-run checks above don't run on a healed step.** Look at what changed before you commit a new recording.
- **A Chrome you connect yourself is left as it is.** With `--cdp-endpoint`, kane-cli doesn't restart or clear the browser. A saved Chrome profile is opened again, so its logins stay.

### Where heal is off

- On **real devices**. A replay step that fails, fails the test.
- With **`--no-adaptive-heal`**, on `testmd run` and `testrun run`.
- For **replay-only steps** such as `@api` and `@db`.

### How to see that a test healed

- In a terminal, the summary shows `adaptive heal: yes — healed after a replay miss`.
- With `--agent`, read `adaptive_heal.triggered` on the `test_md_summary` event. A `test_md_heal_try` event marks each try, and `how` on `test_md_step_end` says whether a step was `replayed` or `written`.
- Exit code `0` and `passed` look the same with and without a heal, and `Result.md` doesn't mention it.
- To make a heal count, judge the run with a [policy](./policies.md) that has a gate on `metrics.heal.healed_tests`.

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
3. **Quote text exactly as the page shows it.**
4. **Name every action that matters.** If the flow needs a click, say so.
5. **Commit the test and its `output-<name>/` folder together,** and review a new recording like any other change.
6. **Decide what CI should do when the page changes.** Leave heal on to keep the suite running. Use `--no-adaptive-heal` when a changed page should fail the build.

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
