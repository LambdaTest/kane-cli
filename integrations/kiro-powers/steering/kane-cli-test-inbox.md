# Kane CLI: Test Inbox steering (email in a test)

Load this file when a flow sends an email the test has to read (a sign-up verification code, a magic sign-in link, a password reset, an invite, an order confirmation), or when a step uses `{{inbox.<name>}}`.

**Version.** Needs Kane CLI 0.10.20 or later. If `kane-cli config set-test-inbox` is an unknown action, the installed build predates it: say so and go on without email reads.


# 1. Is it on?

Test Inbox is **off by default**, per machine. Check `kane-cli config show --agent` for `test_inbox`. To turn it on:

```bash
kane-cli config set-test-inbox on
```

Ask before changing it: it is a saved setting, like the other `config set-*` commands. A CI machine needs the same command before its run. With it off, a step that types `{{inbox.<name>}}` and a replayed email read both fail with `Test Inbox is off; turn it on with \`kane-cli config set-test-inbox on\``: that is a setup problem, not a product bug, so offer the command instead of retrying.

The organization must also have Test Inbox available. An access error on an inbox call with the setting on is for the person's TestMu AI account team, not something to work around.

`kane-cli explore` never uses Test Inbox.

# 2. Getting an address into a step

Two ways. Both give **every run a new address**, so runs never share emails and a second sign-up never collides with the first.

**Name the inbox** with `{{inbox.<name>}}`, named after its purpose:

```text
Sign up with the email {{inbox.signup}} and password {{password}}
```

- The saved `_test.md`, the tape and the run's outputs keep `{{inbox.signup}}`, never the address.
- One name is one address per run. Two addresses in one flow (inviter and invitee) need two names.
- The reference works in typed text, a URL, or a check (`verify the profile shows {{inbox.signup}}`).
- Name rule: 3 to 30 lowercase letters, digits or underscores, starting with a letter; `new` is reserved.
- A name the person's team made in the KaneAI web app (Test Inboxes page) is used as is. An unknown name is created on first use.

**Or say "a new email address"** in plain words and let the agent choose:

```text
Sign up with a new email address, then read the verification code from the email and store it as 'otp'
```

When a step asks for a new, random, unique, fake or test email and gives none, the agent lists the inboxes agents made earlier in the organization (newest 20, each with a one-line description), reuses one that fits, or creates one (at most 3 per session), then types `{{inbox.<name>}}`. The agent never picks a team member's inbox on its own.

While kane-cli authors, a `{{inbox.<name>}}` the step did not name and the agent did not list or create fails before anything is typed: `inbox <name> was not listed or created in this session ...`. The fix is to name the inbox in the step, or to write "a new email address". **Never invent an inbox name in an objective you write for the person** unless it is the inbox they asked for: either use a clear purpose name they agree to (`{{inbox.signup}}`) or the plain-words form.

Agent-made inboxes and their descriptions are visible across the organization. Keep values and secrets out of a step's wording about the email.

# 3. Reading the email

Same grammar as reading a page value, with "store it as" (the "store as" rule in the `kane-cli-run` steering file):

```text
Read the 6-digit verification code from the email sent to {{inbox.signup}} and store it as 'otp'
Open the sign-in link from the latest email to {{inbox.login}}
Verify the order confirmation email sent to {{inbox.orders}} shows the order total "$42.00"
```

Use the stored value later in plain English (`enter the stored otp value`), never as `{{otp}}`.

- The agent waits up to **60 seconds**, picks the matching email by sender, subject and preview, opens it on its own headless Chrome page, reads the value, and returns to the app. A wrong first pick is turned down and another is opened.
- An email a value came from is claimed for the run.
- A read sees the newest 10 emails to the run's address.
- Naming the sender or subject in the step helps the pick: `read the code from the "Verify your email" message sent to {{inbox.signup}}`.

Full example, ending in a terminal assertion (see Writing objectives in the `kane-cli-run` steering file):

```text
Sign up at https://app.example.com/register with the email {{inbox.signup}} and password {{password}},
read the 6-digit verification code from the email sent to {{inbox.signup}} and store it as 'otp',
enter the stored otp value in the verification field and submit,
then verify the dashboard shows "Welcome"
```

# 4. Saved tests and replay

- Replay types a new address for each `{{inbox.<name>}}`, then opens the new email by the recorded rule and reads the value with no model calls.
- A replayed read counts as passed only once the read succeeds. A miss fails the step with the inbox, the rule and the wait; with adaptive healing on, kane-cli re-authors from there like any replay miss.
- `no address for inbox <name> in this run ...` on replay means the read ran before the step that types that inbox. Order the steps so the address is typed first.
- `{{inbox.*}}` never appears in an unresolved-variables warning, so there is nothing to fill before a run.

# 5. Inboxes from the KaneAI web app

A team member can set up an inbox on the KaneAI Test Inboxes page with **Click it** (click values in a sample email) or **Describe it** (one prompt). When a step names that inbox and the agent reads from it, the setup is a **hint** to the agent (field names, kinds, the words a value sits after); the email wins where they differ. A replay that heals an email read gets the same hint. Agent-made inboxes give no hint.

A **fixed** inbox (one permanent address) is refused while kane-cli authors, and works on replay, where every email in it is offered, older ones included.

# 6. Phones

Android and iOS runs work the same: type `{{inbox.<name>}}`, list and create inboxes, read emails. The email opens in Chrome on the machine running kane-cli. A retried phone step types its own new address.

# 7. Test Inbox or `{{smart.random_email}}`?

| Need | Use |
|---|---|
| A unique address the app accepts; no email is read | `{{smart.random_email}}` (Smart variables in the `kane-cli-run` steering file) |
| An address whose email the test reads | `{{inbox.<name>}}` or "a new email address" |

`{{smart.random_email}}` is an `@example.com` address: it receives nothing. If the person's flow needs the email (verify, OTP, reset link), suggest Test Inbox in one line and check the setting (Is it on? above).

# 8. Limits

- Inline `cid:` images in an email render broken on the email page; text, links and hosted images are fine.
- An address left behind by a crashed session is removed within 24 hours. Session addresses are otherwise released when the session ends; the inboxes stay for reuse.
