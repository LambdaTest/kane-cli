# Reaching localhost or a private app (LT tunnel)

<!-- release: needs remote web tunnel -->

A browser or device in the LambdaTest cloud can't reach `localhost` or an app on your private network by itself. kane-cli
sends its traffic through a **LambdaTest tunnel (LT)** that you run on a machine that can reach the app:

```
cloud browser or device ── LT tunnel ── your machine ── your app
```

kane-cli never downloads, starts or stops the tunnel. You run it in your own terminal, so your access key stays with
you. This page says which tunnel each kind of run needs; the pages for each surface link here.

## Which tunnel each run needs

**Where the run happens decides how you start LT.** A run from your machine needs LT started with **no `--env`**. A
run on HyperExecute (`testrun run --remote`, and explorations) needs LT on HyperExecute's tunnel servers:
**`--env ht-prod`**.

| What you run | From your machine | On HyperExecute (`--remote`) |
|---|---|---|
| **Real device** (`--target android\|ios`) | ✅ LT with no `--env` | ✅ LT with `--env ht-prod` |
| **Web** (Chrome) | Not needed: your Chrome already reaches your machine (a tunnel flag is ignored, with a warning) | ✅ LT with `--env ht-prod` |
| **Emulator / simulator** | Not needed: the device runs on your Mac | ❌ Not supported |
| **Exploration** (`explore run`) | With `--local-orchestration --browser remote`: ✅ LT with `--env ht-prod`. With your own Chrome, `--tunnel` is refused | ✅ LT with `--env ht-prod` |

The same flags work everywhere:

| Flag | What it does |
|---|---|
| `--tunnel` | Use your one running tunnel. |
| `--tunnel-name <name>` | Use the tunnel started with `--tunnelName <name>`. Turns `--tunnel` on. Name it whenever more than one tunnel may be running. |
| `--no-tunnel` | No tunnel for this run, even when one is saved. |

A tunnel can be saved only for real devices run from your machine (`kane-cli config set-tunnel on`,
`kane-cli config set-tunnel-name <name>`, or Config → Tunnel in the TUI). `testrun run --remote` and `explore run`
take the flags on every run.

## Start the tunnel

1. Download LT for your machine and unzip it:

   | OS | Download |
   |---|---|
   | Apple silicon Mac | https://downloads.lambdatest.com/tunnel/v3/mac/arm64/LT_Mac.zip |
   | Intel Mac | https://downloads.lambdatest.com/tunnel/v3/mac/64bit/LT_Mac.zip |
   | Linux | https://downloads.lambdatest.com/tunnel/v3/linux/64bit/LT_Linux.zip (`linux/arm64/LT_Linux.zip` on ARM) |
   | Windows | https://downloads.lambdatest.com/tunnel/v3/windows/64bit/LT_Windows.zip, then run `LT.exe` |

2. Start it as the same LambdaTest user kane-cli is signed in as, with the `--env` from the table above, and leave it
   running:

   ```bash
   # a run from your machine (a real device)
   LT --user "$LT_USERNAME" --key "$LT_ACCESS_KEY" --tunnelName dev

   # testrun run --remote, or an exploration
   LT --user "$LT_USERNAME" --key "$LT_ACCESS_KEY" --env ht-prod --tunnelName dev
   ```

   ([Where to find your access key](./authentication.md#where-to-find-your-access-key).) Wait until LT says the tunnel
   is connected. If LT exits because its info port is in use, add `--infoAPIPort <a free port>`.

3. In another terminal, run with the same name:

   ```bash
   kane-cli run "Sign in and open the orders tab" --target android --app ./builds/app-debug.apk --tunnel-name dev
   kane-cli testrun run --tags smoke --remote --tunnel-name dev --override-start-url http://localhost:3000
   kane-cli explore run --url http://localhost:3000 --tunnel-name dev
   ```

- **Keep the tunnel and your machine up** until the run ends. If the tunnel drops, pages and API calls fail; they
  never fall back to the open internet.
- **On `--remote`, name it.** With `--tunnel-name`, HyperExecute checks that the tunnel is up before the job starts,
  so a missing tunnel fails at once instead of mid-run.
- **`localhost` means your machine**, the one running LT, not the cloud machine. With a tunnel,
  `--override-start-url http://localhost:…` on `--remote` is expected.

## Troubleshooting

| What you see | Why | Fix |
|---|---|---|
| `failed to start: the mobile hub refused the tunnel (hub: either tunnel is not running or disconnected)` | No tunnel with that name is running, several are running and none was named, or LT was started with the wrong `--env` for where the run happens | Start LT with the `--env` from the table and pass the same `--tunnel-name` |
| `failed to start: the LT grid refused the tunnel (grid: …)` | The same causes, for a web test on `--remote` | The same fix |
| `Tunnel not running. tunnel with name: <name> not found running`, then `next: start LT with --env ht-prod …` | `--remote` with `--tunnel-name`: HyperExecute found no tunnel of that name on its servers; nothing ran | Start LT with `--env ht-prod`, under the same account, with that `--tunnelName` |
| `remote browser: no running LT tunnel found for this run …` | An exploration found no tunnel started with `--env ht-prod` | Start LT with `--env ht-prod` and pass the same `--tunnel-name` |
| `warning: --tunnel is ignored: this run's Chrome is not an LT grid browser …` | A web run on your own Chrome | Drop the flag: your Chrome already reaches your machine |
| `--tunnel needs remote browsers` | An exploration with your own Chrome | Drop `--tunnel`, or use `--browser remote` |
| `error: --tunnel-name: the name the LT tunnel was started with (--tunnelName)` | The name was blank | Pass the name from LT's `--tunnelName` |
| Pages time out partway through a run | The tunnel or the machine running it stopped | Keep both up for the whole run |

## Next steps

- [Real devices](./mobile/real-device.md#a-private-or-local-backend-lt-tunnel): a device's app reaching a private backend.
- [Remote runs (`--remote`)](./remote-execution.md#web-tests-through-a-tunnel): web suites through a tunnel.
- [Exploration](./exploration.md#an-app-on-localhost-or-a-private-network): exploring an app on `localhost`.
