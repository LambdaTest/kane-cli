# Designing tests from use-cases

`kane-cli design tests` turns **one committed use-case** into everything that proves it: acceptance criteria (ACs), scenarios, and exactly one runnable test per scenario — conversationally, on the same chat surface [`kane-cli context extract`](./context.md#extract) uses. Everything the engine emits is **derived** knowledge you review; approvals promote it, nothing is silently trusted.

```bash
kane-cli design tests --use-case uc-manage-the-cart      # design one use-case (chat)
kane-cli design explain t-add-first-item                 # replay WHY — zero fresh AI
```

`<ref>` is a short logical id (`uc-manage-the-cart`, `t-login-smoke`) or a full cid.

## Flags

| Flag | Meaning |
|---|---|
| `--use-case <ref>` | The use-case to design (optional with `--resume` — the session remembers it) |
| `--max <n>` | Budget ceiling: max scenario+test pairs kept. **No ceiling when omitted** — the agent estimates the right size and asks you to confirm. Every eviction becomes a named `budget-evicted` gap |
| `--strength pairwise\|3-wise` | Manual covering-array strength override; absent = risk-judged (3-wise when money, auth, or data loss is involved) |
| `--mode <mode>` | Ask policy for headless runs: `agent` \| `ci` \| `override` — bare non-TTY exits `2`. See [Automation](./automation.md) |
| `--force` | Redesign a use-case that already has a live design (supersedes its scenario+test pairs; equivalent ACs are reused) |
| `--phase <name>` *(0.7.1)* | Enter the design at a specific phase (`grounding`, `acs`, `scenarios`, `wiring`, `tests`), re-seeded from the committed earlier phases. Missing predecessors prompt interactively; in agent mode the run exits `2` with the runnable commands in `next` |
| `--allow-unreviewed` *(0.7.1)* | Design against a use-case that is still unreviewed (`derived`) without approving it first — see the gate below |
| `--resume <sid>` | Resume a paused session ([sessions](./context.md#sessions)) |
| `--message "<text>"` | With `--resume`: answer the pending questions (or steer) in plain words |
| `--answer <q>=<v>` *(0.7.1)* | With `--resume --mode agent`: answer a specific pending question by id — `<question-id>=<option number or free text>`, repeatable |
| `--plan` | Transcription only — print each finalize payload, commit nothing |

## The session — five phases

Interactive runs are a chat. The engine works phase by phase and parks between phases for your approval; you steer in plain words.

0. **Grounding** — reads the use-case and its cited criteria, follows the cites into the actual source text, and surveys what already exists for reuse.
1. **Invariant ACs** — promises that hold across every path, each with a complete, machine-checkable oracle. A promise whose expected result the source never states becomes a `missing-expected-result` gap with a recommended default rather than an invented answer.
2. **Scenarios** — technique-driven path expansion: happy, negative, boundary, edge, and — where the use-case warrants them — security, accessibility, performance, and i18n paths. Existing scenarios are linked, never duplicated; preconditions become dependencies.
3. **Path ACs + wiring** — per-scenario criteria, plus the record of which scenario exercises which invariant. An invariant nothing exercises becomes an `invariant-unexercised` gap.
4. **Tests** — exactly **one test per scenario** (strict 1:1). Pairs are scored and cut at the budget; each kept test carries a runnable body, a baseline-capture step where a check needs a before/after delta, and a written check whose expected value comes from its AC — a check that disagrees with its criterion is rejected, so a test can't quietly assert something weaker than the requirement.

Between phases the session parks on a **check-in panel** — the same panel surface [extract uses](./context.md#the-interactive-session). The headline reads `<phase> done — next: <next>`, with `continue to <next>` as row 1 (pressing Enter at every check-in walks the whole design), plus `view what's saved`, `finish here`, and `✎ adjust — tell me what to change`. Typing anywhere seeds the `✎` editor: your words steer the engine (rename, drop, redirect) before the next phase. A dim line under the headline explains in plain words what the finished phase produced.

**Questions that need a typed value.** When an answer is a concrete value (a URL, a fixture id), the question either offers an input-bearing option row — selecting it opens an inline editor so the answer carries the pick and your value together *(0.7.1)* — or tells you to type the value directly. A plain option row sends only its label, so plain options on such questions are the genuine alternatives (use a placeholder, reduce scope, skip). If a needed value doesn't arrive, the agent re-asks once and then proceeds on its stated fallback — announced in the narrative, never silently.

Headless phases report their progress; every question pauses an `agent`-mode run (resumable); a high-risk question fails a `ci`-mode run closed. Each phase still commits and reports as it completes on the event stream. See [Automation](./automation.md).

### When the document says what to test

*(0.11.0)* A requirement document can limit its own tests, for example "Exactly 2 tests", "At most 5 tests" or "No separate test for the footer". Design now follows that, and its summary names the document and what was left out because of it.

- What you say in the session, or `--max`, wins over the document.
- A document can't weaken a check or skip your approval.
- When two instructions disagree, design asks you. In a run with nobody to ask, it ignores the disputed one and says so.

## What you get

A design run commits to the graph **and writes files**. Each kept test lands as a normal, runnable `*_test.md` under `<cwd>/.testmuai/tests/`:

```markdown
---
assurance:
  id: t-add-one-in-stock-product-and-verify-minimum-valid-cart
  base: sha256:00f8…
---
# Add one in-stock product and verify minimum valid cart pricing

> Prove the customer can create the minimum valid cart and see a line total and subtotal.

## Step 1

Open {{store_url}} in a fresh browser session and navigate to the product listing…

## Step 4 — assert @verifies ac-a-valid-cart-contains-at-least-1-item, ac-the-cart-displays-an-order-subtotal

Confirm count check: 1 (equals) — the stated promise: after adding one in-stock product, the cart contains exactly 1 item.
```

Three things to notice:

- **`@verifies` tags** bind each assert step to the acceptance criteria it proves. This is the link [`kane-cli cover`](./coverage.md) measures against — captured at authoring time, permanent, auditable.
- **`{{variables}}`** appear wherever the requirements didn't pin a value (the store URL, a known in-stock product). Design reads every `*.json` in your variable directories first and reuses a name you already have; each name it has to invent is **declared** — an empty stub lands in `.testmuai/variables/assurance.json`, never a value, and a key that already exists anywhere is never overwritten. You hear about it twice: a `⚒ declared 2 new variables — store_url · in_stock_product (values needed)` line as the phase commits, and a closing `2 variable(s) need values — see .testmuai/variables/assurance.json`. Fill the values before authoring — a run warns on a name with no value and types it as written. An agent fills the values it already has from your documents or your messages and asks you for the rest; a secret value goes straight into the file, never through chat. See [Variables & context](../variables-and-context.md#variables-declared-by-kane-cli-design-tests).
- The `assurance:` frontmatter links the file to its design entry in the graph, so coverage lookups are exact even after the file moves.

Alongside the tests, the run records the ACs and scenarios themselves, the wiring between them, **gap nodes** with full context for everything it could not resolve ([Gaps](#gaps)), and a rationale sidecar per test (under `.context/design/rationale/`) that `design explain` replays. You'll also see **warnings** at commit time — for example when a test's `@verifies` list claims more criteria than its written check actually asserts.

Design output is derived like everything else — review it with [`kane-cli context review`](./context.md#review), or browse it with [`kane-cli context view`](./context.md#inspect).

### From design to execution

A designed test is a normal test file — but it is still `derived`, and it has never been *run*. First review the design output like anything else the engine emits (approve, edit, or reject the generated ACs, scenarios, and tests with [`kane-cli context review`](./context.md#review) — the commit-time warnings resurface there). Then author each kept test once, and it batches like any other test:

```bash
kane-cli testmd run .testmuai/tests/t-add-one-…_test.md   # author it (first run, agent works it out)
kane-cli testrun run --match 't-'                          # from then on: batch replay
```

Until a test's first authored run, [`kane-cli cover`](./coverage.md) reads its criteria as covered-on-paper but unproven — that reading is deliberate. *(0.8.4)* [`kane-cli testrun`](../testrun.md) authors fresh members itself (they classify as `author` at preflight and consolidate after the run); `kane-cli testmd run` remains the single-test path — see [Coverage](./coverage.md#the-authoring-bridge).

<a name="gaps"></a>
## Gaps *(0.10.21)*

A **gap** is something the design couldn't settle by itself. Rather than invent an answer, it records the gap and what the tests assume instead. There are four types:

| Type | What the design couldn't settle |
|---|---|
| `decision` | which of two or more options the requirement means |
| `value` | a number or value the sources never state (a limit, a duration, an amount) |
| `source` | a check that needs a source the design doesn't have, or a person to check it by hand |
| `limit` | a test that wasn't written because the use-case reached its limit of scenarios (`--max`) |

Each design is handed the gaps already known and says what it did with each. A design ends with a count, and so do `kane-cli context list` and `kane-cli cover`, whenever gaps are open or waiting for an update:

```text
gaps: 2 open (1 high risk)
next: kane-cli gap list --use-case uc-1
```

Three commands read and settle them:

```bash
kane-cli gap list                    # the open gaps: id, type, risk, status, title
kane-cli gap show gap-3              # what it asks, what was assumed, why it matters, the ways to settle it
kane-cli gap resolve gap-3 --accept  # settle it
```

`gap list` takes `--use-case <id>`, `--type decision|value|source|limit`, `--risk high|medium|low`, `--status open|accepted|resolved|dismissed|all` (default `open`), `--pending` (answered gaps whose tests still need an update), `--sort raised|risk`, `--legacy` (also old gaps, raised before gaps had a type), `--limit <n>` and `--json`. `gap show` numbers a decision's options; `gap resolve` with no flag, at a terminal, lets you pick.

`gap resolve` takes one way to settle the gap, and the way decides whether your tests have to change:

| You run `gap resolve <gap>` with | The gap is | Your tests |
|---|---|---|
| `--accept` (keep what the tests assume; for a decision, the assumed option), or `--choose <n>` of that option | accepted | stay as they are |
| `--manual` (a source gap: you check it by hand) | accepted | stay as they are |
| `--not-relevant` | dismissed | stay as they are |
| `--choose <n>` of another option, `--text "<your answer>"`, `--value <value>` or `--source <id>` | answered | **don't match it yet** |
| `--reopen` | open again | — |

`--answer <id>` picks a choice, `--accept`, `--not-relevant` or `--manual` way by its id (`gap list --json` shows them); a typed answer, a value or a source is given only with `--text`, `--value` or `--source`, and `--because "<note>"` keeps why with the answer.

**An answer needs an update.** Answering a gap doesn't change your tests by itself. They follow the answer when you update the use-case with [`kane-cli maintain evolve <use-case>`](./maintain.md#evolve), which designs again and uses credits. At a terminal, when one use-case is waiting, `gap resolve` asks and runs the update on a yes:

```text
$ kane-cli gap resolve gap-3 --value 10
answered gap-3: <title>
  uc-1's tests don't match it yet
update uc-1's tests now? [y/N]
```

`--update` runs it without asking; `--no-update` saves the answer only and ends with `next: kane-cli maintain evolve uc-1`. A gap raised in several use-cases never asks: it prints one `next:` line per use-case. `gap list --pending` lists the answers still waiting.

**Reopening.** `--reopen` opens a settled gap again only while no update has followed its answer or may be using it. After that, answer it again instead: the refusal names the flags that do.

**Answers stick.**

- A gap settled for the whole project is never raised again by a later design. Only a reopen opens it, and kane-cli offers a reopen only when it would be taken.
- An answer given in a design that didn't finish is kept, waiting for an update. A design's end, a save or a discard names any answer it couldn't record, with the `kane-cli gap resolve` or `kane-cli gap show` to run.
- A local folder records what was done to each gap in its `.context/` store.
- Answers are checked against the gap's own options. Free text typed next to an option keeps the option.
- `gap show` gives an answer's date before the answer, and a duration or amount always states its unit.
- A gap id keeps finding its gap after updates, even when a redesign gives the gap a new id.

**Where the gaps live.** In a local folder, in its `.context/` store. In a folder linked to a [shared project](./shared-projects.md), in the project: every linked folder sees the same gaps, and `gap resolve` settles a gap in the project at once, with no session to save. A folder with neither stops with `no context store here`. Not the same as [`kane-cli cover gaps`](./coverage.md#cover-gaps--the-coverage-ribbon-082), the coverage worklist.

For agents, all three commands take `--mode agent`: see [Automation](./automation.md#gaps-on-the-stream-01021).

## Gates, re-runs, and `--force`

**The unreviewed-target gate** *(0.7.1)*. Designing against a use-case that is still unreviewed (`derived`) stops for an explicit decision: interactively you get a disclosure and choose; in agent mode the run exits `2` with the runnable review command in `next`; in `ci` mode it refuses outright. `--allow-unreviewed` bypasses the gate deliberately — reviewing first ([`context review`](./context.md#review)) is the recommended path.

**Re-runs are staleness-aware.** A use-case with a live design doesn't silently redesign — the situation becomes an actionable choice *(0.7.1)*: interactively, the session states whether the design is current or stale, what a redesign would supersede, and asks what to do (view it, redesign it, refresh a stale design first via [`maintain evolve`](./maintain.md#evolve), or pick another use-case); a redesign asks for your **reason**, which goes on the record. In agent mode the run exits `2` with the concrete follow-up commands in `next` (including the `--force` form); `ci` mode fails closed. There is no `--because` flag on `design tests` — headless `--force` proceeds with an auto-stamped reason.

`--force` regenerates the scenario+test pairs (superseding the old ones); ACs are dedup-first — an equivalent AC re-emitted by the engine reuses the existing node instead of piling up copies. When the staleness comes from a source document you just changed, [`kane-cli maintain reconcile`](./maintain.md) surfaces the same re-design as part of its changed-source triage; for staleness from older changes, [`kane-cli maintain evolve`](./maintain.md#evolve) re-designs the use-case with the blast radius stated first.

**Citations are verified before they commit** *(0.7.1)*. Every citation a design run wants to record is checked against the pinned source text before anything lands; one that doesn't verify is sent back to the agent to repair — designed items never carry fabricated provenance.

## `design explain` — replay the why

```bash
kane-cli design explain <ref>
```

Replays the recorded rationale — never a model call:

- a **test** → the technique that produced it, the boundary values considered, the covering-array strength and why, the criteria it verifies and the scenario it automates;
- a **scenario / AC / gap** → its content plus every recorded judgement and review verdict.

Ask it "why does this test exist?" six months later and the answer is the one recorded at design time, not a reconstruction.

## Extending the technique catalog

The design engine ships with an embedded catalog of test-design techniques and surface profiles. Drop replacement or additional YAML under `.context/design/` (same id overrides, new ids append) to extend it per store — no upgrade needed.

## In a shared project

In a folder linked to a [shared project](./shared-projects.md), `kane-cli design tests --use-case <id>` designs as it does locally, with three differences: it works in a session that you save, the test files appear only when you save it, and saving makes the test cases in Test Manager.

```bash
kane-cli context list                         # the project's use-cases and their ids
kane-cli design tests --use-case uc-1
```

**The use-case must be approved.** A use-case is approved when its extract was finished at a terminal with `looks good — finish the session`. An extract in agent mode leaves its use-cases proposed, and a linked folder has no review command, so design stops with `"<use-case>" isn't approved yet` and names the way on:

```bash
kane-cli design tests --use-case uc-1 --allow-unreviewed
```

Use `--allow-unreviewed` once the person has checked the use-case.

**Save the session.** At a terminal, the design ends with `save this session to "<project>"?`: choose `save now`. In agent mode, run the `next` from `session_complete`:

```bash
kane-cli context sessions save <sid> --yes --mode agent
```

Until you save, the design lives only in its session: your team can't see it, no test case exists for it, and there are no test files. See [Sessions](./shared-projects.md#sessions-nothing-reaches-the-project-until-you-save).

### What the save makes

| What | Where |
|---|---|
| The criteria, scenarios and tests | in the shared project, where your team sees them |
| A test case per scenario | in Test Manager, in the project, titled with the scenario's title and tagged `assurance` and the use-case's id. The save prints `✔ 3 test cases created in Test Manager` |
| A test file per test | `.testmuai/tests/<title>_test.md` in the folder where you saved. The save prints `⚒ wrote 3 test files, one for each saved test` |
| Empty variable stubs | `.testmuai/variables/assurance.json`, for the values the tests need. They're written when the design ends, before the save |

Each test file starts with an `assurance:` header naming the test. That header is how a run finds the test's case, so leave it as it is.

- **A test file you edited by hand is kept.** A later save of the same test doesn't overwrite it, and says so. Running the edited file with `kane-cli testmd run <file>` sends your change to its case.
<!-- release: needs context pull -->
- **Only the saving folder gets files.** A teammate gets them with [`kane-cli context pull`](./shared-projects.md#bringing-the-projects-tests-into-your-folder).
- **Run the tests** with `kane-cli testrun run`. Their first run writes their steps, so it takes longer and uses more credits. See [Designed tests in a shared project](../testrun.md#designed-tests-in-a-shared-project).

In agent mode the save's last `session_save` event (`phase: "saved"`) has `test_manager` (with `created` and `updated` counts) and `test_files.written`, the paths of the files it wrote.

### Also different in a linked folder

- `--mode ci` isn't available. Use `--mode agent`.
- One design of a use-case at a time: while someone is designing it, or an extract is running in the project, a second design can't start until it finishes. kane-cli says whether it's yours or someone else's.
- `kane-cli design explain` isn't available. `kane-cli context list` shows what was designed.

## Exit codes

| Code | Meaning |
|---|---|
| `0` | Design complete (or `--plan` transcription complete). |
| `1` | Runtime failure. |
| `2` | Usage / refusal — unknown use-case, an already-designed or unreviewed target refused in a headless mode (the stream's `next` carries the follow-up commands), a `--phase` whose predecessors are missing, bare non-TTY without `--mode`. |
| `3` | Session paused and resumable — see [sessions](./context.md#sessions). |

## Next steps

- [Coverage](./coverage.md) — measure what the designed tests prove.
- [Maintaining the suite](./maintain.md) — reconcile the suite when requirements change.
- [Automation](./automation.md) — headless design in CI or from an agent.
- [Shared projects](./shared-projects.md) — design with your team, in Test Manager.
