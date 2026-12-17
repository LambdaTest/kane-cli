import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** The audience the Kane exchange accepts. */
export const OIDC_AUDIENCE = "kane-cli";
const PROFILE = "kane-app";

/**
 * auth: oidc. Trades the job's GitHub OIDC token at the Kane exchange for a Kane App token
 * (this repository only) and a short-lived TestMu token. Needs `permissions: id-token: write`.
 * Both tokens are masked before anything else can print them.
 */
export async function exchangeTokens(env, { fetchImpl = fetch, mask = (v) => console.log(`::add-mask::${v}`) } = {}) {
  const url = env.KANE_EXCHANGE_URL;
  if (!url) throw new Error("auth is oidc but the exchange-url input is empty.");
  if (!env.ACTIONS_ID_TOKEN_REQUEST_URL || !env.ACTIONS_ID_TOKEN_REQUEST_TOKEN) {
    throw new Error("auth is oidc but the job can't request an OIDC token: add `id-token: write` to the workflow's permissions.");
  }
  const idUrl = new URL(env.ACTIONS_ID_TOKEN_REQUEST_URL);
  idUrl.searchParams.set("audience", OIDC_AUDIENCE);
  const idRes = await fetchImpl(idUrl, { headers: { Authorization: `bearer ${env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` } });
  if (!idRes.ok) throw new Error(`GitHub refused the OIDC token request (${idRes.status}).`);
  const { value: oidc } = await idRes.json();
  if (!oidc) throw new Error("GitHub returned no OIDC token.");
  mask(oidc);

  const res = await fetchImpl(url, { method: "POST", headers: { Authorization: `Bearer ${oidc}`, Accept: "application/json" } });
  let body = {};
  try {
    body = await res.json();
  } catch {}
  if (!res.ok) {
    const reason = typeof body?.error === "string" ? body.error : body?.message;
    throw new Error(`the Kane exchange refused this run (${res.status}${reason ? `: ${reason}` : ""}).`);
  }
  const githubToken = body.github_token;
  const ltToken = body.lt_token;
  if (!githubToken || !ltToken) throw new Error("the Kane exchange answered without the tokens.");
  mask(githubToken);
  mask(ltToken);
  return { githubToken, ltToken, ltExpiresIn: Number(body.lt_token_expires_in) || 3600, botLogin: body.bot_login || null };
}

/**
 * The env the phases run with in oidc mode: the App token for GitHub, the TestMu token for kane. Replies are
 * posted with the App token, so the App's own login is the bot login (the input's default is github-actions[bot]).
 */
export function withTokens(env, t) {
  return { ...env, GITHUB_TOKEN: t.githubToken, KANE_LT_TOKEN: t.ltToken, KANE_LT_EXPIRES_IN: String(t.ltExpiresIn), KANE_BOT_LOGIN: t.botLogin || env.KANE_BOT_LOGIN || "" };
}

/**
 * Signs kane-cli in with the TestMu token alone: a profile under kane-cli's per-job HOME, the
 * same files `kane-cli login --oauth` writes, minus the refresh token. kane-cli sends it as Bearer.
 */
export function writeTokenProfile(home, { token, expiresIn, env = "prod", now = Date.now }) {
  const dir = join(home, ".testmuai", "kaneai");
  const profileDir = join(dir, "profiles", PROFILE, env);
  mkdirSync(profileDir, { recursive: true, mode: 0o700 });
  writeFileSync(join(dir, "config.json"), JSON.stringify({ active_profile: PROFILE, default_env: env }));
  const file = join(profileDir, "credentials");
  writeFileSync(file, JSON.stringify({ access_token: token, expires_at: Math.floor(now() / 1000) + Number(expiresIn), scope: "*" }), { mode: 0o600 });
  chmodSync(file, 0o600);
}
