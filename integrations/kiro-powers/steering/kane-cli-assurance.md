# Kane CLI — assurance steering (requirements → designed suite → coverage → upkeep)

Load this file when the user has **requirement documents** (a PRD, a spec, acceptance notes) and wants tests designed from them, coverage accounting ("what exactly is covered?"), or the suite kept current when requirements change. A description given in chat with no document is written to `requirements/<feature>.md` in the user's words and follows the same path. Never hand-write Kane test cases.

Requires kane-cli 0.6.1+ — on an older CLI, `kane-cli context …` fails as an *unknown command* (exit 2). That means the CLI is too old, not a typo: confirm with `kane-cli --version`, have the user update, and stop rather than improvising the workflow with other commands. Flags marked with a release (0.7.1+ … 0.8.6+) need at least that release — an *unknown option* error on one of them means the same thing.

# The journey — follow in order, stop at the checkpoints

```bash
kane-cli context ingest ./prd.md --mode agent                # 1. snapshot AND extract (0.7.1+ one flow; may pause — see below)
kane-cli context review --verdicts <file> --json             # 2. CHECKPOINT: user approves use-cases
kane-cli design tests --use-case <uc-ref> --mode agent --max 8   # 3. design ACs, scenarios, tests
kane-cli context review --verdicts <file> --json             # 4. CHECKPOINT: user approves the design
kane-cli testmd run .testmuai/tests/<t>_test.md --agent      # 5. author each kept test once (real browser)
kane-cli testrun run --match 't-' < /dev/null               # 6. batch replays from then on
kane-cli cover gaps                                          # 7. the coverage ribbon; drill in with `cover gaps <uc-id>` for commands
```

- On 0.7.1+, `context ingest --mode agent` lands the files and extracts them in one flow. On 0.7.2+ the stream is strict — every stdout line parses as JSON, nothing precedes it, and landing failures (bad path, unsupported file, refused URL) ride the stream as `error` + `done`. On 0.7.1 the landing receipts print as a few prose lines BEFORE the NDJSON (skip to the first `{` line — harmless on 0.7.2+), and a landing failure ends with prose + exit 1/2 and no stream at all — a refusal to fix, not a crash. `kane-cli context extract --mode agent` remains the re-run/resume entry; on older releases run it after every ingest.
- Ingest accepts text/markdown/structured text (2MB), images (5MB), PDF (25MB, 0.6.7+), DOCX (25MB, 0.6.10+), Jira issue URLs (0.6.11+ — Jira must be connected in the user's LambdaTest Integrations screen; the refusal says so if not; 0.7.2+ also ingests all comments, and an issue last ingested pre-0.7.2 versions once on its next re-ingest — the upgrade catching up, not a content change), Confluence page URLs (0.7.2+ — full URL, same Atlassian connection with Confluence access; default id `page-<id>`), Linear issue URLs (0.8.6+ — needs a Linear connection; all comments identity-bearing; a recycled key refuses with retire/`--as` recovery; id = lowercased key) and Linear document URLs (0.8.6+ — slug must end in the 12-hex id; workspace pages refuse; id `doc-<id>`), and any public web page URL (0.8.3+ — the catch-all; server-side fetch; id = URL slug + short hash; paywalled/blocked/non-HTML/private-address pages refuse in plain language). Remote ids share one space (0.8.6+): an id already backed by a different kind of source refuses — retire it or use `--as`, never retry blindly.
- The two checkpoints are the **user's** decisions: everything the agents emit is unreviewed (`derived`) until a human promotes it. Do not auto-approve unless the user explicitly said to — and then enumerate what you promoted. 0.7.1+ adds structured verdict flags (`context review --approve/--skip/--defer <refs...>`); `--skip`/`--defer` leave items queued. Rejections land as non-destructive holds — actually archiving needs the user's explicit `--allow-archive --because "<reason>"` (refused under `--mode ci`).
- Extract, design, and reconcile consume credits (reported per turn on the stream — surface the total). `--max` caps deliverable size (scenario+test pairs), **not** spend. *(0.11.0)* When the document itself limits the tests ("Exactly 2 tests"), design follows it and its summary says what was left out; `--max` and the user's own words win. Pass that on.
- Never run two store-mutating assurance commands at once — the `.context/` store is single-writer, and extraction holds a store lock (`EXTRACT_LOCKED` = another run is live; wait, never delete locks). Never hand-edit the store.

# The pause loop — exit 3 is a pause, NOT a failure

The conversational assurance commands (`context ingest`/`extract`, `design tests`, `maintain reconcile`) take **`--mode agent`** (never `--agent`; bare non-TTY exits 2 — the `cover` reads have no such gate). Every question pauses an agent-mode run: exit `3` + a `session_paused` event carrying the questions in full (options, recommended answer, risk, rationale) and the exact resume command. Never drop a pause:

1. If your context clearly answers the question, answer it; otherwise ask the user, showing the options and the recommendation.
2. Resume in **plain words**: `kane-cli context extract --resume <sid> --mode agent --message "<the answer>"` — or, on 0.7.1+, by id (`--answer q1=2 --answer q2="<typed value>"`) or by landing the source the agent needs (`--with-source <path|url>` — the pending questions defer while it reads, then only what's still open is re-asked).
3. Sessions are durable on 0.7.1+ — a crash that left a checkpoint exits 3 with the resume command. They expire in 24 h; `kane-cli context sessions --json` lists them; `sessions clean <sid>` removes one you abandoned.

This exit-3 meaning applies to these assurance commands only — `run`/`testmd`/`testrun` keep 3 = timeout/cancelled.

# Design rules

Gates return commands, not dead ends (0.7.1+): designing an unreviewed or already-designed use-case exits 2 with the runnable follow-ups in the event's `next[]` — offer those to the user; never auto-run `--force` or `--allow-unreviewed`. There is no `--because` flag on `design tests`. Present the designed tests plus **gaps and warnings** — first-class output, not noise — then stop at the review checkpoint.

# Gaps (0.10.21+)

A gap is what a design couldn't settle by itself: a decision between options, a value the source never states, a source a check needs, or a test cut by the scenario limit. A design ends with their count (`open_gaps` on the stream).

```bash
kane-cli gap list --mode agent                   # the open gaps; --use-case, --type decision|value|source|limit, --pending, --status, --legacy
kane-cli gap show <gap> --mode agent             # what it asks, what was assumed, the ways to settle it
kane-cli gap resolve <gap> --accept --mode agent # exactly one way: --accept, --not-relevant, --manual, --choose <n>, --text "<answer>", --value <v>, --source <id>, --answer <id>, --reopen
```

- Settle a gap on the user's word, never on your own. `--accept`, `--manual`, `--not-relevant` and the assumed option need no update. `--text`, `--value`, `--source` or another option answers it, and the tests don't match the answer until `kane-cli maintain evolve <use-case>` runs (credits): `done.next` names it.
- `gap list --mode agent` prints one JSON row per gap and **no `done`** (read the exit code); a last `{hidden_old, next}` line is not a gap. `gap show` ends `gap` + `done`, `gap resolve` ends `gap_resolved` + `done`.
- `--type value` rows carry `type: "product_number"`; ids are `gap-3` in JSON, `GAP-3` in tables. Reopen only while `canReopen` is true; otherwise answer again.
- In a folder linked to a shared project the gaps are the project's, and `gap resolve` writes there at once. `cover gaps` is the coverage worklist, a different command.

# The authoring bridge

On 0.8.4+, batch designed tests directly with `kane-cli testrun run` — unauthored members classify as `author`, the run authors them, and the evidence consolidates afterwards (best-effort); `--from-context` selects members by assurance test ids. On pre-0.8.4 CLIs, `testrun` refuses never-authored members (`missing_meta`) — author each once with `kane-cli testmd run` first. Designed tests may carry `{{variables}}` for values the requirements never pinned: design declares each name it invents as an empty stub in `.testmuai/variables/assurance.json` and reports them (`variables_declared` during the run, `variables_summary` on a clean completion); surface them as a to-do and fill them before any run, per **Fill the variables before any run** in the `kane-cli-run` steering file, or the run types the placeholder as written. On 0.8.2+, `kane-cli cover gaps` is the **coverage ribbon** (one row per use-case, no commands); drill into `cover gaps <uc-id>` for every AC plus a `next` actions block, or `--json` for `ready_command` rows (`--rollup lenient|strict` picks the proven formula; `--flat` and gaps' `--from` are removed and refuse; `--mode agent` delivers the same data as one event plus `next[]`). A failing row leads with the evidence command — surface its warning that re-running an authored test against a broken app may heal the test around the failure.

# When requirements change

One command — never `context ingest` the new version first (reconcile re-ingests itself):

```bash
kane-cli maintain reconcile --from ./prd-v2.md --source-id prd --mode agent
```

It triages ADD / MODIFY / ARCHIVE rows on its own event stream; agent mode auto-applies the safe ADD/MODIFY tier and exits 3 with a stored plan when ARCHIVE rows need the user — archiving is never applied headless. Re-running the same command is idempotent (it resumes the plan, not the bill). `kane-cli maintain evolve <ref>` re-designs a stale use-case. On 0.8.21+ `--mode agent` puts its blast-radius question on the stream: the first call ends paused (exit 3) with `evolve_target` (the blast radius) and `evolve_paused` (`pending_questions`, id `evolve:<use-case>`, options proceed / decline). Present the blast radius with the question, as with any pause, and answer on the next call with `--answer evolve:<use-case>=1` (proceed) or `=2` (decline). The design run's events then arrive between `child_start` and `child_end`, and `evolve_diff` follows a clean design run; a design session that pauses is resumed first, then evolve is run again for the diff. After a partial answer the `next` commands carry the answers already given, so read one before running it. On older CLIs evolve is interactive-only: suggest the terminal rather than scripting around it.

0.7.2+ additions: in a terminal, reconcile holds every proposed change behind a review card — approve commits, reject drops with zero residue, defer mints a durable gap visible in `cover gaps`, and verdicts persist so Ctrl+C loses nothing (bare `--apply` resumes a held review agent-free; a headless run that meets one refuses, its message ending `[HELD_REVIEW]`). `--from` also takes the same remote URLs ingest takes — Jira/Confluence (0.7.2+), web pages (0.8.3+), Linear issues/documents (0.8.6+) — `--source-id` is then optional, and a contradicting one refuses. A head-move under a source a live session holds for review refuses with a `[SOURCE_HELD]` message marker (finish the named session first); an unreadable session file fails closed (`[SESSIONS_UNREADABLE]` — list/clean the sessions). After a deferred reconcile change, the store fails integrity checks and refuses commits on older kane-cli versions — machines sharing a store upgrade together. The re-extract child's events ride the reconcile stream itself, stamped `verb: "reconcile"`.

# Present, don't transcribe

Surface: pause questions, commits in plain language ("5 use-cases extracted, 3 promoted to trusted"), held items ("4 items are held for your review"), designed tests + **gaps + warnings** (first-class output), credit totals, and each checkpoint decision. At the checkpoints, present the material, not the counts: enumerate with `kane-cli context list --json --inferred` and pull item content with `kane-cli context explain <ref> --json`. Fold thinking/tool noise. Never show event names, cids, or raw NDJSON. `kane-cli design explain <ref>` answers "why does this test exist?" with zero AI cost.

## Sharing a context store

Use `kane-cli context sync setup` in a TTY for guided GitHub, S3 or folder setup. For automation, bind a location with `context sync add <name> <descriptor> --mode agent`; use a descriptor supplied by your team’s configured provider, not a guessed URL. `context clone <descriptor> <dir> --mode agent` creates a local store bound as `origin`.

Inspect first:

```bash
kane-cli context sync list --mode agent
kane-cli context sync status origin --mode agent
kane-cli context sync doctor --mode agent
```

`status` never writes. `doctor` diagnoses the chain and open rebases without writing unless `--abort` or `--export` is requested. `context sync remove <name>` forgets the location but retains its witness.

`context pull [name] --mode agent` imports verified records; `context push [name] --mode agent` publishes local work and refuses if remote work has not been pulled. `context sync [name] --mode agent` finishes an open rebase, pulls and publishes. These use the agent envelope with verb `sync` and final `done`; inspect the outcome and exit code.

When both sides changed, `context pull [name] --rebase --yes --mode agent` explicitly permits replacing local records after their common position (saved first); it does not answer conflicts. For an open rebase, supply repeatable `--answer <decision-id>=keep-theirs|apply-mine|apply-mine-as-new` to `sync` or `pull`, choosing each answer from the reported decisions. Do not silently choose answers or delete records/locks. Use `sync status` and plain `sync doctor` before recovery. Provider-specific descriptor examples and interrupted-rebase recovery still need additional verification before being prescribed here.

## Lifecycle automation contracts

`context name`, `context retire`, and `context revert` accept `--mode agent` and emit an envelope ending in `done`. Destructive agent-mode operations require `--yes` even when stdin is a TTY. Other modes retain human output. Read commands use their documented `--json` flags; do not assume they all accept `--mode`.

`context review --mode agent` / `--json` returns review outcome rows on success rather than the conversational `done` contract. Early agent-mode errors may emit `error` plus `done`; check command-specific output and process exit.
