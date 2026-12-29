# Fullscreen

Fullscreen is a multi-agent testing system in your terminal, and it is what `kane-cli` opens. You talk to one agent. It plans the work, hands it to browser and mobile agents that run it, and keeps talking with you while they go. Ask about your project, write tests and run them side by side, all from one view.

> Requires kane-cli 0.11.0 or later. Check with `kane-cli --version`.

The classic TUI works on one run at a time, and `kane-cli --tui` still opens it. To talk to kane-cli from a script or an agent, use [`kane-cli ask`](./ask.md).

## Open it

```bash
kane-cli
```

- The window has to be at least 50 columns by 14 rows. Working with the assurance agent needs 80 by 24.
- It needs a real terminal, and takes no run flags: ask for what you want in the conversation.
- `kane-cli --tui` opens the classic TUI, and every other command works as before.
- `KANE_CLI_UI=classic` brings back the prompt that plain `kane-cli` opened before 0.11.0. Set it in your shell profile to keep it.

The first time, you sign in, then pick a Test Manager project and folder. After that you land on a message box, with your last conversations under it.

## Your first test

Type what to test and press Enter:

```text
Check that the login page on https://staging.example.com loads and shows an email field
```

kane-cli answers and starts the run. The run gets its own row: open it to watch the steps, or keep typing to ask for something else. When a run needs an answer from you, open it, choose with ↑ and ↓, and press Enter.

Type `@` to name a saved test or another file in the folder:

```text
Run @tests/checkout_test.md and tell me why it failed last time
```

## What you can ask for

- **Tests:** write a web or mobile test, and run saved tests or whole suites, on your machine or in the cloud.
- **Where they run:** an environment, a [country or city](./remote-execution.md#running-from-another-country), or an [app already on a private device](./mobile/real-device.md#an-app-already-on-a-private-device).
- **Results:** what failed and why, earlier results, known bugs, and what your tests cover.
- **Test design:** hand a requirement to the assurance agent, which designs the tests.
- **Changes:** settings, variables, test files, policies and code export. You see each change before it is saved.

It can't start an [exploration](./exploration.md), switch projects, edit test cases in Test Manager, change a dataset, or write your app's code. Use `/project` and `/login` to switch projects or accounts.

## What runs without asking

**Auto mode is on by default.** The last row shows `⏵⏵ auto mode on`. Press Shift+Tab to turn it off or on.

| Setting in `/config` → Auto mode | On (default) | Off |
|---|---|---|
| **Run without asking** | Runs on this machine start straight away | You approve each run |
| **Approve designs** | The assurance agent approves its own designs | You approve them |

Even with auto mode on, it always asks before:

- a run in the cloud
- a change to your settings
- writing or changing a file
- deleting, syncing or exporting a saved test, or saving a policy

## Commands and keys

| Command | What it does |
|---|---|
| `/new` | Start a new conversation |
| `/resume` | Open an earlier conversation |
| `/tasks` | See this conversation's runs and assurance tasks |
| `/rename` | Name this conversation |
| `/copy` | Copy the last command or answer |
| `/project`, `/folder` | Switch project, or the folder where new tests are saved |
| `/login` | Switch account or sign in again |
| `/config` | See and change settings |
| `/help` | See the keys |
| `/quit` | Leave fullscreen |

| Key | What it does |
|---|---|
| Enter | Send |
| Shift+Enter or Ctrl+J | New line |
| `@` | Put in a saved test or a file |
| ↑ ↓ | Earlier messages. Ctrl+R searches them |
| Shift+Tab | Auto mode on or off |
| Esc | Stop the answer |
| `x` twice, on a run | Stop the run |
| `s`, on a run | Open its latest picture |
| Ctrl+O | Show or hide what kane-cli looked up |
| Ctrl+C | Clear the box. Press it twice on an empty box to quit |

The mouse works too: click a run, a choice or a link, and drag to copy text.

## How many browsers at once

Up to three Chrome windows run on your machine at the same time. To change that, use a number from 1 to 9:

```bash
kane-cli config set-max-local-browsers 5
```

With a saved Chrome profile, runs go one at a time.

## Saving tests

- A finished run is saved as a test case in the project and folder you chose.
- **Keep** on a run also saves the test file and its recording in `.testmuai/tests/` on your machine, so you can commit them. The next run of that file replays. See [How authoring, replay and heal work](./how-it-works.md).
- When kane-cli proposes a new test file, choose **Write it** or **No**.

## When you quit

If runs are going, fullscreen asks first: **Stop them and quit**, or **Stay**. Nothing keeps running after you quit. Your conversations are kept: open one again with `/resume`.

## What it can read, and what is sent

- When a request needs it, kane-cli reads text files in the folder where you opened it, and sends what it read to the TestMu AI service.
- It never reads outside that folder, and never reads `.env` files, keys and certificates, credentials files, `.npmrc`, `.git`, `node_modules` or `.context`.
- It skips everything in `.gitignore` and `.ignore`. To hide more, add a `.kaneignore` file, which has the same format and always wins.
- Values that look like secrets are hidden before they are sent. That goes by names and patterns, so it can miss one.
- **Never type a password or a key in a message.** When a run needs one, kane-cli asks for it in a form that the conversation doesn't see.
- Conversations are stored on the service, for your user. Deleting one removes it from your list, but doesn't erase the stored data.

Messages use credits, and so do the runs they start.

## Troubleshooting

| Message | What to do |
|---|---|
| `kane-cli requires an interactive terminal (TTY) when run without arguments.` | Open it in a terminal, not in a script or a pipe. In a script, use [`kane-cli ask`](./ask.md) or `kane-cli run "<objective>"` |
| `Make this window a little bigger: 50 by 14 or more.` | Enlarge the window |
| `The chat isn't available on this environment yet.` | The service has no conversations for this account's environment. Use `kane-cli --tui` or `kane-cli run` |

## Next steps

- [`kane-cli ask`](./ask.md): the same conversation from a script or an agent.
- [Running tests](./running-tests.md): objectives, the classic TUI and run flags.
- [Test data](./test-data.md): values, environments and datasets.
