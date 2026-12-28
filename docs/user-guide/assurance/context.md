# Building the context graph

`kane-cli context` builds a local, content-addressed knowledge store (`.context/` in your project directory) from your requirement documents, and extracts **use-cases** from them with an AI agent. It is the first stage of the [assurance lifecycle](./overview.md): Source → Use-case → Scenario → AC → Test.

```bash
kane-cli context ingest ./prd-online-store.md   # snapshot a source — and extract it (one flow)
kane-cli context extract                        # extract every pending source (interactive chat)
kane-cli context review                         # promote proposals to trusted
kane-cli context list                           # see what you have
```

<a name="ingest"></a>
## `context ingest` — snapshot your sources (and extract them)

```bash
kane-cli context ingest <src...> [--as <id>] [--mode <mode>] [--plan] [--force] [--trust <dial>]
```

Snapshots one or more files into `.context/` (the store is created on first use) **and then extracts them** *(0.7.1)*:

- On a terminal, the run continues straight into the interactive extract chat.
- `--mode agent` extracts headless on the NDJSON stream (one `ingested` event per landing, before the extraction begins — see [Automation](./automation.md#the-ndjson-stream---mode-agent)); `--mode override` extracts headless too, auto-taking every default.
- `--mode ci` — or piped stdin without a `--mode` — **lands only**: the files snapshot, nothing extracts, exit `0`, with a guidance line on stderr telling you what to run next.
- `--plan`, `--force`, and `--trust` pass through to the extraction; they refuse under the land-only modes.

Receipts adapt to the surface: a terminal prints the human copy (`landed prd (prd.md) — new source`); `ci`/piped runs keep the byte-exact script contract below. *(0.7.2)* Under `--mode agent` nothing prints outside the stream — the landing receipt is the `ingested` event itself.

```
$ kane-cli context ingest ./prd-online-store.md --mode ci
created  prd-online-store  source sha256:0661…  blob sha256:3db8…
```

Each source gets a stable id — by default the filename slug (`prd-online-store.md` → `prd-online-store`), or pass `--as <id>` to name it yourself.

Ingest is deterministic about identity:

| You ingest… | Result |
|---|---|
| same id, same bytes | `unchanged` — nothing written |
| same id, new bytes | `versioned` — the source's head moves; everything extracted from the old snapshot goes **stale** |
| a new id | `created` |
| identical bytes already ingested under a different id | interactive relocate offer (default yes); non-TTY mints the new id and prints a hint |
| an earlier version of a source you already have *(0.11.0)* | not added, exit `2` (`EARLIER_VERSION`): this folder already has a newer one. `--force` adds it anyway |

Two lineage helpers:

- **`--as` records versions**: a colleague hands you `PRD-v2.md` of an existing source `prd` — `ingest PRD-v2.md --as prd` records it as a new *version* of `prd` (head moves, dependents go stale). `--as` names one identity, so it refuses more than one file.
- **Version suggestion (terminal only)**: ingesting `prd-v2.md` when a source `prd` already exists prompts "looks like a new version of `prd` — ingest as `prd`?". Accept and it versions `prd`; decline and `prd-v2` mints as its own source. Piped runs never prompt and never auto-link — pass `--as` explicitly in scripts.

### Accepted media

Only allowlisted media is accepted — anything else is rejected with `UNSUPPORTED_MEDIA`, and each type has its own size cap (`FILE_TOO_LARGE` beyond it):

- **Text, cited verbatim by line** (2 MB): `.txt`, `.md`/`.markdown`, and the structured-text family `.json`, `.yaml`/`.yml`, `.toml`, `.xml`, `.log`. Structured files are ingested as-is — a malformed JSON is still citable evidence. Files must be valid UTF-8 (`ENCODING_UNSUPPORTED` otherwise); a file with very long lines (e.g. minified JSON) ingests with a warning, since line anchors lose granularity — consider pretty-printing first.
- **Images, cited whole-image** (5 MB): PNG, JPEG, WebP.
- **PDF** (25 MB): the document's text becomes the citable text (page-marked), and embedded images become citable parts of the same source. PDFs need selectable text — scanned documents refuse with `PDF_NO_TEXT_LAYER`, password-protected ones with `PDF_ENCRYPTED`; every refusal names its remedy (split a very large document, re-save an encrypted one).
- **Word documents (`.docx`)** (25 MB): converted to a plain-text projection (body, headers/footers, footnotes, tables; tracked changes as the final view) plus embedded images as citable parts — anything not extracted leaves an explicit marker, nothing vanishes silently. Password-protected files and legacy binary `.doc` are refused with save-as guidance.
- **Jira issues, by URL**: pass an issue URL instead of a file — `kane-cli context ingest https://<your-site>/browse/PROJ-123`. Jira must be connected in your LambdaTest Integrations screen (the refusal points you there). Ingested: the summary, description, custom fields, the attachment inventory (image attachments become citable parts), and *(0.7.2)* **all comments** — author, timestamp, and body, with every line citable. Comments are part of the issue's identity: if they can't be read, the whole ingest refuses rather than recording the issue without them. Re-running the URL is `unchanged` or `versioned`, exactly like a re-ingested file; an issue last ingested before 0.7.2 versions **once** on its next re-ingest (per source, only when you re-ingest it — nothing migrates on upgrade). The default source id is the lowercased issue key (`--as` overrides). Refusals name their remedy: an expired Atlassian connection asks you to resync it in the Integrations screen, a missing connection to create one there, and an issue outside the integration's selected projects to add that project there.
- **Confluence pages, by URL** *(0.7.2)*: pass a page URL — `kane-cli context ingest https://<site>/wiki/spaces/<KEY>/pages/<id>/…`. The same Atlassian connection serves Jira and Confluence, but it must have Confluence access — a Jira-only connection refuses up front with reconnect guidance. Ingested: the title, space, labels, the page body (every line citable), and the attachment inventory (image attachments become citable parts). Re-ingesting reads the **latest** page version, and identity follows content: an edit that changes nothing you'd cite — or a bare version bump — is `unchanged`; a body change is `versioned`, with staleness flowing to items extracted from the old snapshot. The default source id is `page-<id>`; short-links (`/wiki/x/…`) aren't supported — open the page and use its full URL.
- **Self-hosted Confluence pages, by URL** *(0.10.17)*: a page on a Confluence you host yourself is read through your account's self-hosted Confluence connection, which you create in your LambdaTest Integrations screen — the CLI never contacts your server itself. Pass the page's link in any of its usual forms: `https://<your-confluence>/spaces/<KEY>/pages/<id>/…`, `…/pages/viewpage.action?pageId=<id>`, or `…/display/<KEY>/<Title>` (the page with exactly that title in that space; when there is none, the ingest refuses with `no page titled "…" in space <KEY>`). A link is read this way only on the connection's own host: once the connection has been checked, a Confluence-style link anywhere else — a public wiki, for example — is read as a [web page](#accepted-media). While the connection can't be checked (for example, your server isn't answering), every link in these three forms is refused, a public wiki's too, so a private page is never saved as a sign-in screen; try again once it answers. What's ingested, and how re-ingesting versions the source, is the same as for Cloud pages: title, space, labels, the body (every line citable) and image attachments as citable parts, under the default id `page-<id>`. Confluence adds a fresh security token (`atl_token`) to some links on every read; it's dropped, so re-reading an unchanged page stays `unchanged`. A page that embeds a live macro, such as *Recently Updated*, can still read as a new version each time. In a folder linked to a shared project, a `…/display/<KEY>/<Title>` link is refused before anything is read, because its id isn't in the address: use the page's `…/pages/<id>` link, or name the id with `--as`. Short links (`…/x/…`) aren't supported — open the page and use its full URL.
- **Linear issues, by URL** *(0.8.6)*: `kane-cli context ingest https://linear.app/<workspace>/issue/KEY-123` — slug, query, and `#comment` variants of the same issue all converge on one source. A Linear connection for your account is required; without one the ingest refuses up front and points you at the Integrations screen. Ingested: the title, description (every line citable), workflow fields (status, priority, project, labels), **all comments including threaded replies** — comments are part of the issue's identity, so a failed or partial comments read refuses the whole ingest — and images, inline and attached, as citable parts; attachment links to other apps are listed, never fetched. Identity follows the issue itself: renaming a team key continues the *same* source (`versioned`), while a recycled key — the same key pointing at a different issue — refuses with a retire/`--as` recovery. The default source id is the lowercased key (`eng-42`); `--as` overrides.
- **Linear documents, by URL** *(0.8.6)*: `kane-cli context ingest https://linear.app/<workspace>/document/<slug>` — the slug must end in the document's 12-hex id. The connection needs document access (the refusal carries a resync hint otherwise). Ingested: the document body (every line citable) plus its inline images. The default id is `doc-<id>`; `--as` overrides. Workspace pages — project, team, or view URLs — aren't ingestable and refuse loudly: ingest their issues or documents individually.
- **Web pages, by URL** *(0.8.3)*: any public page URL that isn't a Jira issue, Confluence page, or Linear issue/document — `kane-cli context ingest https://docs.example.com/guide`. The page is fetched and converted to text by the service (the CLI never fetches pages itself), with every line citable. The default id is a slug of the URL plus a short hash, so the same URL always converges on the same source; `--as` adopts a custom id, and re-ingesting a **different** URL under an adopted id asks first on a terminal (headless it refuses — keep the pages under separate ids instead). Re-ingesting an unchanged page is `unchanged`; a content change is `versioned` with staleness flowing to items extracted from the old snapshot — title, redirect, status, or timestamp changes never move the head. Always the live page: there is no point-in-time read. Inaccessible pages — not found, behind a login or paywall, bot-blocked, non-HTML, too large, timing out — refuse with the reason in plain language, and private or internal addresses are refused.
- **Remote ids share one space** *(0.8.6)*: a Jira `ENG-42` and a Linear `ENG-42` both mint `eng-42`, so a URL whose id is already backed by a different kind of source refuses with a recovery — retire the existing source, or adopt the new one under `--as` — never a silent replace. (linear.app pages ingested as *web* sources before 0.8.6 remain separate sources: retire them or keep both.)

When the new bytes are a **changed version of a source you already extracted from**, prefer [`kane-cli maintain reconcile`](./maintain.md) over a bare re-ingest — it records the same head move *and* triages what the change means for your suite, in one step.

<a name="extract"></a>
## `context extract` — propose use-cases

```bash
kane-cli context extract [--plan] [--force] [--source <id>] [--mode <mode>] [--trust <dial>]
kane-cli context extract --resume <sid> [--message "<text>"] [--answer <q>=<v> ...] [--with-source <ref>]
```

Runs the extraction agent over **every ingested source whose current snapshot has no committed extraction yet**. `context ingest` is the primary entry (it lands your files and then runs exactly this); the bare `extract` sweep is for re-runs, `--source` pins, and `--resume`.

Two batch rules *(0.7.1)*:

- **The sweep continues past failures.** A per-source failure prints one line and the sweep moves to the next source; the run exits `1` at the end if anything failed. A failed source simply retries on the next run — no `--force` needed.
- **One extraction per store.** A run holds an extraction lock for its duration; a second concurrent run refuses immediately with `another extraction is running on this context (pid N) — retry when it finishes` (exit `2`, code `EXTRACT_LOCKED`). A dead run's lock clears itself.

What the agent does:

- Reads each source and proposes use-cases with **verbose descriptions** (flows, inputs, states, boundaries) and **`criteria[]`** — short, cited sketches of the acceptance-relevant promises the source states. Criteria are hints for [`kane-cli design`](./design.md), never test oracles.
- **Cites everything.** Every proposal must quote exact evidence from the source; fabricated evidence is rejected before anything is written. (Image evidence cites the image itself — there is no text to quote.)
- **Asks when the source is ambiguous.** Conflicting requirements become clarifying questions with options, a recommended default, and a risk level.
- **Grounds itself in what you already have.** The agent explores the existing graph read-only before proposing, so a use-case you already committed becomes new evidence on the existing node (shown as `≈ matches`) instead of a duplicate.

Extraction stops at the use-case. Scenarios, ACs, and tests are minted by the [design engine](./design.md) — each stage can only create its own kinds.

Flags:

| Flag | Meaning |
|---|---|
| `--plan` | Stop after the proposal: print it (with `≈ matches` dedup flags) and commit nothing |
| `--force` | Re-extract sources even if their current snapshot was already extracted |
| `--source <id>` | Extract exactly this ingested source instead of the whole corpus |
| `--mode <mode>` | Ask policy for headless runs: `agent` \| `ci` \| `override` — see [Automation](./automation.md) |
| `--trust <dial>` *(0.7.1)* | `auto` (the default: new items commit as `derived`, queued for review) \| `hold` (everything new is **held** for your review — nothing commits until you decide; headless-only, and `ci` refuses it). Hold works best one source at a time (`--source <id>`) |
| `--resume <sid>` | Resume a paused session ([sessions](#sessions)) |
| `--message "<text>"` | With `--resume`: answer the pending questions in plain words |
| `--answer <q>=<v>` *(0.7.1)* | With `--resume --mode agent`: answer a pending question by id — see [Automation](./automation.md) |
| `--with-source <ref>` *(0.7.1)* | With `--resume`: land this file or URL **first**, set the pending questions aside, let the agent read it — it then re-asks only what's still open |

### The interactive session

The chat has two zones. The **scrollback** is the complete session journey — source banners, the agent's narrative, its reasoning and tool lines, each turn's proposals as an **item table**, answer receipts, commit receipts, and the closing session summary. The **live region** below holds only what's happening now: the working line (**ctrl+t** expands the agent's reasoning), and one panel.

*(0.8.2)* A compact three-line status bar sits between the scrollback and the live region, aggregating the session's state; its last line lists **only the keys that work right now**, so the legend is always true.

**Everything is a panel** — there is no free-typing command line. Each state presents its actions as selectable rows; the cursor starts on row 1, and **row 1 is always the recommended next step**. `↑↓` move, `⏎` selects, digits jump, and **typing anywhere** seeds the trailing `✎` free-text row's inline editor — your words become an answer on a question, or steering between turns ("make UC-4 high risk", "also cover the coupon path").

**Item tables and ids.** Every new item mints a short sequential id — `UC-4`, `AC-12`, `T-3` — assigned at mint and never renumbered. Both sides of the conversation use them: the agent discusses items by id, and your steering resolves them case-insensitively. Each turn's items render as a table (id · title · a kind-appropriate badge · summary), sorted high → medium → low risk; a row whose commit hasn't landed yet shows `(staged)` instead of a fake id. The id namespace is reserved — [`context name`](#housekeeping) refuses it. Legacy nodes keep their verbose slugs; they receive ids only if you explicitly run `context name --backfill`.

**Questions.** When the agent needs answers, the question panel takes over: each question shows its options with the recommended one pre-selected, its rationale, and its risk. Multi-select questions render real checkboxes — **space** toggles, `✔ done — confirm selection` submits. **Esc steps back** onto a previously answered question for a re-pick (echoed as `↳ changed`), and *(0.8.2)* `← →` move between the questions of a batch. One batch action — `» Go with recommendations (tab)` — answers everything unresolved with the recommended picks. When an option needs a typed value ("Provide the URL"), the row opens an inline editor so the answer carries the pick and your value together.

**Adding a source mid-session** *(0.7.1)*. The **`@` key** (shown in the panel legend when available) opens the attach panel: one editor for a path or URL. Submitting sets the whole question batch aside — nothing is answered, nothing is lost. The source lands and commits, the agent reads it, narrates what it settled, and re-asks only what's still open; answers you had already given pre-fill on the re-ask. Only sources **you** provide can land — a path the agent invents on its own refuses (`INGEST_UNAUTHORIZED_REF`) and nothing lands. Headless, the same move is `--resume <sid> --with-source <path|url>`.

*(0.7.2)* When a landed source is a **new version of a source the graph already knows**, it is never blindly re-extracted. Instead, the next check-in offers `review change(s) detected in <source>` as its first row — `later` stays available, and the offer returns at each check-in until you take it. Selecting it walks the held changes as review cards, the same review [`maintain reconcile`](./maintain.md) runs. While a source is held for review, a reconcile cannot move its head until that review finishes.

**Between turns**, the idle panel offers the state's actions — typically `looks good — finish the session` (row 1), `design tests for a use-case…` (a picker that chains straight into a design run and returns), `view the N drafts`, and `✎ tell me what to change`.

**The view explorer.** Any `view …` row opens a read-only explorer over the session's items; `⏎` on an item opens its full dossier — status, risk, every content field, its criteria with their raw cites (`cite <source-id> <anchor> — "verbatim quote"`), provenance, and dependencies by id. Esc walks back. It is view-only by construction — decisions happen in the panels.

**Ctrl+C asks for a pause, not a crash.** The first press asks the agent to save the session; a second Ctrl+C at any point is an immediate hard exit. Finishing cleanly is the idle panel's row 1. *(0.8.2)* However a session ends — finished, paused, interrupted, or crashed — it prints one **session summary** block into the scrollback: the state, what happened (paused, crashed, and held summaries include the credits used), the exact resume command whenever the session is resumable (including the `--message` form), and the trace line. A pause exits `3`; a save that can't complete within a few seconds exits `130` with an honest `interrupted — session not saved`.

During the chat, proposals commit as **drafts** (`derived`) — reviewing and promoting them is [`context review`](#review)'s job, below.

### Pausing and resuming

When the agent needs an answer you're not there to give (or you Ctrl+C, or the process dies), the session is saved and the run exits `3` with the exact resume command — even when the process dies mid-run *(0.7.1)*. Resume any time within 24 hours:

```bash
kane-cli context sessions                       # list resumable sessions + their resume commands
kane-cli context extract --resume <sid>         # re-presents only what's still unanswered
kane-cli context extract --resume <sid> --message "Account required — the update supersedes the old section"
kane-cli context extract --resume <sid> --mode agent --answer q1=2 --answer q3="https://app.example.com"
kane-cli context extract --resume <sid> --with-source ./addendum.md
```

`--message` answers **in plain words** — the agent maps your statement to its own pending questions; a statement that answers nothing pending is treated as steering. `--answer` *(0.7.1)* answers **by id** for scripted resumes (`--resume --mode agent` only). Resume is honest about what happened in between: questions answered elsewhere are never re-asked, defaults assumed in your absence are reported (`N default(s) were assumed while you were away`), and your earlier answers pre-fill rather than auto-submit.

## In a shared project

In a folder linked to a [shared project](./shared-projects.md), `context ingest` and `context extract` add documents and use-cases to the project instead of to a local store. The first `ingest` or `extract` in a new folder is also how you [link it](./shared-projects.md#link-a-folder-to-the-project).

```bash
kane-cli context ingest prd.md                 # at a terminal: upload, then the extract chat
kane-cli context ingest prd.md --mode agent    # an agent: upload and extract on one stream
```

**Ingest** uploads each document to the project, then goes straight into the extract chat in the same session. It takes the same kinds of source as a local store: files, and web, Jira, Confluence and Linear addresses, which are fetched on your machine with your own access. It says what it added:

```text
✔ added prd.md to this session
```

or, for a document already in the project, `✔ prd.md is already in "Checkout revamp", unchanged`. A **new version** of a document the project already has opens a review of what changed, one card per change, instead of a new extract. Add a new version on its own: with other documents in the same command, nothing is added.

With no terminal and no `--mode` (CI, a pipe), ingest only uploads, and leaves the session for later:

```text
added prd.md to session <sid>, not saved yet
extract: kane-cli context extract --resume <sid>
```

**Extract** proposes use-cases from the documents the project hasn't read yet. When there's nothing left to read, it opens no session:

```text
nothing new to extract: every source is already read
next: to add more, run:
  kane-cli context ingest <files>
```

**Finish and save.** In the chat, `looks good — finish the session` approves the use-cases this session proposed, then asks `save this session to "<project>"?`. Choose `save now`, and the use-cases reach the project. In agent mode the session ends with `session_complete` and saves nothing: run its `next`, `kane-cli context sessions save <sid> --yes --mode agent`.

**Changes to use-cases the project already has** *(0.10.21)*. An extract can propose a change to a use-case the project already has; the session holds it rather than changing the use-case at once. Finishing the session in the chat applies each held change as that use-case's next version, approved, and says `updated uc-1 with the change from this session`. A change whose use-case or source changed since stays held with the session, and the chat says so. A session saved from agent mode keeps its held changes unapplied: the save reports `N changes to existing use-cases, saved but not applied`.

**Approving use-cases.** `context review` isn't available in a linked folder, so finishing the chat is how use-cases are approved. An extract in agent mode leaves its use-cases **proposed**, and designing one then needs `--allow-unreviewed`: see [Designing tests](./design.md#in-a-shared-project).

**Pausing.** Press `Ctrl+C`, close the lid, or lose the connection, and the session pauses: `your work is safe — resume it from any machine`. Go on with `kane-cli context extract --resume <sid>`. An extract that read two or more documents and then paused can't be resumed or saved. It says so, and prints the commands that discard it and start again with the same documents. To keep every extract resumable, add one document at a time.

**What's different in a linked folder:**

- `--mode ci` isn't available on `context extract`. Use `--mode agent`.
- `context ingest --plan` and `--mode override` aren't available.
- `context extract --plan` and `--with-source` don't apply.
- `context list` shows the project's sources, use-cases, scenarios and tests. `--type` takes `source`, `usecase`, `scenario` or `test`; `--all` isn't available.
- `context review`, `context explain`, `context view` and the housekeeping commands (`retire`, `name`, `revert`, `fsck`, `rebuild`) work on a local store only.
- Each agent turn of the extract uses credits, as it does locally.

<a name="review"></a>
## `context review` — review outside the extract session

In a folder linked to a shared project, `context review` isn't available: see [In a shared project](#in-a-shared-project).

```bash
kane-cli context review [--queue derived|skipped|archived|drift] [--verdicts <file>] [--json]
kane-cli context review --approve <refs...> | --skip <refs...> | --defer <refs...>       # 0.7.1
kane-cli context review --verdicts <file> --allow-archive --because "<reason>"           # 0.7.1
```

Walks existing nodes through the review checklist, landing every verdict as one batched record:

- `derived` (default) — everything unreviewed
- `skipped` — strictly the items you skipped during an extract review
- `archived` — resurrection candidates: an explicit approve restores trust
- `drift` — a **listing only** (works without a TTY): nodes whose evidence is stale or orphaned, with their pinned sources — the re-extract worklist

In any queue: approve promotes, reject archives (a trusted node *can* be demoted), and edit mints a new version that supersedes the old one — nodes are immutable, so edits never rewrite history and existing references never break.

**Headless verdicts** — `--verdicts <file.json>` is a JSON array of

```json
[{ "ref": "uc-manage-the-cart", "resolution": "approved" }]
```

with `resolution` one of `approved | edited | rejected | skipped | supersede` (plus optional `reason`, `edit`, `supersede_target`). It is atomic: every ref must resolve and sit in a verdict queue, or nothing commits (exit `2`). With `--json`, each landed verdict echoes as one NDJSON row.

**Archives need explicit consent** *(0.7.1)*. A headless rejection no longer destroys anything: `--verdicts` holds rejected entries as non-destructive `pending_archive` facts (exit `0`, with a loud summary). Actually archiving them requires `--allow-archive` **and** `--because "<reason>"` — the reason goes on the record. Under `--mode ci`, archives are refused under any flag (exit `2`, atomic).

**Structured verdicts** *(0.7.1)* — the flag form for scripted single decisions: `--approve <refs...>` lands approvals; `--skip` and `--defer` record nothing and leave the items queued. The three are mutually exclusive with `--verdicts`.

There is deliberately no auto-approve mode for review — trust requires a human decision; the structured flags and `--verdicts` land *your* decisions, they never invent them.

<a name="inspect"></a>
## Inspecting the graph

### `context list`

```bash
kane-cli context list [--type source|usecase] [--inferred] [--stale] [--all] [--json]
```

Lists nodes with their trust and freshness. `--inferred` shows only unreviewed (`derived`) nodes, `--stale` only stale or orphaned nodes (evidence pinned to an outdated snapshot, or no live source at all), `--all` includes superseded versions (hidden by default). `--json` emits one JSON object per line.

### `context view`

```bash
kane-cli context view [--out <path>] [--open|--no-open] [--json]
```

Renders the whole graph as a **single self-contained HTML page** — swimlanes per use-case, provenance edges back to the source, trust and staleness at a glance, a commit rail along the bottom, and click-through detail panels with each node's lineage. It is a snapshot (no server; works offline); re-run to refresh. Piped runs write the file and print its path instead of opening a browser; `--json` prints the computed payload for scripting.

### `context explain`

```bash
kane-cli context explain <ref> [--json]
```

Replays a node's recorded history straight from the store — **no model call, ever**: when it was minted and why, every review verdict, edits and supersessions, name assignments. `<ref>` is a logical id (`uc-manage-the-cart`) or a cid.

<a name="sessions"></a>
### `context sessions`

```bash
kane-cli context sessions [list|show|clean] [<sid>] [--all] [--json]
```

Paused extract *and* design sessions live under `.context/sessions/` for 24 hours. `list` shows each with its pending-question count, expiry, and ready-to-paste resume command. `show <sid>` prints everything the paused agent is waiting on — the questions in full, any defaults it assumed in your absence, and the resume forms. `clean` garbage-collects expired sessions (`clean <sid>` removes one; `--all` removes everything).

## Housekeeping

### `context retire`

```bash
kane-cli context retire <source_id> [--reason <text>] [--yes]
```

Retires a source. Its use-cases are **not** deleted — they read `orphaned` once no live source evidences them. Fully reversible via `revert`.

### `context name`

```bash
kane-cli context name <ref> <slug>          # name one node
kane-cli context name --backfill [--yes]    # assign ids to every unnamed node
```

Assigns a stable name. Names are never part of a node's identity — renaming never re-addresses — and names follow edits, so a name assigned to version 1 keeps resolving to the current version. The sequential-id namespace (`uc-3`, `ac-12`, …) is reserved for ids assigned at mint — `name` refuses it (exit `2`).

### `context revert`

```bash
kane-cli context revert <seq> [--reason <text>] [--yes]
```

Inverts a record's effects by appending a compensation record — mints are tombstoned, heads move back, trust states are restored. History is never rewritten: the store keeps both the mistake and its correction. Reverting a revert restores the original effects.

### `context fsck` / `context rebuild`

`fsck` verifies the full record chain and checks the read caches for drift (exit `1` on any issue) — run it whenever hands touched `.context/` directly. `rebuild` wipes the derived caches and regenerates them from the verified records; it is always safe.

**Destructive-verb rule:** `retire`, `revert`, `name --backfill`, and `rebuild` prompt for confirmation on a terminal (default No) and require an explicit `--yes` headless. Read commands never create a `.context/` store in a directory that has none — only `ingest` and `extract` do.

## Trust and freshness

| Trust | Meaning | How you get there |
|---|---|---|
| `derived` | machine-proposed, unreviewed | extraction commit (or a skip verdict) |
| `trusted` | human-confirmed | approve or edit in review |
| `archived` | human-rejected | reject in review |

Freshness is orthogonal: `fresh` / `stale` (the source snapshot moved) / `orphaned` (no live source evidences it) / `superseded` (this version was replaced). A stale use-case is still trusted — it just needs re-verification against the new snapshot, which is exactly what [`kane-cli maintain reconcile`](./maintain.md#reconcile) is for.

## The store on disk

```
.context/
├── meta.json            # format version (schema and canonicalizer)
├── store.json           # this store's own identity ids
├── commits/             # append-only records — the truth
├── blobs/               # write-once source snapshots
├── derived/             # regenerable read caches (delete any time; rebuild restores)
├── proposals/<ts>/      # proposal + review artifacts per extract run
├── sessions/<sid>/      # resumable paused sessions (expire after 24h)
├── locks/               # advisory run locks (transient)
├── logs/                # per-run trace files (see "Tracing a run")
├── design/              # design rationale sidecars + technique overrides
├── reconcile/plans/     # stored reconcile plans
└── signals.ndjson       # internal review bookkeeping (appears once recorded)
```

Two rules worth repeating from the [overview](./overview.md#the-store-context): the store is **single-writer**, and it is **never merged with git**. kane-cli adds `.context/` to your `.gitignore` when it creates the store inside a git repository *(0.8.14)* — `kane-cli context ingest`, `kane-cli context clone` and `kane-cli context sync doctor --export` all do it, and say `added .context/ to .gitignore` once; when the line cannot be written the store is still created and `warning: could not add .context/ to .gitignore: <reason>` says why (then add the line yourself). Set `KANE_CONTEXT_GITIGNORE=0` to keep it out. To share the store with your team, bind it to a **location** — a GitHub repository, an S3-compatible bucket, or a folder on a shared drive — and use `kane-cli context push`, `kane-cli context pull`, `kane-cli context sync` and `kane-cli context clone` *(0.8.14)*: see [Sharing the context graph with your team](./sharing.md). A teammate who has pulled your records has the same use-cases, cited lines and review verdicts you committed; nothing needs to be re-ingested.

`.context/sync/` holds what sharing adds: the location list (no secret in it), a backup and a receipt for every rebase, and the location's on-disk state for this machine.

### Tracing a run

Every extract and design run prints a `trace: <path>` line naming its log file — the first place to look when a run surprises you.

## For agents and CI

Headless extraction (`--mode agent|ci|override`), the NDJSON event stream, exit codes, and the pause/resume contract are documented in [Automation](./automation.md). A pipeline that works on a shared store clones it once, pulls before each run and pushes after — the sync verbs speak the same stream ([the sync verbs on the stream](./automation.md#the-sync-verbs-on-the-stream)), and the CI shape is in [CI/CD recipes](../cicd.md#a-shared-context-store-in-ci).

## Next steps

- [Designing tests](./design.md) — turn a trusted use-case into ACs, scenarios, and runnable tests.
- [Maintaining the suite](./maintain.md) — what to do when a source changes.
- [Sharing the context graph with your team](./sharing.md) — one location; publishing, taking your teammates' records, cloning, and what happens when two people change the same thing.
- [Automation](./automation.md) — the headless contract.

## Sharing a context store

For location setup, sync, pull, push, clone and rebase recovery, see [Sharing the context store](./sharing.md).

## Lifecycle automation contracts

`context name`, `context retire`, and `context revert` accept `--mode agent` and emit an envelope ending in `done`. Destructive agent-mode operations require `--yes` even when stdin is a TTY. Other modes retain human output. Read commands use their documented `--json` flags; do not assume they all accept `--mode`.

`context review --mode agent` / `--json` returns review outcome rows on success rather than the conversational `done` contract. Early agent-mode errors may emit `error` plus `done`; check command-specific output and process exit.
