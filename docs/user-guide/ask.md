# kane-cli ask

`kane-cli ask` sends one message to kane-cli's conversation and prints the answer as JSON. It is the same conversation as [fullscreen](./fullscreen.md), for scripts and AI agents.

> Requires kane-cli 0.11.0 or later. Check with `kane-cli --version`.

It never starts a test or saves a change by itself. It hands you the commands, and you decide which ones to run.

## Quick start

Sign in and choose a Test Manager project once:

```bash
kane-cli login
kane-cli config project
```

Then ask. The message is one quoted argument (it isn't read from stdin):

```bash
kane-cli ask "Check that the login page on https://staging.example.com loads"
```

You get one JSON object on one line. This one is shortened and spread out to read:

```json
{
  "conversation_id": "<id>",
  "turn": 1,
  "outcome": "complete",
  "answer": "This checks that the login page loads.",
  "commands": [
    {
      "id": "1.<call>",
      "argv": ["kane-cli", "run", "--url", "https://staging.example.com", "--headless", "--agent", "…"],
      "shell": "kane-cli run …",
      "quoted_for": "posix",
      "display": "authors \"Check the login page loads\" in Chrome on this machine, headless",
      "needs": []
    }
  ],
  "questions": [],
  "tasks": []
}
```

1. **Run each command exactly as it is.** Its extra flags report the result back to the conversation. Use `shell` in bash or zsh, and `argv` in PowerShell, cmd or code.
2. **Ask again in the same conversation**, with the id you got:

```bash
kane-cli ask "Why did it fail?" --conversation <id>
```

## When it asks you something

A question comes in `questions`, sometimes with options. Answer it with another message in the same conversation:

```json
{"questions": [{"id": "q1", "text": "Which page should I test?", "options": ["Login", "Checkout"]}]}
```

```bash
kane-cli ask "Login" --conversation <id>
```

## Options

| Option | What it does |
|---|---|
| `--conversation <id>` | Continue this conversation |
| `--project <id>` | The project for a new conversation. It must be the one selected with `kane-cli config project` |
| `--timeout <seconds>` | Give up on the answer after this many seconds |
| `--profile <name>` | Use this profile (default: the active one) |
| `--username <user>`, `--access-key <key>` | Sign in with a username and access key |

## The answer

| Field | Meaning |
|---|---|
| `conversation_id`, `turn` | The conversation, and the number of this message in it. Either can be `null` when it failed |
| `outcome` | `complete`, `cancelled` or `error` |
| `answer` | The reply, as text |
| `commands` | Commands to run. `display` says in words what each one does |
| `questions` | What it needs to know: `id`, `text` and sometimes `options` |
| `tasks` | This conversation's runs |
| `changes`, `test_data_changes` | Proposed changes to settings and test data |
| `proposals` | Proposed file changes, with a diff. Nothing is written yet |
| `declines` | The commands that say no to a proposal |
| `waiting` | Paused assurance work, and the command that continues it |
| `credits` | What this message cost |
| `notes` | Advice for the agent that called |
| `error` | `code`, `message` and `retryable` |

The fields from `changes` down appear only when there is something in them.

To accept a proposed file, run the `kane-cli files apply …` command from the answer. To turn it down, run the one in `declines`.

## Exit codes

| Code | Meaning |
|---|---|
| `0` | Answered |
| `1` | The message failed |
| `2` | Sign-in, project or input problem |
| `3` | Timed out or cancelled |

| Error code | What to do |
|---|---|
| `UNAUTHORIZED` | Sign in with `kane-cli login` |
| `PROJECT_REQUIRED`, `PROJECT_MISMATCH`, `PROJECT_NOT_FOUND` | Run the `kane-cli config project` command in the message |
| `CONVERSATION_NOT_FOUND` | Check the id, or start a new conversation |
| `INVALID_INPUT` | Fix the message or the option |
| `MESSAGE_TOO_LARGE` | Keep the message under 16 KB |
| `OUT_OF_CREDITS` | Add credits. `kane-cli balance` shows what is left |
| `NETWORK_UNREACHABLE`, `NETWORK` | Check the network and try again |
| `TIMEOUT` | Try again, or give it a longer `--timeout` |
| `CONVERSATION_BUSY`, `MODEL_UNAVAILABLE`, `TURN_LOST` | Try again when `retryable` is `true` |

## Your conversations

```bash
kane-cli conversations list                         # this project's; --search <words>, --all-projects, --limit <n>
kane-cli conversations show <id>
kane-cli conversations rename <id> "Checkout tests"
kane-cli conversations delete <id>                  # asks first; --yes skips that
```

Add `--agent` for JSON lines. Deleting a conversation removes it from your list, but doesn't erase the stored data.

## Good to know

- Each message uses credits, and so do the tests you run.
- What you can ask for, which files it reads and what is sent are the same as in [fullscreen](./fullscreen.md#what-it-can-read-and-what-is-sent). Never put a password or a key in a message.
- To run a test you already know how to describe, `kane-cli run "<objective>" --agent` is more direct.

## Next steps

- [Fullscreen](./fullscreen.md): the same conversation for a person.
- [Using kane-cli from an AI coding agent](./agents.md): the skill and what happens on a first run.
- [Test data](./test-data.md): values, environments and datasets.
