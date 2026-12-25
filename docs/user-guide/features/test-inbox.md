# Email testing with Test Inbox

> Requires kane-cli 0.10.20 or later. Check with `kane-cli --version`.

Many flows send an email: a sign-up verification code, a magic sign-in link, a password reset, an order confirmation. Test Inbox gives a run a **real email address that receives mail**, and lets the agent open the email that arrives and read a value from it, the same way it reads a value from a page.

```
Sign up at https://app.example.com/register with the email {{inbox.signup}} and password {{password}},
read the 6-digit verification code from the email sent to {{inbox.signup}} and store it as 'otp',
enter the stored otp value in the verification field and submit,
then verify the dashboard shows "Welcome"
```

## Turn it on

Test Inbox is off by default. Turn it on once per machine:

```bash
kane-cli config set-test-inbox on
```

Or open the TUI's Config screen and set **Test Inbox** to `on`; a change there applies from the next objective. `kane-cli config show` lists the setting as `test_inbox`. Turn it off with `kane-cli config set-test-inbox off`.

The setting belongs to the machine that runs kane-cli, so a CI machine needs it too. Add the command to your pipeline before the run (see [CI/CD recipes](../cicd.md)).

With Test Inbox off, a step that types `{{inbox.<name>}}` and a replayed email read both fail with:

```
Test Inbox is off; turn it on with `kane-cli config set-test-inbox on`
```

Test Inbox must also be available to your TestMu AI organization. If inbox steps fail with an access error while the setting is on, contact your TestMu AI account team.

## Give the app an address

There are two ways to get an address into a step.

### Name an inbox yourself

Write `{{inbox.<name>}}` where the address goes, and name the inbox after what it is for:

```
Sign up with the email {{inbox.signup}}
Request a password reset for {{inbox.reset}}
```

- **Every run gets its own new address** in that inbox, so two runs never see each other's emails, and a sign-up never collides with an earlier one. Replays get a new address too.
- **The saved test keeps the reference.** A `_test.md` file, the run's outputs and the test's recorded steps hold `{{inbox.signup}}`, never the address itself.
- **One name is one address per run.** A flow that needs two addresses (an invite sent from one account to another) uses two names: `{{inbox.inviter}}` and `{{inbox.invitee}}`.
- **The address works anywhere in the step**, typed into a form, in a URL, or in a check: `verify the profile page shows {{inbox.signup}}`.
- **Names** are 3 to 30 lowercase letters, digits or underscores, starting with a letter. `new` is reserved.

An inbox you name can be one your team set up in the KaneAI web app (see [Inboxes from the KaneAI web app](#inboxes-from-the-kaneai-web-app)). If no inbox of that name exists yet, the first run creates it.

### Ask for "a new email address"

You can also leave the inbox to the agent. Write the address in plain words:

```
Sign up with a new email address, then read the verification code from the email and store it as 'otp'
```

When a step asks for a new, random, unique, fake or test email address and gives none, the agent:

1. Lists the inboxes the agent made in earlier runs across your organization (the newest 20), each with a one-line description of what it is for.
2. Reuses a listed inbox whose description fits the step. Reuse is safe: the run still gets its own new address in that inbox.
3. Creates a new inbox only when none fits, with a name and a one-line description (for example, `signup`: "sign-up and verification emails"). A session creates at most 3.
4. Types `{{inbox.<name>}}` for the rest of that flow, so the saved test names the inbox it used.

The agent never picks an inbox a person on your team made. Those are used only when a step names them. While kane-cli authors a step, an `{{inbox.<name>}}` that the step did not name and the agent did not list or create fails before anything is typed, so a test never depends on someone else's inbox by accident.

> Inboxes the agent makes are shared across your organization, and so are their descriptions. Keep values and secrets out of a step's wording about the email, since the agent writes the description from it.

## Read a value from the email

Ask for the value the way you would ask for one on a page, and store it with "store it as":

```
Read the verification code from the email sent to {{inbox.signup}} and store it as 'otp'
Open the sign-in link from the latest email to {{inbox.login}}
Verify the order confirmation email sent to {{inbox.orders}} shows the order total "$42.00"
```

Then use the stored value in plain English in a later step: `enter the stored otp value in the code field`.

How a read works:

- The agent waits for the email, picks the one that matches the request (by sender, subject and preview), opens it, and reads the value. If the first email is the wrong one, it turns that one down and opens another.
- A read waits at most **60 seconds** for a matching email.
- The email opens in its own headless Chrome page, separate from your app. When the read ends, the run returns to your app's page.
- An email a value came from is claimed for the run, so a later read in the same run does not pick it again.
- Each email read is also recorded as a rule (which inbox, which email, how long to wait), so the step can replay without the agent.

## Saved tests and replay

Email steps save and replay like any other step in a [`_test.md` file](../testmd/overview.md):

- **Replay types a new address** for each `{{inbox.<name>}}`, then opens the new email by the recorded rule and reads the value from it with no model calls.
- **Replay only counts an email read as passed once the read succeeds.** If the recorded read misses, the step fails with the inbox, the rule and the wait in the message. With adaptive healing on, kane-cli re-authors from that step, as it does for any replay miss.
- `{{inbox.<name>}}` never raises an unresolved-variable warning. kane-cli resolves it at run time, like `{{smart.*}}`.

```markdown
---
url: https://app.example.com/register
---

## Sign up and verify the email

Sign up with the email {{inbox.signup}} and password {{password}},
read the 6-digit code from the email sent to {{inbox.signup}} and store it as 'otp',
enter the stored otp value and submit,
then verify the dashboard shows "Welcome"
```

## Inboxes from the KaneAI web app

Your team can create inboxes on the **Test Inboxes** page of the KaneAI web app and set up what each one reads:

- **Click it**: send a sample email to the inbox and click the values that matter.
- **Describe it**: write one prompt that says what to read.

When a kane-cli step names one of these inboxes (`{{inbox.orders}}`) and the agent reads an email from it, the inbox's setup is given to the agent as a **hint**: which fields matter, what kind of value each is, and the words it sits after. The agent still reads the email itself, and where the email and the hint differ, the email wins. A replay that has to heal an email read gets the same hint.

Inboxes the agent makes give no hint, since unrelated tests share them.

A **fixed** inbox (one permanent address) is not used while kane-cli authors a step. A test that names a fixed inbox replays fine, and on replay every email in the inbox is offered, older ones included.

## Phones

Android and iOS runs use Test Inbox the same way: a phone step can type `{{inbox.<name>}}`, the agent can list and create inboxes, and an email read opens the email in Chrome on the machine that runs kane-cli. A retried phone step types its own new address, not the failed attempt's.

## When addresses go away

kane-cli releases a session's addresses when the session ends, and their emails with them. An address left behind by a crashed session is removed within 24 hours. The inboxes themselves stay, so later runs can reuse them.

## Limits

- Test Inbox is not used by [`kane-cli explore`](../exploration.md).
- Inline images in an email (`cid:` images) show as broken on the email page. Text, links and hosted images read normally.
- A read looks at the newest 10 emails sent to the run's address. A flow that sends more than that before the read may hide an older one.

## Test Inbox or a smart variable?

| You need | Use |
|---|---|
| A unique address the app accepts, and no email is ever read | `{{smart.random_email}}` (see [Smart variables](../variables-and-context.md#smart-variables)) |
| An address that receives mail you read in the test | `{{inbox.<name>}}`, or "a new email address" and let the agent pick an inbox |

## Troubleshooting

| Message or symptom | What it means | Fix |
|---|---|---|
| `Test Inbox is off; turn it on with ...` | The setting is off on this machine. | `kane-cli config set-test-inbox on`, then run again. |
| `inbox <name> was not listed or created in this session ...` | While authoring, the agent typed an inbox name the step did not name and it did not list or create. | Name the inbox in the step (`{{inbox.<name>}}`), or write "a new email address" and let the agent pick. |
| A read waits, then fails with no email | Nothing matching arrived within 60 seconds. | Check the app sent the email to the address the run typed, and that the step's description of the email (sender, subject) matches what the app sends. |
| `no address for inbox <name> in this run ...` on replay | The read ran before any step typed that inbox's address. | Make sure the step that types `{{inbox.<name>}}` comes before the read. |
