<!-- Read this when an assurance command (context, design, cover, maintain, gap) refuses, fails or ends oddly in a folder with its own store. Linked folders: agent-contract.md §6. -->

# When an assurance command fails


| Signal | Meaning | Do |
|---|---|---|
| `context`/`design`/`cover` is an *unknown command* (exit 2) | the CLI is older than this skill supports | `kane-cli --version` to confirm; have the user update; stop |
| an assurance flag from this reference is *unknown* (exit 2) | the installed CLI predates the version that flag is marked with here, or the flag is misspelled or on the wrong command | check the full command, then `kane-cli --version` against the feature's stated minimum; have the user update; stop |
| `error` code `NO_STORE` | no `.context/` here | `context ingest` the sources first (confirm the cwd is the project root) |
| `SOURCE_MISSING` / `BLOB_MISSING` | store references a missing source | re-ingest the source file |
| `STALE_BASIS` | the graph moved under the session | re-run the extract — it re-grounds |
| `HIGH_RISK_CI` | a `--mode ci` run hit a judgement call | re-run with `--mode agent` and handle the pause |
| `EXTRACT_LOCKED` (exit 2) | another extraction is live on this store | wait for it; never break locks |
| `TRUST_USAGE` / `TRUST_UNDER_CI` | `--trust` used where it can't apply (interactive hold / any ci) | drop the flag, or run headless `agent` mode |
| `HOLD_MULTI_SOURCE` (exit 2) | a `--resume --with-source` landing was refused — the resume carries `--trust hold`, or the session already holds items for review | finish the held review first; run hold one source at a time |
| `UC_UNREVIEWED` (exit 2) | design target is unreviewed | run the review command from `next`; `--allow-unreviewed` only on explicit user instruction |
| `UNKNOWN_PHASE` / `PHASE_ORDER` (exit 2) | bad `--phase` entry | run the predecessor commands named in `next` |
| `CITE_UNVERIFIED` | a citation failed verification even after repair | report it; the item did not commit with bad provenance |
| `INGEST_UNAUTHORIZED_REF` | a source ref not provided by the user tried to land | only user-provided paths/URLs can land — ask the user for the source |
| `WRONG_VERB` (exit 2) | resuming a session with the wrong command family | use the resume command from `sessions --json` verbatim |
| `STRUCTURED_FLAGS_USAGE` / `STRUCTURED_TARGET_UNKNOWN` (exit 2) | a misused `--answer`/structured verdict, or an unknown question/item id | fix the `<id>=<value>` form, or use an id from the refusal's list (it names the addressable ids) |
| `PAIR_MISMATCH` / `BINDING_MISMATCH` (exit 2) | the installed release pair is broken, or the session belongs to another release | reinstall/upgrade kane-cli; a session from before an upgrade either resumes under its original release or restarts fresh (committed work is kept) |
| message ends `[SOURCE_HELD]` (exit 2) | a reconcile head-move refused — a live session holds review items pinned to that source | finish that review first (the refusal names the session: `context extract --resume <sid>`), then re-run |
| message ends `[SESSIONS_UNREADABLE]` (exit 2) | a session file can't be read, so the hold check fails **closed** | `context sessions --json` to list, `context sessions clean <sid>` for the broken one, then re-run |
| message ends `[HELD_REVIEW]` (exit 2) | a headless `--apply` met a live held review that needs a human | have the user run `kane-cli maintain reconcile --apply` in a terminal — it resumes the cards agent-free |
| "this version of kane-cli is no longer supported" (runtime failure, exit 1) | the service requires a newer CLI | have the user upgrade, then retry |
| media refusals (`PDF_*`, `DOCX_*`, `ENCODING_UNSUPPORTED`, `UNSUPPORTED_MEDIA`, `FILE_TOO_LARGE`) | the source file can't be ingested as-is | relay the message — each names its remedy (save-as, split, re-encode) |
| a remote URL refuses because its id is backed by a different kind of source | cross-provider id collision — remote ids share one space | retire the existing source, or adopt the new one with `--as`; never retry blindly |
| lock held | another assurance run is live | wait for it; never break locks |
| `sync_error` code `SYNC_REBASE_PENDING` (exit 2) | a sync rebase is open on this store — the fence refuses every other write | the user finishes it (`kane-cli context sync`, answering decisions) or closes it (`kane-cli context sync doctor --abort`); never delete files — `references/context-sync.md` §7 |
| `sync_error` code `SYNC_BEHIND` / `SYNC_DIVERGED` (exit 3) | the location has records this store has not pulled / both sides added work — a pull or a rebase is needed, not a failure | relay the `remedy` verbatim (`kane-cli context pull <name>`, or `--rebase` on the user's go-ahead) — `references/context-sync.md` §6 |
| `sync_behind` event on an extract/design/reconcile stream | advisory: the location has moved past this store | one line ("origin has records you have not pulled"); the run continues |
| `sync_error` code `SYNC_STORE_BUSY` (exit 2) | a sync verb met a live session or lock on this store | wait; `kane-cli context sync doctor` when it names an interrupted rebase |
| `error` code `NO_PROPOSAL` | the agent stopped before proposing use-cases for that source | re-run `kane-cli context extract --mode agent` once; it reads that source again and costs credits again. If it happens twice, stop, and give the person the command and the message |
| a shared-project code (`PROJECT_NO_ACCESS`, `FOLDER_CHOSEN`, `PROJECT_BUSY`, `REMOTE_UNSUPPORTED`, `CONFIRM_REQUIRED`, `PROJECT_MISMATCH`, `TEST_CASE_MISSING` …) | a linked folder's refusal | `agent-contract.md`: each code with the command that recovers it |
| `error` + `done` with exit `1` | runtime failure (incl. a sweep where some sources failed) | report the message; **do not blindly re-run a paid command** |
| auth/credit failure mid-run | token or balance problem | keep the `sid`, have the user fix auth/balance (`kane-cli whoami`, `kane-cli balance`), then resume |
| stream ends with no `done` event | the process crashed — outcome unknown (the one designed exception: `kane-cli context review --mode agent` keeps its `--json` shape and ends its listings without `done`; read its exit code) | check `context sessions --json` and `context list` before any retry, to avoid duplicate paid work |
| exit `130` | force-interrupted | extract/design: resumable only if a `session_paused` event was actually received. Sync verbs: the rebase state is on disk — `kane-cli context sync doctor`, then `kane-cli context sync` resumes it |
