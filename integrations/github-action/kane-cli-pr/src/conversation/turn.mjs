// One request on the PR's conversation: the comment is a turn, the turn's gh_ tool calls are answered here,
// and the long work a turn accepts (an impact check, a test run) runs after it as a task. A task's end
// starts the next turn, whose answer is what the PR sees above the results table.
import { readFileSync } from "node:fs";
import { ConversationClient, ConversationError } from "./client.mjs";
import { PACK } from "./pack.mjs";
import { makeTools } from "./tools.mjs";
import { pipelineTurn } from "../pipeline.mjs";

export const PROJECT_FILE = ".testmuai/assurance.json";
/** The longest answer posted on the PR. */
export const MAX_ANSWER = 6000;
/** Task-end turns one request may follow (an impact check, then the run its turn starts). */
export const MAX_FOLLOWS = 3;
/** How often a running task's progress is sent, at most (a phase starting is always sent). */
export const STEP_EVERY_MS = 30_000;

/** The controller refused the conversation id for this turn: a new conversation starts. */
export const RESTART = new Set(["PROJECT_MISMATCH", "PR_MISMATCH", "SURFACE_MISMATCH", "NOT_FOUND", "CONVERSATION_NOT_FOUND"]);
/** Refusals a repository admin has to fix (credentials, or an action release the controller does not list). */
const ADMIN = new Set(["UNAUTHORIZED", "CLIENT_PACK_NOT_LISTED", "CLIENT_PACK_INVALID", "CLIENT_PACK_REQUIRED"]);

const VERSION = (() => {
  try {
    return JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).version ?? "0";
  } catch {
    return "0";
  }
})();

export const CLIENT = `kane-cli-pr/${VERSION}`;

const basicAuth = (u, k) => `Basic ${Buffer.from(`${u}:${k}`, "utf8").toString("base64")}`;

/**
 * The conversation client for this job, or null when there is no conversation URL or no credentials.
 * auth: oidc signs every call with the current exchanged token (refreshed before it expires); secrets with
 * the username and access key.
 */
export function conversationClient(env, { refresher = null, fetchImpl, turnTimeoutMs, requestTimeoutMs, backoffMs } = {}) {
  const baseUrl = String(env.KANE_CONVERSATION_URL ?? "").trim();
  if (!baseUrl) return null;
  const basic = env.LT_USERNAME && env.LT_ACCESS_KEY ? basicAuth(env.LT_USERNAME, env.LT_ACCESS_KEY) : null;
  if (!env.KANE_LT_TOKEN && !basic) return null;
  return new ConversationClient({
    baseUrl,
    client: CLIENT,
    pack: PACK,
    fetchImpl,
    turnTimeoutMs,
    requestTimeoutMs,
    backoffMs,
    authorization: async () => {
      await refresher?.ensure();
      const lt = refresher?.tokens?.ltToken ?? env.KANE_LT_TOKEN;
      return lt ? `Bearer ${lt}` : basic;
    },
  });
}

function idIn(json, key) {
  try {
    const id = JSON.parse(String(json ?? ""))?.[key];
    return typeof id === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** The project a `.testmuai/assurance.json` links, or null. */
export const projectOf = (text) => idIn(text, "projectId");

/** The project linked on the integrations page (KANE_PROJECT, from the exchange), or null. */
export const linkedOnPage = (text) => idIn(text, "id");

/** Why a turn could not be used, for the log: the code alone, never a body. A warning when an admin must act. */
export function fallbackLines(code) {
  const lines = [`conversation: fallback (${code})`];
  if (ADMIN.has(code)) lines.push(`::warning::kane's conversation refused this job (${code}); check the credentials and the action's version. kane is matching by keywords.`);
  return lines;
}

const clip = (s, n) => {
  const a = Array.from(String(s ?? "").trim());
  return a.length > n ? `${a.slice(0, n - 1).join("")}…` : a.join("");
};

/**
 * The turn's github object: who asked and where. The first turn pins the conversation to the repo and PR. The
 * controller shows it to the model; it never grants anything (the gh_ tools gate here).
 */
export function githubOf(ctx, target, may, head) {
  return {
    repo: ctx.repo,
    pr: ctx.number,
    head_sha: head,
    asker: target.comment.user?.login ?? "",
    association: target.comment.author_association ?? "NONE",
    may: may.includes("run") ? "run" : "ask",
    ...(target.line?.path ? { review: { path: target.line.path, line: target.line.line ?? null } } : {}),
  };
}

/** The task kind and display for a queued tool call. */
function taskOf(item) {
  // an impact check that runs straight on is one run: its end is the run's outcome
  if (item.tool === "gh_impact") return item.thenRun ? { kind: "testrun_run", display: "Impact check, then the impacted tests" } : { kind: "pr_impact", display: "Impact check" };
  const what = item.selection === "ids" ? item.ids.join(", ") : item.selection === "failed" ? "the failed tests" : "the impacted tests";
  return { kind: "testrun_run", display: clip(`Run ${what}`, 200) };
}

/** The pipeline decision a queued tool call means. */
export function decisionOf(item) {
  if (item.tool === "gh_impact") return { action: item.thenRun ? "impact_then_run" : "impact", args: { tests: "impacted", policy: null } };
  return { action: "run", args: { tests: item.selection === "ids" ? item.ids : item.selection, policy: item.policy ?? null } };
}

/** A finished impact task's data: what it found, for the next turn. */
export function impactFinished(out) {
  const impacted = (out.impacted ?? []).slice(0, 40).map((r) => ({ id: r.test, title: r.title ?? null, why: clip(r.why ?? "", 200), new_in_pr: r.new ?? null }));
  const n = (out.impacted ?? []).length;
  return {
    status: n ? "found" : "none",
    summary: n ? `${n} test${n === 1 ? "" : "s"} affected by this PR` : "no test is affected by this PR",
    impacted,
    ...(n > impacted.length ? { impacted_omitted: n - impacted.length } : {}),
    ...(out.fileless ? { matched_without_file: out.fileless } : {}),
  };
}

/** A finished run's data: the outcome, the tests that did not pass and why, the counts and links. Under 8 KB. */
export function runFinished({ results = [], runError = null, policy = null, verdict = null, links = {}, sha = null }) {
  const bad = results.filter((r) => r.verdict !== "passed");
  const status = runError ? "error" : bad.length ? "failed" : "passed";
  const members = bad.slice(0, 20).map((r) => ({ id: r.test, status: r.verdict, ...(r.note ? { reason: clip(r.note, 300) } : {}) }));
  const result = verdict?.result ?? verdict?.policies?.[0]?.result ?? null;
  return {
    status,
    summary: runError ? clip(runError, 300) : `${results.length - bad.length} of ${results.length} passed`,
    ...(runError ? { reason: clip(runError, 500) } : {}),
    totals: { total: results.length, passed: results.length - bad.length, failed: bad.length },
    ...(members.length ? { members } : {}),
    ...(bad.length > members.length ? { members_omitted: bad.length - members.length } : {}),
    ...(policy?.configured && result ? { policy: { result } } : {}),
    ...(sha ? { sha } : {}),
    ...(Object.keys(links).length ? { links } : {}),
  };
}

/** A task's events, sent in order with their own seq; a failed send is logged and the work goes on. */
export function taskReporter(ctx, client, conversationId, taskId, startSeq = 0) {
  let seq = startSeq;
  let chain = Promise.resolve(null);
  const send = (type, data) =>
    (chain = chain.then(async () => {
      seq += 1;
      try {
        return await client.postTaskEvents(conversationId, taskId, [{ seq, type, at: new Date(ctx.now()).toISOString(), data }]);
      } catch (e) {
        ctx.log(`kane: #${ctx.number} task ${type} not sent (${e.code ?? e.message})`);
        return null;
      }
    }));
  /** The last event again, with its own seq: the controller keeps it once and answers as it would now. */
  const resend = (type, data) =>
    (chain = chain.then(async () => {
      try {
        return await client.postTaskEvents(conversationId, taskId, [{ seq, type, at: new Date(ctx.now()).toISOString(), data }]);
      } catch (e) {
        ctx.log(`kane: #${ctx.number} task ${type} not sent again (${e.code ?? e.message})`);
        return null;
      }
    }));
  return { send, resend, get seq() { return seq; }, flush: () => chain };
}

/** How long to wait for a queued task-end turn, and how often to ask again. */
export const QUEUED_WAIT_MS = 5 * 60_000;
export const QUEUED_EVERY_MS = 5_000;

/**
 * Sends a task's finished event and resolves the controller's answer. When the turn it starts is queued behind
 * a running one (turn_queued), the same event is sent again (it is stored once) until the turn is named, or
 * QUEUED_WAIT_MS passes.
 */
export async function finishTask(ctx, reporter, data, { waitMs = QUEUED_WAIT_MS, everyMs = QUEUED_EVERY_MS, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  await reporter.send("finished", data);
  let ended = await reporter.flush();
  const until = ctx.now() + waitMs;
  while (ended?.turn_queued && !ended.turn && ctx.now() < until) {
    await sleep(everyMs);
    ended = await reporter.resend("finished", data);
  }
  if (ended?.turn_error) ctx.log(`kane: #${ctx.number} the task's turn did not start (${String(ended.turn_error).slice(0, 100)})`);
  return ended;
}

/**
 * Runs one turn on the PR's conversation. Resolves {done, conversationId, turn} or throws ConversationError.
 * A conversation id the controller refuses (another project or PR, or deleted) is dropped once and the turn
 * starts a new conversation.
 */
async function runTurn(ctx, r, { conversationId, clientTurnId, projectId, words, tools, onStatus }) {
  const body = (conv, id) => ({
    ...(conv ? { conversation_id: conv } : {}),
    client_turn_id: id,
    surface: "github",
    context: { project_id: projectId },
    client: { time_zone: "UTC" },
    message: { text: words },
    github: githubOf(ctx, r.target, r.may, r.head),
  });
  let at = { conversationId, turn: 0 };
  const handlers = {
    onConversation: (c) => {
      at = { conversationId: c.conversation_id, turn: c.turn };
    },
    onEvent: (ev) => {
      if (ev.event === "status" && typeof ev.data.message === "string") onStatus?.(ev.data.message);
    },
    onClientTool: async (call) => {
      ctx.log(`kane: #${ctx.number} tool ${String(call.name).slice(0, 60)}`);
      return tools(call);
    },
  };
  try {
    const done = await ctx.conversation.runTurn(body(conversationId, clientTurnId), handlers);
    return { done, conversationId: done.conversation_id, turn: done.turn ?? at.turn };
  } catch (e) {
    if (!conversationId || !(e instanceof ConversationError) || !RESTART.has(e.code) || at.turn) throw e;
    ctx.log(`kane: #${ctx.number} the conversation was refused (${e.code}); starting a new one`);
    const done = await ctx.conversation.runTurn(body(null, `${clientTurnId}-new`), handlers);
    return { done, conversationId: done.conversation_id, turn: done.turn ?? at.turn, restarted: true };
  }
}

/** Follows a task-end turn and answers its tools. Resolves its answer and anything it queued, or null. */
export async function followTurn(ctx, conversationId, turn, tools) {
  try {
    const done = await ctx.conversation.followTurn(conversationId, turn, {
      onClientTool: async (call) => {
        ctx.log(`kane: #${ctx.number} tool ${String(call.name).slice(0, 60)}`);
        return tools(call);
      },
    });
    return done.outcome === "complete" ? { answer: clip(done.answer, MAX_ANSWER), blocks: Array.isArray(done.blocks) ? done.blocks : [] } : null;
  } catch (e) {
    ctx.log(`kane: #${ctx.number} the task's turn could not be read (${e.code ?? e.message})`);
    return null;
  }
}

/**
 * A comment's turn and the work it starts. r: {target, pull, config, may, prev, head, working, identity, io}.
 * io (from main): progressWriter, postResult, resultBody, receipt, nextState, defer. Resolves:
 *   {fallback: code}  the conversation can't answer: main answers with the word rules
 *   {handled: true}   answered (or the run's result is left for the report step)
 */
export async function converse(ctx, r) {
  const projectId = await ctx.projectLink();
  if (!projectId) return { fallback: "no-project" };
  const { target, prev, io } = r;
  const queue = [];
  const tools = makeTools({ ctx, pull: r.pull, config: r.config, may: r.may, state: prev, projectLinked: true, queue });
  const progress = io.progressWriter(ctx, r.working, target.words, prev);
  let lastStatus = "";
  const onStatus = (m) => {
    if (m === lastStatus) return;
    lastStatus = m;
    progress([`${clip(m, 120)}…`]);
  };

  let turn;
  try {
    turn = await runTurn(ctx, r, {
      conversationId: prev.project_id === projectId ? prev.conversation_id : null,
      clientTurnId: `gh-${target.kind}-${target.comment.id}`,
      projectId,
      words: target.words,
      tools,
      onStatus,
    });
  } catch (e) {
    await progress.flush();
    // a task this turn accepted still runs and reports; only the turn's wording is lost
    if (!queue.length) return { fallback: e instanceof ConversationError ? e.code : "error" };
    ctx.log(`kane: #${ctx.number} the turn failed after it started a task (${e.code ?? e.message})`);
    turn = null;
  }
  await progress.flush();
  if (turn && turn.done.outcome !== "complete" && !queue.length) return { fallback: turn.done.error?.code ?? turn.done.outcome ?? "error" };

  const conversationId = turn?.conversationId ?? (prev.project_id === projectId ? prev.conversation_id : null);
  const answer = clip(turn?.done.answer, MAX_ANSWER);
  const conv = { conversation_id: conversationId, project_id: projectId };
  if (!queue.length) {
    const state = io.nextState(prev, answer, { ...conv, last_action: "answer" });
    await io.postResult(ctx, r.working, io.resultBody(ctx, target.comment.user.login, { latest: { asked: target.words, reply: answer, blocks: turn?.done.blocks }, picture: state.picture, state }));
    await io.receipt("rocket");
    ctx.log(`kane: #${ctx.number} comment ${target.comment.id} → answered on the conversation`);
    return { handled: true };
  }
  return runTasks(ctx, r, { conversationId, projectId, turn: turn?.turn ?? null, answer, blocks: turn?.done.blocks ?? [], queue, conv });
}

/** The long work the turn accepted, one task after another: each task's end starts a turn, which may start the next. */
async function runTasks(ctx, r, { conversationId, turn, answer, blocks, queue, conv }) {
  const { target, io } = r;
  let state = io.nextState(r.prev, answer, conv);
  let ack = answer;
  let ackBlocks = blocks;
  let item = queue.shift();
  let turnNo = turn;
  for (let follows = 0; item; follows++) {
    const { kind, display } = taskOf(item);
    let taskId = null;
    if (conversationId && turnNo) {
      try {
        ({ task_id: taskId } = await ctx.conversation.registerTask(conversationId, { client_task_id: `gh-${target.kind}-${target.comment.id}-${item.callId}`, kind, ref: `${turnNo}.${item.callId}`, display }));
      } catch (e) {
        ctx.log(`kane: #${ctx.number} the task could not be registered (${e.code ?? e.message}); it runs without reporting back`);
      }
    }
    const reporter = taskId ? taskReporter(ctx, ctx.conversation, conversationId, taskId) : null;
    reporter?.send("started", { target: kind });
    const progress = io.progressWriter(ctx, r.working, target.words, state, ack);
    let lastStep = -Infinity;
    const taskProgress = (lines, opts = {}) => {
      const p = progress(lines, opts);
      const now = ctx.now();
      const text = lines.filter((l) => String(l ?? "").trim()).join(" · ");
      if (reporter && text && (opts.force || now - lastStep >= STEP_EVERY_MS)) {
        lastStep = now;
        reporter.send("step", { text: clip(text, 1000) });
      }
      return p;
    };
    taskProgress.flush = progress.flush;
    const decision = decisionOf(item);
    const config = item.tool === "gh_impact" && !item.thenRun ? { ...r.config, autoContinue: false } : r.config;
    const conversation = taskId ? { conversation_id: conversationId, task_id: taskId, kind, seq: reporter.seq } : null;
    let out;
    try {
      out = await pipelineTurn(ctx, {
        decision, prev: state, head: r.head, pull: r.pull, config, mayRun: r.may.includes("run"), progress: taskProgress, files: r.files ?? [],
        defaultBranch: r.pull.base?.repo?.default_branch ?? undefined, pullUseCase: item.useCase ?? null,
        pending: { ...r.identity, reply: ack, conversation },
      });
    } catch (e) {
      await taskProgress.flush();
      reporter?.send("finished", kind === "pr_impact" ? { status: "failed", reason: clip(e.message, 500) } : { status: "error", reason: clip(e.message, 500), summary: clip(e.message, 300) });
      await reporter?.flush();
      // the error's result keeps this turn's conversation (a refused one was replaced by a new one)
      if (e && typeof e === "object") e.conversation = conv;
      throw e;
    } finally {
      await progress.flush();
    }
    if (out.busy) {
      reporter?.send("finished", { status: "cancelled", summary: "another run was going in this job", reason: "busy" });
      await reporter?.flush();
      await io.postResult(ctx, r.working, io.resultBody(ctx, target.comment.user.login, { latest: { asked: target.words, reply: io.BUSY }, picture: state.picture, state }));
      await io.receipt("confused");
      return { handled: true };
    }
    if (out.deferred) {
      // the result links the uploaded evidence: the report step sends the task's end and posts the turn it starts
      await reporter?.flush();
      io.defer({ ...r.identity, reply: ack, conversation: conversation ? { ...conversation, seq: reporter.seq } : null }, decision, out);
      ctx.log(`kane: #${ctx.number} comment ${target.comment.id} → ${kind}: tests ran; the report step posts the result`);
      return { handled: true };
    }
    state = { ...state, head_sha: r.head, last_action: decision.action, picture: out.picture, impacted: out.impacted, results: out.results };
    const finished = kind === "pr_impact" ? impactFinished(out) : runFinished({ results: out.results ?? [], sha: r.head });
    if (kind === "testrun_run" && !(out.results ?? []).length) Object.assign(finished, { status: "cancelled", summary: "nothing to run: the impact check named no tests" });
    const ended = reporter ? await finishTask(ctx, reporter, finished) : null;
    const next = [];
    let answered = null;
    if (ended?.turn?.turn && follows < MAX_FOLLOWS) {
      const tools = makeTools({ ctx, pull: r.pull, config: r.config, may: r.may, state, projectLinked: true, queue: next });
      answered = await followTurn(ctx, ended.turn.conversation_id ?? conversationId, ended.turn.turn, tools);
    }
    if (next.length) {
      item = next.shift();
      turnNo = ended.turn.turn;
      if (answered) [ack, ackBlocks] = [answered.answer, answered.blocks];
      continue;
    }
    const reply = answered?.answer ?? ack;
    const replyBlocks = answered ? answered.blocks : ackBlocks;
    state = io.nextState(r.prev, reply, { ...conv, last_action: decision.action, picture: out.picture, impacted: out.impacted, results: out.results, head_sha: r.head });
    await io.postResult(ctx, r.working, io.resultBody(ctx, target.comment.user.login, { latest: { asked: target.words, reply, blocks: replyBlocks }, picture: out.picture, state, report: out.report }));
    await io.receipt("rocket");
    ctx.log(`kane: #${ctx.number} comment ${target.comment.id} → ${kind} reported on the conversation`);
    return { handled: true };
  }
  return { handled: true };
}
