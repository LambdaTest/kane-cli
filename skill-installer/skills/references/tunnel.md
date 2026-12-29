<!-- Read this when the app under test is on localhost or a private network, and a cloud browser or device must reach it (an LT tunnel). Owns which tunnel each surface takes. -->

# Reaching localhost or a private app (LT tunnel)

A cloud browser or device can't reach `localhost` or a private network on its own. It goes through an **LT tunnel the person runs** on a machine that reaches the app. kane-cli never downloads, starts or stops it, and you never ask for the access key in chat: the person starts LT in their own terminal.

## Which tunnel: the matrix

**Where the session opens decides the `--env`.** From this machine: LT with **no `--env`**. On HyperExecute (`--remote`, and explorations): LT with **`--env ht-prod`** (`--env ht-stage` on stage).

| Surface | From this machine | On HyperExecute (`--remote`) |
|---|---|---|
| Real device (`--target android\|ios`) | ✅ LT, no `--env` | ✅ LT `--env ht-prod` |
| Web (desktop Chrome) | ➖ not needed: the local Chrome reaches the machine (`--tunnel` only warns) | ✅ LT `--env ht-prod` *(0.10.18+; earlier releases: no tunnel for web)* |
| Emulator / simulator | ➖ not needed: the device runs on the Mac | ❌ not supported |
| Exploration (`explore run`) | `--local-orchestration --browser remote`: ✅ LT `--env ht-prod`; with local Chrome `--tunnel` is refused | ✅ LT `--env ht-prod` |

Flags, everywhere: `--tunnel` (their one running tunnel), `--tunnel-name <name>` (implies `--tunnel`; use it whenever more than one tunnel may run), `--no-tunnel`. Saved setting (`config set-tunnel`, `set-tunnel-name`) exists for **real devices from this machine only**; `--remote` and `explore run` take the flags on every run.

## What to tell the person

1. Download LT: Apple silicon `https://downloads.lambdatest.com/tunnel/v3/mac/arm64/LT_Mac.zip` · Intel Mac `…/mac/64bit/LT_Mac.zip` · Linux `…/linux/64bit/LT_Linux.zip` · Windows `…/windows/64bit/LT_Windows.zip`.
2. Start it, as the same LambdaTest user kane-cli is signed in as, with the `--env` from the matrix, and keep it (and the machine) up until the run ends:
   ```bash
   LT --user "$LT_USERNAME" --key "$LT_ACCESS_KEY" --tunnelName dev                 # from this machine
   LT --user "$LT_USERNAME" --key "$LT_ACCESS_KEY" --env ht-prod --tunnelName dev   # --remote / exploration
   ```
   If LT exits saying its info API can't bind port 8000, add `--infoAPIPort <free port>`.
3. You run with the same name:
   ```bash
   kane-cli run "<objective>" --target android --app <app> --tunnel-name dev --agent
   kane-cli testrun run --tags smoke --remote --tunnel-name dev --override-start-url http://localhost:3000 --agent
   kane-cli explore run --project <id> --url http://localhost:3000 --tunnel-name dev --agent
   ```
   `--override-start-url` points tests written for another address at the local app without editing them (`references/testrun.md`). With a tunnel, `localhost` there is expected (no loopback warning).

## When it's refused

| Message | Means | Tell the person |
|---|---|---|
| `the mobile hub refused the tunnel …` / `the LT grid refused the tunnel …` | no running tunnel of that name, several without a name, or the wrong `--env` for where the run happens | start LT with the matrix's `--env` and the same `--tunnelName` |
| `remote_error` `tunnel_refused`: `Tunnel not running. tunnel with name: <n> not found running` | `--remote`: HyperExecute found no `ht-` tunnel of that name; nothing was dispatched | start LT with `--env ht-prod` (`ht-stage` on stage) under the same account |
| `remote browser: no running LT tunnel found …` | exploration: no `ht-` tunnel | same |
| `warning: --tunnel is ignored …` | a web run on the local Chrome | drop the flag |
| pages time out mid-run | the tunnel or its machine stopped | keep both up for the whole run |
