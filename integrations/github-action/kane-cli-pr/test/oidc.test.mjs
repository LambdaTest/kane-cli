import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { exchangeTokens, withTokens, projectOf, writeTokenProfile, makeRefresher, expiryOf, signInProblem, ExchangeError, OIDC_AUDIENCE, REFRESH_MARGIN_MS, RETRY_MS } from "../src/oidc.mjs";
import { makePipeline } from "../src/pipeline.mjs";

const ENV = {
  KANE_EXCHANGE_URL: "https://kane.test/exchange",
  ACTIONS_ID_TOKEN_REQUEST_URL: "https://pipelines.test/idtoken?api-version=2.0",
  ACTIONS_ID_TOKEN_REQUEST_TOKEN: "runner-request-token",
};

/** A fetch that answers GitHub's OIDC endpoint and the exchange, and records both calls. */
function fakeFetch({ exchangeStatus = 200, exchangeBody = { github_token: "ghs_app", lt_token: "lt_tok", lt_token_expires_in: 3600, bot_login: "lambdatest-ai-cloud[bot]" }, idStatus = 200 } = {}) {
  const calls = [];
  const impl = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url).startsWith("https://pipelines.test/")) {
      return { ok: idStatus === 200, status: idStatus, json: async () => ({ value: "gh-oidc-jwt" }) };
    }
    return { ok: exchangeStatus === 200, status: exchangeStatus, json: async () => exchangeBody };
  };
  return { impl, calls };
}

test("exchange: asks GitHub for a kane-cli token, sends it as Bearer, masks all three tokens", async () => {
  const { impl, calls } = fakeFetch();
  const masked = [];
  const t = await exchangeTokens(ENV, { fetchImpl: impl, mask: (v) => masked.push(v) });
  assert.deepEqual(t, { githubToken: "ghs_app", ltToken: "lt_tok", ltExpiresIn: 3600, githubExpiresAt: null, botLogin: "lambdatest-ai-cloud[bot]", project: null });
  const id = new URL(calls[0].url);
  assert.equal(id.searchParams.get("audience"), OIDC_AUDIENCE);
  assert.equal(id.searchParams.get("api-version"), "2.0", "keeps GitHub's own query");
  assert.equal(calls[0].init.headers.Authorization, "bearer runner-request-token");
  assert.equal(calls[1].url, ENV.KANE_EXCHANGE_URL);
  assert.equal(calls[1].init.method, "POST");
  assert.equal(calls[1].init.headers.Authorization, "Bearer gh-oidc-jwt");
  assert.deepEqual(masked, ["gh-oidc-jwt", "ghs_app", "lt_tok"]);
});

test("exchange: refusals and missing setup fail with a message that names the fix", async (t) => {
  const cases = [
    { name: "no exchange URL", env: { ...ENV, KANE_EXCHANGE_URL: "" }, want: /exchange-url input is empty/ },
    { name: "no id-token permission", env: { ...ENV, ACTIONS_ID_TOKEN_REQUEST_TOKEN: "" }, want: /id-token: write/ },
    { name: "GitHub refuses the OIDC request", env: ENV, fetch: { idStatus: 403 }, want: /GitHub refused the OIDC token request \(403\)/ },
    { name: "the exchange refuses", env: ENV, fetch: { exchangeStatus: 403, exchangeBody: { error: "kane.yml differs from the default branch" } }, want: /refused this run \(403: kane.yml differs from the default branch\)/ },
    { name: "the exchange answers without tokens", env: ENV, fetch: { exchangeBody: { github_token: "ghs_app" } }, want: /without the tokens/ },
  ];
  for (const c of cases) {
    await t.test(c.name, async () => {
      const { impl } = fakeFetch(c.fetch);
      await assert.rejects(exchangeTokens(c.env, { fetchImpl: impl, mask: () => {} }), c.want);
    });
  }
});

const EXCHANGED = { github_token: "ghs_app", lt_token: "lt_tok", lt_token_expires_in: 3600 };

/** A fetch whose exchange answers come from `answers` in order: {status, body?, retryAfter?} or "network". Each OIDC token is new. */
function scriptedFetch(answers) {
  const calls = [];
  let ids = 0;
  const impl = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url).startsWith("https://pipelines.test/")) return { ok: true, status: 200, json: async () => ({ value: `oidc-${++ids}` }) };
    const a = answers.shift();
    if (a === "network") throw new TypeError("fetch failed", { cause: { code: "ECONNRESET" } });
    const headers = new Map(a.retryAfter != null ? [["retry-after", String(a.retryAfter)]] : []);
    return { ok: a.status === 200, status: a.status, headers, json: async () => a.body ?? (a.status === 200 ? EXCHANGED : {}) };
  };
  const exchanges = () => calls.filter((c) => c.url === ENV.KANE_EXCHANGE_URL);
  return { impl, exchanges };
}

test("exchange retry: a 503, 429 or network error is retried once with a fresh OIDC token", async (t) => {
  const cases = [
    { name: "503, no Retry-After", first: { status: 503 }, wait: 2000 },
    { name: "429 with Retry-After: 3", first: { status: 429, retryAfter: 3 }, wait: 3000 },
    { name: "502 with a long Retry-After is capped", first: { status: 502, retryAfter: 60 }, wait: 10_000 },
    { name: "network error", first: "network", wait: 2000 },
  ];
  for (const c of cases) {
    await t.test(c.name, async () => {
      const { impl, exchanges } = scriptedFetch([c.first, { status: 200 }]);
      const waits = [];
      const tok = await exchangeTokens(ENV, { fetchImpl: impl, mask: () => {}, sleep: async (ms) => waits.push(ms) });
      assert.equal(tok.githubToken, "ghs_app");
      assert.deepEqual(waits, [c.wait]);
      assert.deepEqual(exchanges().map((x) => x.init.headers.Authorization), ["Bearer oidc-1", "Bearer oidc-2"], "the retry sends a new OIDC token");
    });
  }
});

test("exchange retry: a 403 (or other 4xx) is not retried", async (t) => {
  for (const status of [400, 401, 403, 404]) {
    await t.test(String(status), async () => {
      const { impl, exchanges } = scriptedFetch([{ status, body: { message: "no" } }, { status: 200 }]);
      const waits = [];
      await assert.rejects(exchangeTokens(ENV, { fetchImpl: impl, mask: () => {}, sleep: async (ms) => waits.push(ms) }), (e) => e instanceof ExchangeError && e.status === status);
      assert.equal(exchanges().length, 1);
      assert.deepEqual(waits, []);
    });
  }
});

test("exchange retry: at most one retry; the second failure is the error", async (t) => {
  for (const [name, answers, status] of [["503 twice", [{ status: 503 }, { status: 503 }, { status: 200 }], 503], ["network then 500", ["network", { status: 500 }, { status: 200 }], 500], ["network twice", ["network", "network", { status: 200 }], null]]) {
    await t.test(name, async () => {
      const { impl, exchanges } = scriptedFetch(answers);
      const waits = [];
      await assert.rejects(exchangeTokens(ENV, { fetchImpl: impl, mask: () => {}, sleep: async (ms) => waits.push(ms) }), (e) => e instanceof ExchangeError && e.status === status);
      assert.equal(exchanges().length, 2);
      assert.equal(waits.length, 1);
    });
  }
});

test("signInProblem: plain words per status, the exchange's message for refusals, never a token", () => {
  const ex = (status, reason = null) => new ExchangeError("x", { status, reason });
  assert.equal(signInProblem(ex(403, "TestMu AI Cloud isn't connected to a TestMu AI account for this repository.")), "TestMu AI Cloud isn't connected to a TestMu AI account for this repository (403).");
  assert.equal(signInProblem(ex(401)), "the Kane exchange refused this run (401).");
  assert.equal(signInProblem(ex(429)), "the Kane exchange is rate limiting sign-ins right now (429). Ask again in a few minutes.");
  assert.equal(signInProblem(ex(503, "upstream down")), "the Kane exchange is unavailable right now (503). Ask again in a few minutes.");
  assert.equal(signInProblem(ex(null)), "the Kane exchange couldn't be reached. Ask again in a few minutes.");
  const leaky = signInProblem(ex(403, "bad token eyJhbGciOi.eyJzdWIiOi.c2ln for\nghs_secret123"));
  assert.equal(leaky, "bad token [redacted] for [redacted] (403).");
  assert.match(signInProblem(new Error("auth is oidc but the job can't request an OIDC token: add `id-token: write`")), /id-token: write/);
});

test("withTokens: the App token replaces GITHUB_TOKEN; the App's login replaces the default bot-login", () => {
  const t = { githubToken: "ghs_app", ltToken: "lt_tok", ltExpiresIn: 1800, botLogin: "lambdatest-ai-cloud[bot]" };
  const env = withTokens({ GITHUB_TOKEN: "workflow-token" }, t);
  assert.equal(env.GITHUB_TOKEN, "ghs_app");
  assert.equal(env.KANE_LT_TOKEN, "lt_tok");
  assert.equal(env.KANE_LT_EXPIRES_IN, "1800");
  assert.equal(env.KANE_BOT_LOGIN, "lambdatest-ai-cloud[bot]");
  // the input defaults to github-actions[bot]; with the App token kane's own replies come from the App
  assert.equal(withTokens({ KANE_BOT_LOGIN: "github-actions[bot]" }, t).KANE_BOT_LOGIN, "lambdatest-ai-cloud[bot]");
  assert.equal(withTokens({ KANE_BOT_LOGIN: "github-actions[bot]" }, { ...t, botLogin: null }).KANE_BOT_LOGIN, "github-actions[bot]");
});

test("writeTokenProfile: kane-cli's profile files, owner-only, expiry from now", () => {
  const home = mkdtempSync(join(tmpdir(), "kane-home-"));
  writeTokenProfile(home, { token: "lt_tok", expiresIn: 3600, env: "stage", now: () => 1_000_000 });
  const dir = join(home, ".testmuai", "kaneai");
  assert.deepEqual(JSON.parse(readFileSync(join(dir, "config.json"), "utf8")), { active_profile: "kane-app", default_env: "stage" });
  const file = join(dir, "profiles", "kane-app", "stage", "credentials");
  assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), { access_token: "lt_tok", expires_at: 1000 + 3600, scope: "*" });
  assert.equal(statSync(file).mode & 0o777, 0o600);
});

test("pipeline sign-in: with a TestMu AI token it writes the profile and never runs kane-cli login", async () => {
  const temp = mkdtempSync(join(tmpdir(), "runner-temp-"));
  const env = { KANE_PIPELINE: "true", RUNNER_TEMP: temp, KANE_STATE_DIR: join(temp, "state"), KANE_LT_TOKEN: "lt_tok", KANE_LT_EXPIRES_IN: "3600", KANE_CLI_CMD: "false" };
  const p = makePipeline(env, { kaneEnv: {} });
  await p.ready();
  const creds = JSON.parse(readFileSync(join(p.homes.kane, ".testmuai", "kaneai", "profiles", "kane-app", "prod", "credentials"), "utf8"));
  assert.equal(creds.access_token, "lt_tok");
});

test("exchange: the App token's own expiry is read when the exchange sends it", async () => {
  const { impl } = fakeFetch({ exchangeBody: { github_token: "ghs_app", lt_token: "lt_tok", lt_token_expires_in: 3600, github_token_expires_at: "2026-12-18T10:30:00Z" } });
  const t = await exchangeTokens(ENV, { fetchImpl: impl, mask: () => {} });
  assert.equal(t.githubExpiresAt, Date.parse("2026-12-18T10:30:00Z"));
});

test("expiryOf: the earlier of the TestMu AI token's and the App token's expiry", () => {
  const now = 1_000_000;
  assert.equal(expiryOf({ ltExpiresIn: 3600, githubExpiresAt: null }, now), now + 3600_000, "no App expiry: the TestMu AI one");
  assert.equal(expiryOf({ ltExpiresIn: 3600, githubExpiresAt: now + 600_000 }, now), now + 600_000, "the App token ends first");
  assert.equal(expiryOf({ ltExpiresIn: 600, githubExpiresAt: now + 3600_000 }, now), now + 600_000, "the TestMu AI token ends first");
});

const TOKENS = (n, ltExpiresIn = 3600) => ({ githubToken: `ghs_${n}`, ltToken: `lt_${n}`, ltExpiresIn, githubExpiresAt: null, botLogin: null });

/** A refresher on a fake clock whose exchange hands out ghs_2, ghs_3, ... */
function refresherAt({ fail = false } = {}) {
  let t = 0;
  let n = 1;
  const exchanged = [];
  const logs = [];
  const r = makeRefresher({
    env: ENV,
    tokens: TOKENS(n),
    now: () => t,
    log: (l) => logs.push(l),
    exchange: async (env) => {
      exchanged.push(env);
      if (fail) throw new Error("the Kane exchange refused this run (403).");
      return TOKENS(++n);
    },
  });
  return { r, exchanged, logs, setNow: (v) => (t = v) };
}

test("refresher: re-exchanges only when less than 5 minutes are left", async (t) => {
  const hour = 3600_000;
  for (const [name, at, want] of [
    ["fresh", 0, 0],
    ["10 minutes left", hour - 10 * 60_000, 0],
    ["exactly 5 minutes left", hour - REFRESH_MARGIN_MS, 0],
    ["just under 5 minutes left", hour - REFRESH_MARGIN_MS + 1, 1],
    ["expired", hour + 1, 1],
  ]) {
    await t.test(name, async () => {
      const { r, exchanged, setNow } = refresherAt();
      const seen = [];
      r.onRefresh((tok) => seen.push(tok.githubToken));
      setNow(at);
      await r.ensure();
      assert.equal(exchanged.length, want);
      assert.equal(r.tokens.githubToken, want ? "ghs_2" : "ghs_1");
      assert.deepEqual(seen, want ? ["ghs_2"] : []);
    });
  }
});

test("refresher: concurrent callers share one exchange; the new tokens start a new hour", async () => {
  const { r, exchanged, setNow } = refresherAt();
  setNow(3600_000 - 60_000);
  await Promise.all([r.ensure(), r.ensure(), r.ensure()]);
  assert.equal(exchanged.length, 1, "one fresh OIDC token, one exchange");
  await r.ensure();
  assert.equal(exchanged.length, 1, "the refreshed tokens are good for another hour");
});

test("refresher: a failed refresh keeps the current tokens and retries a minute later", async () => {
  const { r, exchanged, logs, setNow } = refresherAt({ fail: true });
  const seen = [];
  r.onRefresh((tok) => seen.push(tok));
  setNow(3600_000 - 60_000);
  await r.ensure();
  assert.equal(r.tokens.githubToken, "ghs_1");
  assert.deepEqual(seen, []);
  assert.match(logs[0], /couldn't refresh the oidc tokens, keeping the current ones: the Kane exchange refused/);
  await r.ensure();
  assert.equal(exchanged.length, 1, "no retry storm on every request");
  setNow(3600_000 - 60_000 + RETRY_MS);
  await r.ensure();
  assert.equal(exchanged.length, 2);
});

test("pipeline: kane-cli's profile is rewritten with the refreshed token before the next kane-cli call", async () => {
  const temp = mkdtempSync(join(tmpdir(), "runner-temp-"));
  const env = { KANE_PIPELINE: "true", RUNNER_TEMP: temp, KANE_STATE_DIR: join(temp, "state"), KANE_LT_TOKEN: "lt_1", KANE_LT_EXPIRES_IN: "3600", KANE_CLI_CMD: "true" };
  const { r, exchanged, setNow } = refresherAt();
  const p = makePipeline(env, { kaneEnv: {}, refresher: r });
  const creds = () => JSON.parse(readFileSync(join(p.homes.kane, ".testmuai", "kaneai", "profiles", "kane-app", "prod", "credentials"), "utf8"));
  await p.ready();
  assert.equal(creds().access_token, "lt_1");
  await p.kane.exec(["--version"]);
  assert.equal(exchanged.length, 0, "a fresh token isn't exchanged again");
  setNow(3600_000 - 60_000);
  await p.kane.exec(["--version"]);
  assert.equal(exchanged.length, 1);
  assert.equal(creds().access_token, "lt_2");
  assert.ok(Math.abs(creds().expires_at - (Math.floor(Date.now() / 1000) + 3600)) <= 5, "the new token's hour");
});

test("projectOf keeps a well-formed project and drops anything else", () => {
  assert.deepEqual(projectOf({ id: " 01HPROJECT ", name: " Checkout web " }), { id: "01HPROJECT", name: "Checkout web" });
  for (const bad of [undefined, null, {}, { id: "p" }, { name: "n" }, { id: "../etc", name: "n" }, { id: "p", name: "" }, { id: 7, name: "n" }, { id: "x".repeat(65), name: "n" }, { id: "p", name: "n".repeat(256) }]) {
    assert.equal(projectOf(bad), null, JSON.stringify(bad));
  }
});

test("withTokens carries the exchange's project as KANE_PROJECT, empty without one", () => {
  const t = { githubToken: "ghs_app", ltToken: "lt_tok", ltExpiresIn: 1800, botLogin: null };
  assert.equal(withTokens({}, { ...t, project: { id: "p-1", name: "Web" } }).KANE_PROJECT, '{"id":"p-1","name":"Web"}');
  assert.equal(withTokens({}, { ...t, project: null }).KANE_PROJECT, "");
});
