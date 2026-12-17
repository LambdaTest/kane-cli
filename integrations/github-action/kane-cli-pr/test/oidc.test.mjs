import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { exchangeTokens, withTokens, writeTokenProfile, OIDC_AUDIENCE } from "../src/oidc.mjs";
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
  assert.deepEqual(t, { githubToken: "ghs_app", ltToken: "lt_tok", ltExpiresIn: 3600, botLogin: "lambdatest-ai-cloud[bot]" });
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

test("pipeline sign-in: with a TestMu token it writes the profile and never runs kane-cli login", async () => {
  const temp = mkdtempSync(join(tmpdir(), "runner-temp-"));
  const env = { KANE_PIPELINE: "true", RUNNER_TEMP: temp, KANE_STATE_DIR: join(temp, "state"), KANE_LT_TOKEN: "lt_tok", KANE_LT_EXPIRES_IN: "3600", KANE_CLI_CMD: "false" };
  const p = makePipeline(env, { kaneEnv: {} });
  await p.ready();
  const creds = JSON.parse(readFileSync(join(p.homes.kane, ".testmuai", "kaneai", "profiles", "kane-app", "prod", "credentials"), "utf8"));
  assert.equal(creds.access_token, "lt_tok");
});
