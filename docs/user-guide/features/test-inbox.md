# Test Inbox

Test Inbox gives a run its own real email address, and lets the agent read the email that arrives there. Use it for sign-ups, verification codes, password resets and magic links.

> Requires kane-cli 0.10.23 or later. Check with `kane-cli --version`.

## Turn it on

Test Inbox is off by default.

```bash
kane-cli config set-test-inbox on
```

In the TUI, use **Config → Test Inbox**. While it is off, a step that types `{{inbox.<name>}}` fails with ``Test Inbox is off; turn it on with `kane-cli config set-test-inbox on` ``.

## Use an address in a step

Write `{{inbox.<name>}}` wherever the test needs an email address. Then say what to read from the email:

```bash
kane-cli run "Go to https://app.example.com/signup and sign up with {{inbox.signup}}.
Read the verification email sent to {{inbox.signup}} and store the 6-digit code as 'code'.
Enter the stored code and verify the dashboard loads"
```

The same name is the same address for the whole run. You don't declare it in a variables file, and it never raises the [unresolved variables](../variables-and-context.md#before-a-run-unresolved-variables) warning.

## Names

A name is 3–30 lowercase letters, digits or underscores and starts with a letter. `new` is taken.

A name that breaks the rule is refused before a browser opens, with a suggested fix and exit code `2`:

```text
error: {{inbox.Sign-Up}}: inbox names use 3–30 lowercase letters, digits or underscores, starting with a letter, and 'new' is taken. Try {{inbox.sign_up}}.
```

`kane-cli testmd run` checks the steps it is about to author and names the step and the file. To type the braces as plain text, escape them: `\{{inbox.signup}}`.

## Replay

A saved test that reads an email replays without the model:

- Each replay types a **new** address, so a sign-up never collides with an earlier run.
- It waits for the email that matches the one recorded while authoring, then reads the value from it.
- If no matching email arrives in time, the step fails and names the inbox, what it looked for and how long it waited.

A `Read email {{inbox.<name>}}` step in a `_test.md` file replays the same way.

## Mobile

Test Inbox works on emulators, simulators and real devices. The app gets the address, and the email opens in a headless Chrome **on your machine**. Without Chrome installed, a mobile run can type the address but can't read the email.

## Limits

- [`kane-cli explore`](../exploration.md) never uses Test Inbox, even with the setting on.
- The addresses end when the session does. Don't use one for an account you want to keep.
