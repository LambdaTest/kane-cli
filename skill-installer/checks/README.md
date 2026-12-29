# Does an agent still do the right thing with the skill?

Sixteen everyday requests, each given to an agent that has the skill, then scored. Run them before and after you change `SKILL.md` or a reference page.

**No Kane credits, no browser, no account.** A stand-in `kane-cli` records what the agent ran and answers with streams shaped like the captures in `../test/fixtures`. The only cost is the agent's own model use: about 16 short sessions.

```bash
node run.mjs                                   # all requests with Claude Code, on this folder's skill
node run.mjs q04 q08                           # only these two
node run.mjs --skill /path/to/another/skills   # another version of the skill, to compare
node run.mjs --agent "<your agent's command>"  # any agent that takes a prompt on stdin
```

It prints one row per request, and saves `scores.json` in the work folder it names:

- **Points:** what a good answer does, from `requests.mjs`. Did it run the ready check, pick the right command, end in a check, keep secrets out of chat, show the right card, and leave alone what it wasn't asked to touch?
- **Skill words read:** the size of every skill page the agent opened, `SKILL.md` included. Fewer is better at the same points. It comes from file access times, so it needs a disk that records them.

What the agent told the person is in each request's `said.md`. Read a few: points catch a wrong command, not a clumsy sentence. One run per request is a quick look, not a statistic, so repeat a request that lost a point before you act on it.

| File | What it is |
|---|---|
| `requests.mjs` | The requests, the files each project starts with, and the checks |
| `kane-cli-stand-in.mjs` | The stand-in |
| `prepare.mjs` | Lays out one folder per request |
| `run.mjs` | Runs an agent on each, then scores |
| `score.mjs` | Scores a work folder again |

macOS and Linux only. Adding a request: give it an `ask` in a person's words, the smallest project that makes sense of it, and checks that a different but good answer would also pass.
