<!-- Read this when the person wants to talk to Kane (fullscreen), or you want to ask Kane in plain words with `kane-cli ask`. Needs kane-cli 0.11.0 or later. -->

# `kane-cli ask` and fullscreen

**Needs kane-cli 0.11.0 or later.** On 0.10.23 and earlier neither exists: use `kane-cli run` and `kane-cli --tui`.

## When to use it

- The person wants to talk to Kane themselves → tell them to type `kane-cli` in their own terminal. It opens fullscreen (`kane-cli --tui` is the classic TUI). You can't drive it: it needs a real terminal.
- The person asks you to "ask Kane", or a question needs what Kane knows about the project (earlier results, bugs, coverage) and no single command answers it → `kane-cli ask`.
- You already know the command → run it directly. `ask` costs credits for every message.

## How to call it

```bash
kane-cli ask "<message>"                          # new conversation, in the selected project
kane-cli ask "<message>" --conversation <id>      # continue it, or answer its question
```

The message is one quoted argument; stdin isn't read. Needs a sign-in and a selected project (`kane-cli config project <id>`). `--timeout <seconds>` has no default, and an answer can take minutes.

Stdout is **one JSON object**, not NDJSON:

| Field | Use |
|---|---|
| `conversation_id` | Keep it for the next message |
| `outcome` | `complete`, `cancelled`, `error` |
| `answer` | Give it to the person in your own words |
| `commands[]` | `argv`, `shell` (posix quoting only), `display` (what it does, in words), `needs` |
| `questions[]` | `text`, `options?`. Ask the person, then send their answer with `--conversation` |
| `changes?`, `test_data_changes?`, `proposals?` | Proposed settings, test data and file changes. Nothing is saved yet |
| `declines?` | The commands that record a "no" |
| `waiting?` | Paused assurance work and the command that continues it |
| `error?` | `code`, `message`, `retryable` |

## Rules

1. `ask` never runs a test or saves a change. You run what is in `commands[]`.
2. Run each command **unchanged**, `--conversation…` flags included: they report the result back. Don't add those flags to any other command.
3. Show the person `display` and get a yes before a cloud run, a settings or file change, or a delete. When they say no, run the matching command from `declines`.
4. Never put a password, token or key in a message.
5. Don't start a second message while one is running (`CONVERSATION_BUSY`).

It can't start an exploration, switch project, sign in, change a dataset, edit Test Manager test cases or write app code.

**Exit codes:** `0` answered, `1` the message failed, `2` sign-in, project or input, `3` timeout or cancelled. `PROJECT_REQUIRED` / `PROJECT_MISMATCH`: run the command in the message. `OUT_OF_CREDITS`: tell the person. Retry only when `retryable` is `true`.

Earlier conversations: `kane-cli conversations list|show <id>|rename <id> <name>|delete <id> --agent`. Deleting removes one from the list and doesn't erase the stored data, so ask first.
