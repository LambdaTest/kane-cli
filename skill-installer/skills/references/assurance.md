<!-- kane-cli skill reference: assurance (requirements → designed suite → coverage → upkeep). Read when the user has a requirements document and wants tests designed from it, coverage accounting, or suite upkeep. -->

# Assurance — Agent Surface

When the user has **requirements** — a PRD, a spec, acceptance notes — and wants tests designed from them, wants to know what's covered, or wants the suite kept current, use the **assurance commands** (`kane-cli context`, `design`, `cover`, `maintain`). Do not hand-write the tests:

- **Assurance** = tests derived from the actual documents, every claim cited, every test permanently tagged with the acceptance criteria it verifies, coverage measured against requirements. Use it whenever the user cares about "what exactly is covered, and how do we know?"

Everything here works over a local store (`.context/` in the project directory) that the commands create and manage themselves. **A folder linked to a team's shared project** (it holds `.testmuai/assurance.json`; kane-cli 0.10.0+) works in the project instead, and its journey differs: no `context review` checkpoint, every session is saved explicitly, and `cover gaps` is refused. Follow `shared-projects.md` §4 there; the sections below describe the local store: a linked folder's events and refusal codes are in `agent-contract.md`, and the options it refuses in `shared-projects.md` §8. In agent mode a folder that isn't set up yet goes local unless you pass `--project <id>`, so settle where the work goes first (`shared-projects.md` §1).

**An *unknown command* here means the CLI is too old**, not that you typed it wrong. Confirm with `kane-cli --version` against the release marked on the feature, have the person update, and stop: don't rebuild the workflow from other commands. An unknown *option* can also be a typo or on the wrong command (`references/assurance-errors.md`).

## 1. The journey — follow in order, stop at the checkpoints

```bash
kane-cli context ingest ./prd.md --mode agent                # 1. snapshot AND extract (may pause — §2)
kane-cli context review --verdicts <file> --json             # 2. CHECKPOINT: user approves use-cases
kane-cli design tests --use-case <uc-ref> --mode agent --max 8   # 3. design ACs, scenarios, tests
kane-cli context review --verdicts <file> --json             # 4. CHECKPOINT: user approves the design
kane-cli testmd run .testmuai/tests/<t>_test.md --agent      # 5. author each kept test once (real browser)
kane-cli testrun run --match 't-' --agent               # 6. batch replays from then on
kane-cli cover gaps                                          # 7. the coverage figure, use-cases with tests, per-use-case debt
kane-cli maintain reconcile --from <new.md> --source-id <id> --mode agent   # when a source changes (§11)
```

`context ingest --mode agent` lands the files and runs the extraction in one flow (one `ingested` event per landing, then the extract stream). Run `kane-cli context extract --mode agent` separately for re-runs, `--source <id>` pins, and resumes.

Two hard rules:

1. **The two checkpoints are the user's, not yours.** Everything the extract and design agents emit is *derived* (unreviewed) until a human decision promotes it — see §4. Do not start authoring (step 5) until the user has approved the design output or explicitly told you to proceed.
2. **One step at a time, one store-writer at a time.** Never run two store-mutating commands concurrently (`ingest`, `extract`, `review` with verdicts, `design`, `reconcile`, `evolve`) — the store is single-writer (§8), and extraction additionally holds a store-wide lock (a concurrent extract refuses `EXTRACT_LOCKED`, exit 2 — wait, never delete locks).

Extract, design, reconcile and evolve call the KaneAI service and consume credits. URL sources are fetched server-side, and a web page's ingest is refused when the organisation is out of credits. Everything else is local and free.

## 2. The pause loop — exit 3 is a pause, NOT a failure

**Scope: this rule applies to `context extract`/`context ingest`, `design tests`, `maintain reconcile` and `maintain evolve` (§11).** (For `run`/`testmd`/`testrun`, exit 3 still means timeout/cancelled.)

These commands take **`--mode agent`** — not `--agent`; they reject that flag, and a bare non-TTY invocation exits `2` asking for an explicit mode. In `--mode agent`, **every question pauses the run**:

- The run exits `3`, emits `session_paused` with the session id, the questions in full (text, options, the recommended one, risk, rationale), and the verbatim resume command.
- **Never drop a pause.** Answer it: if your own context clearly resolves the question, answer it yourself; otherwise surface the question — with its options and recommendation — to your user and get their answer.
- **Sessions are durable from the first turn**: a crash that left a checkpoint exits `3` with a `session_paused` carrying `crashed: true` (no `pending_questions`) and the resume command — exit 3 always means "resumable". A crash before anything durable was saved still exits `1`; check `context sessions --json` before retrying anything paid.

Three ways to resume:

```bash
# plain words — the agent maps your statement to its own questions:
kane-cli context extract --resume <sid> --mode agent --message "Account required — the update section supersedes the older text"

# by id — for precise scripted answers; each echoes a panel_resolved event:
kane-cli context extract --resume <sid> --mode agent --answer q1=1 --answer q2="https://app.example.com"

# land a new source instead of answering — the batch defers (ask_deferred), the agent
# reads the source and re-asks only what's still open:
kane-cli context extract --resume <sid> --mode agent --with-source ./addendum.md
```

- If the answer leaves any question standing, the run pauses again with refreshed questions — repeat.
- Sessions live 24 hours. Inspect without contending a live run: `kane-cli context sessions --json` (all resumable sessions + their resume commands) and `kane-cli context sessions show <sid> --json` (the pending questions in wire shape). A session written by a NEWER kane-cli than the installed one lists as unknown with no resume command — that means "upgrade to resume it", not corruption. If you abandon a session deliberately, remove it with `kane-cli context sessions clean <sid>` — bare `clean` only collects *expired* sessions, and `--all` is a purge that needs explicit user authorization. (A linked folder refuses `sessions show` and `sessions clean`: `kane-cli context sessions --mode agent` lists the project's sessions there.)

Full event schema: `references/assurance-parsing.md`.

## 3. Ingest and extract — propose use-cases

```bash
kane-cli context ingest <files-or-urls...> --mode agent   # lands + extracts; --mode ci lands ONLY (exit 0)
kane-cli context extract --mode agent                     # re-run entry: sweeps every pending source
```

**No document, only a description in chat?** Write the person's words to `requirements/<feature>.md` in the project, as given, one heading per feature, nothing invented. Tell them the file exists and that the tests will cite it, then ingest it.

Accepted sources (each with a size cap; oversized = `FILE_TOO_LARGE`, wrong type = `UNSUPPORTED_MEDIA`):

- text `.txt`/`.md`/`.markdown` and structured text `.json`/`.yaml`/`.yml`/`.toml`/`.xml`/`.log` (≤2MB, must be UTF-8);
- images `png`/`jpeg`/`webp` (≤5MB);
- **PDF** (≤25MB) — needs a text layer: scanned docs refuse `PDF_NO_TEXT_LAYER`, password-protected `PDF_ENCRYPTED`;
- **DOCX** (≤25MB) — password-protected/legacy `.doc` refuse `DOCX_ENCRYPTED_OR_LEGACY`; save-as-`.docx` is the remedy;
- **Jira issue URLs** — `kane-cli context ingest https://<site>/browse/PROJ-123`. Prerequisite: Jira connected in the user's LambdaTest Integrations screen (the refusal says so if not). It ingests **all comments** (author, timestamp, body — citable; a failed comments read refuses the whole ingest). Re-runs are `unchanged`/`versioned` like files;
- **Confluence page URLs** — `kane-cli context ingest https://<site>/wiki/spaces/<KEY>/pages/<id>/…` (the full URL — short-links refuse). Same Atlassian connection as Jira, but it must have Confluence access; a Jira-only connection refuses with reconnect guidance. Default id `page-<id>`; a body change versions the source, a no-op edit or bare version bump does not;
- **Self-hosted Confluence page URLs** (0.10.17+) — `…/spaces/<KEY>/pages/<id>`, `…/pages/viewpage.action?pageId=<id>` or `…/display/<KEY>/<Title>` on the host of the account's self-hosted Confluence connection (created in the Integrations screen); read through that connection, default id `page-<id>`, same content and versioning as a Cloud page. Once the connection check answers, the same shapes on any other host (a public wiki) read as web pages. While it can't be checked (for example, the server isn't answering), EVERY link of these shapes refuses (usually `INTEGRATION_UNAVAILABLE`), a public wiki's too — tell the person to retry once it answers; never re-run the link as a web page. A `/display/…` link with no page of that exact title refuses `no page titled …`; in a linked folder it refuses `UNSUPPORTED_URL` before any read (its id isn't in the address) — use the page's `…/pages/<id>` link or `--as <id>`. A page with a live macro (Recently Updated) can read as a new version on every ingest;
- **Linear issue URLs** — `kane-cli context ingest https://linear.app/<workspace>/issue/KEY-123` (slug/query/#comment variants converge). Prerequisite: a Linear connection (the refusal points at the Integrations screen). Comments incl. threaded replies are identity-bearing — a failed or partial comments read refuses the whole ingest; a recycled key (same key, different issue) refuses with retire/`--as` recovery; default id = the lowercased key (`eng-42`);
- **Linear document URLs** — `…/document/<slug>` (the slug must end in the document's 12-hex id; the connection needs document access — resync hint otherwise). Default id `doc-<id>`. Workspace pages (project/team/view) refuse — ingest their issues or documents individually;
- **Web page URLs** — any public http(s) URL that is not a Jira/Confluence/Linear URL; fetched server-side (the CLI never fetches pages). Default id = a URL slug + short hash; `--as` adopts a custom id, and re-pointing an adopted id at a DIFFERENT URL asks on a TTY / refuses headless. Inaccessible pages (not found, login/paywall, bot-blocked, non-HTML, too large, timeout) and private/internal addresses refuse in plain language.

Remote ids share ONE space: a URL whose id is already backed by a different kind of source refuses with retire/`--as` recovery — report it as an id collision; never retry blindly.

**Landing-phase failures.** A bad path, an unsupported or oversized file, a refused URL, or a misused `--mode`/`--as` arrives ON the stream as `error` (codes `MODE_USAGE`, `AS_SINGLE_SOURCE`, `UNSUPPORTED_URL`, `INGEST_FAILED`) + `done`. It is a refusal (fix the input and re-run; sources already landed stay safe — the run says so), never a crash.

Re-ingesting changed bytes under the same id **versions** the source and marks everything derived from the old snapshot stale — but for a changed document, prefer `maintain reconcile` (§11), which does the version move AND triages the fallout.

Extract behavior to expect: the sweep **continues past a per-source failure** (one line each; exit 1 at the end if anything failed — the failed source is read again on the next extract, which costs credits again; no `--force` needed). `--trust hold` holds everything new for the user's review instead of committing (headless-only; `--mode ci` refuses the flag entirely; use it one source at a time — resuming held work from a multi-source run is not yet supported). The agent cites every claim (fabrication is rejected before write), asks when the source contradicts itself, and commits proposals as `derived`. Watch the `commit` event and say it in plain language ("5 use-cases extracted from the PRD").

## 4. Review — trust is the user's decision

Promotion from `derived` to `trusted` **always requires explicit user confirmation** — even when the user asked for an "end-to-end" run. *(In a shared project there is no review command: `context review` and `context explain` are refused in a linked folder, and use cases an agent run saves stay proposed. Run the checkpoint as `shared-projects.md` §4 says: show them, ask once for the batch, then design with `--allow-unreviewed` on a yes.)* End-to-end authorizes completing the workflow, not making product-requirement judgements.

**Present the material, not the counts.** The `commit` event carries counts and ids only — to run a checkpoint, enumerate what's waiting with `kane-cli context list --json --inferred` (one JSON row per unreviewed node) and pull any item's full content, citations, and history with `kane-cli context explain <ref> --json`. Present titles, descriptions, and the cited evidence; collect the user's decisions; build the verdicts from those same refs. The same recipe runs the design checkpoint. Then land the decisions atomically:

```bash
kane-cli context review --verdicts verdicts.json --json
kane-cli context review --approve uc-a uc-b       # structured flags for single decisions
kane-cli context review --skip uc-c               # skip/defer leave NO fact — the item stays queued
```

`verdicts.json` is an array of `{"ref": "<slug-or-cid>", "resolution": "..."}` where resolution is exactly `approved | edited | rejected | skipped | supersede` (optional `reason`, `edit`, `supersede_target`). One unresolvable ref fails the whole file (exit `2`, nothing lands). The structured flags (`--approve`/`--skip`/`--defer`) are mutually exclusive with `--verdicts`.

**Archives need consent.** A `--verdicts` rejection no longer destroys anything — it lands as a non-destructive `pending_archive` fact (exit 0, loud summary). Actually archiving requires `--allow-archive --because "<reason>"`, and `--mode ci` refuses archives under any flag. Never pass `--allow-archive` without the user's explicit instruction and their reason.

Auto-approving is allowed **only** when the user explicitly says so ("approve the recommended items without asking me") — and even then, enumerate everything you promoted in your summary and still surface warnings and conflicts.

## 5. Design — from a trusted use-case to runnable tests

```bash
kane-cli design tests --use-case <uc-ref> --mode agent --max 8
```

- **Always pass `--max`** (start at 8; narrow for a smoke slice, widen only when the requirement breadth or the user justifies it). It caps **scenario+test pairs — deliverable size, NOT credits**. There is no spend cap: track the `usage` events' `total_credits` and report the total. If consumption looks runaway or a turn errors, stop and report — never auto-retry a paid turn.
- Omitting `--max` makes the agent estimate a size and ask — which in agent mode is a pause.
- *(0.11.0)* When the document itself limits the tests ("Exactly 2 tests", "No separate test for the footer"), design follows it and its summary says what was left out and which document asked. `--max` and the person's own words win over the document. Pass that part of the summary on.
- **Gates return commands, not dead ends.** Designing against an *unreviewed* use-case exits 2 with the runnable review command in the event's `next` (bypass only on explicit user instruction: `--allow-unreviewed`). An *already-designed* use-case exits 2 with the `--force` redesign and evolve alternatives in `next`. Offer the `next` commands to the user; never auto-run a `--force`.
- There is **no `--because` flag on `design tests`** — interactively the session collects the redesign reason itself; headless `--force` proceeds with an auto-stamped reason.
- `--phase <grounding|acs|scenarios|wiring|tests>` re-enters a design at a phase, re-seeded from the committed earlier phases; missing predecessors exit 2 with the commands to run first in `next`.
- Output: acceptance criteria, scenarios, exactly one test per scenario — written as runnable files under `.testmuai/tests/*_test.md`, each assert step tagged with the criteria it verifies. Plus **gaps** (recorded, ranked missing pieces; on 0.10.21+ the run ends with their count, and `kane-cli gap list` lists them: §5.1) and **warnings** (e.g. a test claiming more criteria than its check asserts). Citations are verified against the pinned source text before commit — a `CITE_UNVERIFIED` error means a citation could not be verified even after repair.
- **Variables.** Design reads every `*.json` in the user's variable directories (names + has-value only, never values) and reuses a name that exists before inventing one. Each name it invents is declared: an empty stub lands in `.testmuai/variables/assurance.json`, never a value, never over an existing key. The stream tells you which: `variables_declared` in the tests phase, just before its `commit` event, and `variables_summary` after `session_complete` on a clean completion (a paused run sends only the first; schema in `references/assurance-parsing.md`). **Surface these as a to-do** — "2 variables need values: login_email, login_password — in .testmuai/variables/assurance.json" — because a designed test authored before they are filled types the placeholders as written (SKILL.md §4). Fill them before any run, asking with each row's `description`: `references/test-data.md` §Fill the values before a run.
- **Present tests, gaps, warnings, AND variables needing values** — first-class output, not noise. Then go to the review checkpoint (§4) before any authoring.
- `kane-cli design explain <t-ref>` replays *why* a test exists (technique, boundary values, criteria) with zero AI cost — use it when the user asks "why this test?".

### 5.1 Settle a gap *(0.10.21+)*

A gap is what a design couldn't settle by itself, recorded with what the tests assume instead: a **decision** between options, a **value** the source never states, a **source** a check needs, or a **limit** (a test cut by the scenario limit). Each design is handed the gaps already known and reports what it did with each; a gap settled for the whole project is never raised again by a later design (only an explicit reopen opens it). In a linked folder the gaps are the project's, the same in every linked folder, and `gap resolve` writes to the project at once (no session). Otherwise they are the folder's own, in `.context/`, which records what was done to each. Neither: `NO_STORE`.

A design, the save of a design or update session and `cover` end with the count, and so does `context list` at a terminal (left out when nothing is open or waiting). In agent mode the design's and the update's `done`, the save and the `coverage` event carry it as `open_gaps{total, high_risk, pending}` (`assurance-parsing.md`); `context list --json` and `--mode agent` print the rows only:

```text
gaps: 2 open (1 high risk), 1 waiting for an update
next: kane-cli gap list
```

```bash
kane-cli gap list --mode agent                     # open gaps; --use-case, --type decision|value|source|limit, --risk, --status, --pending, --sort, --legacy, --limit
kane-cli gap show <gap> --mode agent               # what it asks, what was assumed, the ways to settle it
kane-cli gap resolve <gap> --<way> --mode agent    # settle, answer or reopen it
```

`--pending` lists the answered gaps whose tests still need an update; `--legacy` adds old gaps, raised before gaps had a type. Show the person the gap (its question, what was assumed, its ways) and settle it **on their word**, with exactly one way:

| Way | Outcome |
|---|---|
| `--accept` (keep what the tests assume; for a decision, its assumed option), `--choose <n>` of the assumed option, `--manual` (a source gap checked by hand) | accepted; nothing to update |
| `--not-relevant` | dismissed; nothing to update |
| `--text "<answer>"`, `--value <value>`, `--source <id>`, `--choose <n>` of another option | answered: the use-case's tests **don't match it yet** |
| `--reopen` | open again; only while the row's `canReopen` is true |

`--answer <id>` takes a `choose`, `accept`, `dismiss` or `manual` way by its `actions[].id` (for example `opt-2`), with that way's outcome; an `answer`, `value` or `source` way is given only with `--text`, `--value` or `--source` (`--answer` with its id refuses `GAP_USAGE`); `--because "<note>"` keeps why. An answer reaches the tests only through an update, `kane-cli maintain evolve <uc>` (§11), which designs again and spends credits; in a linked folder, save its session. At a terminal, with one use-case waiting, `gap resolve` asks `update <uc>'s tests now?`, and a yes runs that update (the command then exits with the update's code). `--update` runs it without asking; `--no-update` saves the answer only:

```text
$ kane-cli gap resolve gap-3 --value 10 --no-update
answered gap-3: <title>
  uc-1's tests don't match it yet
next: kane-cli maintain evolve uc-1
```

A gap raised in several use-cases never asks: it names one `next:` per use-case. In agent mode `gap resolve` prints `gap_resolved`, then `done` whose `next` is `kane-cli maintain evolve <uc> --mode agent` for each; `--update` is refused there (`GAP_USAGE`), so ask the person, then run that `next`. With no way given, it refuses `GAP_USAGE` and `next` holds one command per way this gap takes.

- **Reopen.** Refused while the gap is open (`GAP_NOT_SETTLED`), once an update has followed its answer (`GAP_APPLIED`), or while an update may be using it (`GAP_ANSWER_IN_USE`). An answered gap can still be answered again: the refusal names the flags.
- **Answers are checked** against the gap's own ways (`GAP_ACTION_UNKNOWN`, `GAP_INPUT_INVALID`). Free text given next to an option keeps the option. `gap show` gives an answer's date before the answer, and a duration or amount always states its unit.
- **Nothing gets lost mid-flight.** An answer given in a design that didn't finish is kept, waiting for an update; a save or a discard names the answers it couldn't record (`gaps_unanswered`, `gaps_settled_before`, each with a `kane-cli gap show <gap> --mode agent`).
- **Ids.** A table shows `GAP-3`, JSON `gap-3`, and `--type value` rows carry `type: "product_number"`. A gap id keeps finding its gap after updates. Row fields: `assurance-parsing.md`, Gap events; codes: `agent-contract.md` §6, Gaps.
- `cover gaps` is a different command: the coverage worklist (§7).

## 6. The authoring bridge — from designed files to batch runs

A freshly designed test has never been executed. Hand the set straight to `kane-cli testrun run`: unauthored members classify as `author`, the run authors them in a real browser, and afterwards the authored and replayed evidence consolidates into one published execution — best-effort: when consolidation cannot complete, evidence stays split rather than lost. `--from-context` selects members by assurance test ids and follows edit supersessions. Designed tests may carry `{{variables}}` for values the requirements never pinned (a store URL, a product name) — fill them first (SKILL.md §4), or the run types the placeholder as written. `kane-cli testmd run <file> --agent` is the single-test path. Evidence packs seal per `references/evidence.md`.

### 6.1 A designed test is the design — do not edit it by hand

Every designed `_test.md` carries an `assurance:` block in its frontmatter: `id: t-<slug>` and a `base:` pin naming the design version the file came from. The graph follows edits through that pin: an edit made on top of the current design version is adopted at the file's next `testmd run` / `testrun run` as the next version of that test — no review checkpoint, no warning — and from then on the edit IS the design; coverage, gaps and reconcile build on it. An edit made on top of an older version is kept out of the graph, and the run reports a sync warning naming the test.

So a failing authored run is never, by itself, a reason to rewrite the step. Classify the failure first (the pack's `failure.yaml` and the network capture it references — `references/debug.md`), then route it:

| The run failed because… | Do | Never |
|---|---|---|
| the app misbehaved (wrong status, missing header, wrong data) | keep the test as it is; report the finding with the evidence | edit the step until it passes |
| the requirement changed | `kane-cli maintain reconcile --from <new source> --source-id <id> --mode agent` (§11) | patch the step text to match the new requirement |
| the step wording sends the agent the wrong way (ambiguous target, no end state) | redesign through the CLI so the new wording is minted as a design version: offer the user `kane-cli design tests --use-case <uc-ref> --force` (never auto-run a `--force`; interactively the session collects the reason, headless it is auto-stamped) or `kane-cli maintain evolve … --because "<reason>"` in a terminal — `cover gaps <uc-id>` names the remedy in its `next` block | rewrite the sentence in place |
| the platform cannot perform what the step asks for (a hash of a downloaded file, a request that must carry the browser's login — `references/objectives-cookbook.md` §3.2 and §3.5) | tell the user and stop; different wording will not make the capability appear | paste the triage's `suggested_fix.summary` into the step |

**If you still judge a hand edit necessary**, do all of the following, in order:

1. **Read `references/objectives-cookbook.md` in full before writing a word.** The edited step must be something kane-cli can actually run: an intent action with literal data, then an observable end state (§1); assertions phrased as checkpoints (§3); a direct API call only where §3.5 applies.
2. Change only the step body. Leave the `assurance:` block, the `# title`, the `>` blockquote under it, and every `## Step …` heading with its `@verifies` tags (e.g. `## Step 4 — assert @verifies ac-…`) exactly as they are — the pin and the tags tie the test to its requirement.
3. Describe the user action and the observable outcome, never the mechanism: "open the invoice from the order page, then verify the request to `/api/orders/42/invoice` returned 200 with `content-disposition: attachment`", not "use DevTools to intercept the response and issue a GET".
4. Tell the user, before running, that the edit becomes the next design version of that test on the run, and what changed.
5. Re-author with `kane-cli testmd run <file> --agent` and read the result against the ACs the step `@verifies`.

## 7. What's next — let the tool tell you

```bash
kane-cli cover                    # one coverage figure over the use-cases; --from <pack> reads one run's own figure
kane-cli cover gaps               # the coverage ribbon: that figure, then one row per use-case (designed count, coverage, debt)
kane-cli cover gaps <uc-id>       # the dossier — every AC of that use-case + next actions
kane-cli cover gaps --json        # the nested document (the figure, designed counts, per-UC pending rows with ready_command)
kane-cli cover gaps --mode agent  # same data as ONE `gaps` event + done.next[] ready-commands
```

**In a shared project** (a linked folder): `cover gaps` is refused. `kane-cli cover --mode agent` gives the project's own figure, one `coverage` event then `done`. A `coverage` event with `state: "computing"` and no `pct` means the project is still working its figure out: say so, and run `done.next` again in a minute. A run less than 5 minutes old may not count yet (`recent_run.may_not_count_yet: true`); say so and offer to check again. Its `done.next` commands carry their agent flag (`--mode agent`, or `--agent` for `testrun run`): run them as given. If a `next` command has no agent flag, add the one that command takes before running it.

The default `cover gaps` output is the **coverage ribbon** — a high-level band-table: one severity-ordered row per use-case with its designed count, its coverage and per-class debt counts, deliberately carrying NO commands. To act, drill in: `cover gaps <uc-id>` (the dossier) renders every AC of that use-case plus a `next` actions block — evidence first; surface its warning that re-running an authored test on a broken app may heal the test around the failure — or read `--json`, whose per-UC pending rows keep `ready_command`. `--rollup` no longer changes the figure: don't pass it (agent mode answers it with a `warning` `ROLLUP_IGNORED`). `--flat` and gaps' `--from` don't exist. With a `<uc-id>`, `--json` and agent mode close the document over that use-case.

## 8. Store rules — don't corrupt the user's graph

- `.context/` is **append-only and single-writer**. Never run two store-mutating commands concurrently (extract, review verdicts, design, ingest, reconcile, retire/revert/rebuild). On a lock error (`EXTRACT_LOCKED`, or reconcile's walk lock), another run is live: report it and wait — never delete lock files; a dead run's lock clears itself.
- Never hand-edit anything under `.context/`, and never `git merge` it — two histories merge cleanly in git and brick the store on the next read. Keep it gitignored — kane-cli adds `.context/` to the folder's `.gitignore` itself when it creates the store inside a git repository — `gitignore_updated` on the stream, or a `warning{message}` when the line could not be written (relay it and add the line yourself); `KANE_CONTEXT_GITIGNORE=0` keeps it out. To share it with a team, use a **location** (a GitHub repository, an S3-compatible bucket, or a folder) through `kane-cli context sync`, `kane-cli context push`, `kane-cli context pull` and `kane-cli context clone` — a Git repository used as a location is not the same as committing `.context/`. While a sync rebase is open the store refuses every other write with `SYNC_REBASE_PENDING` (the fence) — finish it or `kane-cli context sync doctor --abort`, never delete files. Rules, events and decisions: `references/context-sync.md`.
- Safe inspection any time (a linked folder refuses `explain`, `fsck` and `view`; there use `kane-cli context list --mode agent`): `kane-cli context list --json` (nodes with trust + freshness), `kane-cli context explain <ref>` (a node's full recorded history, no AI), `kane-cli context fsck` (integrity check), `kane-cli context view --no-open --out <path>` (writes a self-contained HTML graph snapshot to that path — never opens a browser, never touches the graph).
- Destructive verbs (`context retire`, `revert`, `rebuild`, `name --backfill`) exist and take `--yes` headless (how to script them, and `context name`: `references/assurance-upkeep.md` §Lifecycle automation contracts) — run them **only on an explicit user request**, never autonomously.

## 9. When things fail

Every refusal and failure code, what it means and what to do: `references/assurance-errors.md`. Two rules hold for all of them: never re-run a paid command blindly, and never delete a lock file.

## 10. Narration

Same philosophy as SKILL.md §1 — translate, don't transcribe:

- Surface: pause questions (the deliverable when paused), commits ("5 use-cases extracted, 3 promoted to trusted"), held items ("4 items are held for your review"), designed tests + gaps + warnings, the credit total, and each checkpoint decision you're asking the user for.
- Fold: `agent_activity` lines (thinking/tool noise) into at most one progress remark.
- In a terminal, every session ends with a **session summary** block — state, facts, the resume command, credits on pause/crash/held. Narrate from it; don't re-derive.
- Never show event/field names, cids, or raw NDJSON to the user.

## 11. When requirements change

A changed document is **one command**, not a second ingest: `kane-cli maintain reconcile --from <new file> --source-id <id> --mode agent`. Tests out of date for another reason, or an answered gap, take `kane-cli maintain evolve <uc>`. Read `references/assurance-upkeep.md` before either.

## Sharing a context store

For location setup, sync, pull, push, clone and rebase recovery, see [Sharing the context store](context-sync.md).
