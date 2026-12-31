import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** The audience the Kane exchange accepts. */
export const OIDC_AUDIENCE = "kane-cli";
const PROFILE = "kane-app";

/** The longest Retry-After the one retry honours, and the wait when the exchange gives none. */
export const MAX_RETRY_WAIT_MS = 10_000;
export const DEFAULT_RETRY_WAIT_MS = 2_000;

/** A failed exchange: `status` is the HTTP status (null for a network error), `reason` the exchange's own message. */
export class ExchangeError extends Error {
  constructor(message, { status = null, reason = null, retryAfterMs = null } = {}) {
    super(message);
    this.status = status;
    this.reason = reason;
    this.retryAfterMs = retryAfterMs;
  }

  get retryable() {
    return this.status == null || this.status === 429 || this.status >= 500;
  }
}

function retryAfterMs(res, now) {
  const v = res.headers?.get?.("retry-after");
  if (!v) return null;
  const ms = /^\d+$/.test(v.trim()) ? Number(v) * 1000 : Date.parse(v) - now();
  return Number.isFinite(ms) ? Math.max(0, ms) : null;
}

/**
 * auth: oidc. Trades the job's GitHub OIDC token at the Kane exchange for a GitHub App token
 * (this repository only) and a short-lived TestMu AI token. Needs `permissions: id-token: write`.
 * Both tokens are masked before anything else can print them. A network error, 429 or 5xx is
 * retried once, with a fresh OIDC token because the exchange refuses a reused one.
 */
export async function exchangeTokens(env, { fetchImpl = fetch, mask = (v) => console.log(`::add-mask::${v}`), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = Date.now } = {}) {
  const url = env.KANE_EXCHANGE_URL;
  if (!url) throw new Error("auth is oidc but the exchange-url input is empty.");
  if (!env.ACTIONS_ID_TOKEN_REQUEST_URL || !env.ACTIONS_ID_TOKEN_REQUEST_TOKEN) {
    throw new Error("auth is oidc but the job can't request an OIDC token: add `id-token: write` to the workflow's permissions.");
  }
  try {
    return await exchangeOnce(env, url, { fetchImpl, mask, now });
  } catch (e) {
    if (!(e instanceof ExchangeError) || !e.retryable) throw e;
    await sleep(Math.min(e.retryAfterMs ?? DEFAULT_RETRY_WAIT_MS, MAX_RETRY_WAIT_MS));
    return exchangeOnce(env, url, { fetchImpl, mask, now });
  }
}

async function exchangeOnce(env, url, { fetchImpl, mask, now }) {
  const idUrl = new URL(env.ACTIONS_ID_TOKEN_REQUEST_URL);
  idUrl.searchParams.set("audience", OIDC_AUDIENCE);
  const idRes = await fetchImpl(idUrl, { headers: { Authorization: `bearer ${env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` } });
  if (!idRes.ok) throw new Error(`GitHub refused the OIDC token request (${idRes.status}).`);
  const { value: oidc } = await idRes.json();
  if (!oidc) throw new Error("GitHub returned no OIDC token.");
  mask(oidc);

  let res;
  try {
    res = await fetchImpl(url, { method: "POST", headers: { Authorization: `Bearer ${oidc}`, Accept: "application/json" } });
  } catch (e) {
    throw new ExchangeError(`couldn't reach the Kane exchange (${e?.cause?.code ?? e?.message ?? "network error"}).`);
  }
  let body = {};
  try {
    body = await res.json();
  } catch {}
  if (!res.ok) {
    const reason = typeof body?.error === "string" ? body.error : typeof body?.message === "string" ? body.message : null;
    throw new ExchangeError(`the Kane exchange refused this run (${res.status}${reason ? `: ${reason}` : ""}).`, { status: res.status, reason, retryAfterMs: retryAfterMs(res, now) });
  }
  const githubToken = body.github_token;
  const ltToken = body.lt_token;
  if (!githubToken || !ltToken) throw new Error("the Kane exchange answered without the tokens.");
  mask(githubToken);
  mask(ltToken);
  const githubExpiresAt = Date.parse(body.github_token_expires_at ?? "");
  return {
    githubToken,
    ltToken,
    ltExpiresIn: Number(body.lt_token_expires_in) || 3600,
    githubExpiresAt: Number.isFinite(githubExpiresAt) ? githubExpiresAt : null,
    botLogin: body.bot_login || null,
    project: projectOf(body.project),
  };
}

/** The repository's linked Test Manager project from the exchange, or null when absent or malformed. */
export function projectOf(v) {
  const id = typeof v?.id === "string" ? v.id.trim() : "";
  const name = typeof v?.name === "string" ? v.name.trim() : "";
  return /^[A-Za-z0-9_-]{1,64}$/.test(id) && name && name.length <= 255 ? { id, name } : null;
}

const TOKEN_LIKE = /\beyJ[\w-]+\.[\w-]+\.[\w-]*|\bgh[pousr]_\w+/g;

/** Why sign-in failed, in plain words for the PR: the exchange's own message when it gave one, never a token. */
export function signInProblem(e) {
  if (!(e instanceof ExchangeError)) return e.message;
  const { status } = e;
  const reason = e.reason ? oneLineReason(e.reason) : null;
  if (status == null) return "the Kane exchange couldn't be reached. Ask again in a few minutes.";
  if (status === 429) return "the Kane exchange is rate limiting sign-ins right now (429). Ask again in a few minutes.";
  if (status >= 500) return `the Kane exchange is unavailable right now (${status}). Ask again in a few minutes.`;
  return reason ? `${reason.replace(/\.$/, "")} (${status}).` : `the Kane exchange refused this run (${status}).`;
}

function oneLineReason(text) {
  return String(text).replace(TOKEN_LIKE, "[redacted]").replace(/\s+/g, " ").trim().slice(0, 300);
}

/** Refresh when less than this is left on either token. */
export const REFRESH_MARGIN_MS = 5 * 60 * 1000;
/** After a failed refresh, wait this long before the next try. */
export const RETRY_MS = 60 * 1000;

/** When the first of the two tokens expires (ms): the TestMu AI token, or the App token if it ends sooner. */
export function expiryOf(t, now) {
  const lt = now + Number(t.ltExpiresIn) * 1000;
  return t.githubExpiresAt != null ? Math.min(lt, t.githubExpiresAt) : lt;
}

/**
 * Keeps the oidc tokens fresh for a long job: ensure() re-exchanges (with a new OIDC token, the exchange
 * refuses a reused one) when less than REFRESH_MARGIN_MS is left, then tells each onRefresh listener.
 * A failed refresh is logged and the current tokens stay; they may still be valid for a few minutes.
 */
export function makeRefresher({ env, tokens, exchange = exchangeTokens, now = Date.now, log = () => {} }) {
  let current = tokens;
  let expiresAt = expiryOf(tokens, now());
  let retryAt = 0;
  let inflight = null;
  const listeners = [];
  const refresh = async () => {
    try {
      const t = await exchange(env);
      current = t;
      expiresAt = expiryOf(t, now());
      for (const fn of listeners) fn(t);
      log("kane: refreshed the oidc tokens");
    } catch (e) {
      retryAt = now() + RETRY_MS;
      log(`kane: couldn't refresh the oidc tokens, keeping the current ones: ${e.message}`);
    } finally {
      inflight = null;
    }
  };
  return {
    get tokens() {
      return current;
    },
    onRefresh(fn) {
      listeners.push(fn);
    },
    async ensure() {
      if (expiresAt - now() >= REFRESH_MARGIN_MS || now() < retryAt) return;
      await (inflight ??= refresh());
    },
  };
}

/** secrets mode: nothing expires during the job. */
export const NO_REFRESH = Object.freeze({ tokens: null, onRefresh() {}, async ensure() {} });

/**
 * The env the phases run with in oidc mode: the App token for GitHub, the TestMu AI token for kane. Replies are
 * posted with the App token, so the App's own login is the bot login (the input's default is github-actions[bot]).
 */
export function withTokens(env, t) {
  return { ...env, GITHUB_TOKEN: t.githubToken, KANE_LT_TOKEN: t.ltToken, KANE_LT_EXPIRES_IN: String(t.ltExpiresIn), KANE_BOT_LOGIN: t.botLogin || env.KANE_BOT_LOGIN || "", KANE_PROJECT: t.project ? JSON.stringify(t.project) : "" };
}

/**
 * Signs kane-cli in with the TestMu AI token alone: a profile under kane-cli's per-job HOME, the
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
