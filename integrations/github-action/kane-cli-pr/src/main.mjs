// One kane turn on a PR comment, then a sweep of newer unanswered mentions.
// One kane comment per request: a working comment while it runs, then the result.
import { readFile } from "node:fs/promises";
import { appendFileSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { extractMention } from "./mention.mjs";
import { parseConfig, ConfigError, CONFIG_PATH } from "./config.mjs";
import { intro } from "./intro.mjs";
import { readState, addTurns, emptyState, answeredUpto, KANE_LOGIN } from "./state.mjs";
import { renderComment, renderWorking, oneLine } from "./render.mjs";
import { fallbackAnswer, COULDNT_READ, NOT_LINKED_ASK } from "./fallback.mjs";
import { decide } from "./decide.mjs";
import { GitHub } from "./github.mjs";
import { conversationClient, converse, fallbackLines, finishTask, followTurn, linkedOnPage, projectOf, runFinished, taskReporter, PROJECT_FILE } from "./conversation/turn.mjs";
import { makeTools } from "./conversation/tools.mjs";
import { exchangeTokens, withTokens, makeRefresher, signInProblem, NO_REFRESH } from "./oidc.mjs";
import { publishViewer } from "./viewer.mjs";
import { addPictures } from "./pictures.mjs";
import { PipelineError } from "./kane.mjs";
import { makePipeline, pipelineTurn, knownNames, writePending, homesOf, PIPELINE_ACTIONS, THROTTLE_MS, BUSY, PENDING, TESTS_CHECK, POLICY_CHECK } from "./pipeline.mjs";
import { policyLine } from "./report.mjs";
import { renderRunReport, hasVerdict, evidenceLink, verdictAlert } from "./final.mjs";
import { testsConclusion, policyConclusion } from "./testrun.mjs";
import { stopApp } from "./app.mjs";
import { renderZero, zeroAlert, zeroConclusion, zeroSentence } from "./zero.mjs";

/**
 * One kane comment per request. GitHub doesn't notify on a mention added by editing, so the
 * result is posted as a new comment opening with @asker and the request's working comment is
 * deleted. False: the result edits the working comment in place, mentioning nobody.
 */
export const NOTIFY_ON_RESULT = true;

export { CONFIG_PATH };
export const DEFAULT_MENTION = "@kane-cli";
export const MAX_UNDERSTOOD = 120;
export const MAX_SWEEP = 5;

export const NOT_A_PR = "kane works on pull requests.";
/** The result posted when a turn fails after kane picked it up (the error itself stays in the log). */
export const FAILED = "kane hit an error and couldn't finish this. Ask again to retry.";
export const FORK = "kane doesn't answer on pull requests from forks: the workflow carries secrets.";
/** A new pull request nobody commented on is checked as if its author had asked for this. */
const OPENED_ASK = "check impact";
/** What the comment quotes instead: the author typed nothing. */
export const OPENED = "Checked because this pull request was opened";
const askRefusal = (ask) => `Only ${ask.join(", ")} can ask kane here.`;

const isBot = (user) => user?.type === "Bot" || /\[bot\]$/.test(user?.login ?? "");
const mentionOf = (env) => (/^@[A-Za-z0-9_-]+$/.test(env.KANE_MENTION ?? "") ? env.KANE_MENTION : DEFAULT_MENTION);

/** Repo permissions that count as MEMBER when the comment's association isn't listed. */
export const WRITE_PLUS = ["admin", "maintain", "write"];

/** True when `login` has write, maintain or admin on the repo; any lookup failure is false. */
async function hasWriteAccess(ctx, login) {
  if (!login) return false;
  try {
    const { permission, role } = await ctx.github.getPermission(login);
    return WRITE_PLUS.includes(permission) || WRITE_PLUS.includes(role);
  } catch (e) {
    ctx.log(`kane: #${ctx.number} permission check for ${login} failed (${e?.status ?? "error"}); using the association only`);
    return false;
  }
}

/**
 * What the commenter may do: null when they may not ask, else ["ask"] or ["ask", "run"].
 * Their author_association decides first; when it isn't in a list that allows MEMBER, their
 * repo permission (write and above) counts as MEMBER, looked up at most once.
 */
async function accessFor(ctx, comment, config) {
  const association = comment.author_association ?? "NONE";
  let writer = null;
  const allowed = async (list) => {
    if (list.includes(association)) return true;
    if (!list.includes("MEMBER")) return false;
    writer ??= await hasWriteAccess(ctx, comment.user?.login);
    return writer;
  };
  if (!(await allowed(config.access.ask))) return null;
  return (await allowed(config.access.run)) ? ["ask", "run"] : ["ask"];
}

/** The line a review comment sits on. */
const lineOf = (comment) => ({ path: comment.path, line: comment.line ?? comment.original_line ?? null });

function memo(fn) {
  let p = null;
  return () => (p ??= fn());
}

/** The b/ paths of a unified diff. */
function changedFiles(diff) {
  return [...String(diff ?? "").matchAll(/^diff --git a\/.+? b\/(.+)$/gm)].map((m) => m[1]);
}

/** What a dry run of `decision` would do, or null for actions that don't run anything. */
function wouldText({ action, args: { tests, policy } }, fileCount) {
  const run = tests === "failed" ? "rerun the failed tests" : Array.isArray(tests) ? `run ${tests.join(", ")}` : "run the impacted tests";
  const pol = policy ? ` with the ${policy} policy` : "";
  const check = `check which tests the ${fileCount} changed file${fileCount === 1 ? " affects" : "s affect"}`;
  if (action === "impact") return `I would ${check}`;
  if (action === "run") return `I would ${run}${pol}`;
  if (action === "impact_then_run") return `I would ${check}, then ${run}${pol}`;
  return null;
}

/** Deletes a request's working comment; a failed delete is logged and swallowed (the result is newer, so readState reads it). */
async function dropWorking(ctx, working) {
  try {
    await ctx.github.deleteComment(working.id);
  } catch (e) {
    ctx.log(`kane: #${ctx.number} couldn't delete the working comment ${working.id}: ${e.message}`);
  }
}

/**
 * Posts a request's result. With notify on: a new comment, then the working comment is deleted
 * (created first, so a failed create loses nothing). With notify off: the working comment is
 * edited in place. Earlier requests' comments are never touched.
 */
async function postResult(ctx, working, body) {
  if (working && !ctx.notify) return ctx.github.updateComment(working.id, body);
  const posted = await ctx.github.createComment(ctx.number, body);
  if (working) await dropWorking(ctx, working);
  return posted;
}

/**
 * The progress writer for a request's working comment: forced lines (a phase starting) always
 * edit; per-member lines edit at most once per THROTTLE_MS.
 */
function progressWriter(ctx, working, asked, state, answer = null) {
  let lastMember = -Infinity;
  let chain = Promise.resolve();
  let timer = null;
  let latest = null;
  // every edit goes through one chain, so they land in order and a slow one never lands last
  const write = (lines) =>
    (chain = chain.then(() =>
      ctx.github.updateComment(working.id, renderWorking({ asked, askedBy: ctx.askedBy ?? null, progress: lines, state, mention: ctx.mention, answer })).then(
        () => {},
        (e) => ctx.log(`kane: #${ctx.number} progress edit failed: ${e.message}`),
      ),
    ));
  const progress = (lines, { force = false } = {}) => {
    if (!working) return chain;
    if (force) {
      clearTimeout(timer);
      timer = null;
      latest = null;
      return write(lines);
    }
    const now = ctx.now();
    if (now - lastMember < THROTTLE_MS) {
      // throttled: the newest lines go out when the window closes (unless a forced edit comes first)
      latest = lines;
      if (!timer) {
        timer = setTimeout(() => {
          timer = null;
          if (!latest) return;
          const l = latest;
          latest = null;
          lastMember = ctx.now();
          write(l);
        }, Math.max(0, THROTTLE_MS - (now - lastMember)));
        timer.unref?.();
      }
      return chain;
    }
    lastMember = now;
    latest = null;
    return write(lines);
  };
  /** Waits for every queued edit; a throttled one still waiting is dropped (a forced edit follows). */
  progress.flush = () => {
    clearTimeout(timer);
    timer = null;
    return chain;
  };
  return progress;
}

/** "I ran the 2 impacted tests on this PR's build (abc1234): 1 failing." */
export function ranSentence(out, head) {
  const n = (out.results ?? []).filter((r) => r.verdict !== "not_run").length;
  const failing = (out.results ?? []).filter((r) => ["failed", "broken", "interrupted"].includes(r.verdict)).length;
  const impacted = (out.rows ?? []).length > 0 && (out.rows === out.impacted || (Array.isArray(out.impacted) && JSON.stringify(out.rows) === JSON.stringify(out.impacted)));
  const what = `${n === 1 ? "the 1" : `the ${n}`} ${impacted ? "impacted " : ""}test${n === 1 ? "" : "s"}`;
  return `I ran ${what} on this PR's build (${String(head ?? "").slice(0, 7)}): ${failing} failing.`;
}


/** The actions that are about the PR itself (a moved head re-runs them). */
const ASKS_ABOUT_PR = new Set(["answer", "impact", "run", "impact_then_run"]);
/** An explicit "check again" / "rerun" (a "rerun the failed one" stays a run of the failed). */
const AGAIN = /\b(?:check(?:\s+(?:it|this|them))?\s+again|re-?check|re-?run|run(?:\s+(?:it|this|them))?\s+again|try\s+again)\b/i;

/** A result body: opens with @asker only when the result notifies. */
const resultBody = (ctx, login, fields) => renderComment({ asker: ctx.notify ? login : null, askedBy: login, mention: ctx.mention, ...fields });

/** A gate refusal, before any working comment exists: a final result with the 😕 receipt. */
async function refuse(ctx, target, reply) {
  const { github } = ctx;
  const found = readState(await github.listComments(ctx.number), ctx.botLogin);
  const prev = found?.state ?? emptyState();
  const state = answeredUpto(addTurns(prev, target.comment.author_association ?? "NONE", target.words, reply), target.comment.created_at);
  await postResult(ctx, null, resultBody(ctx, target.comment.user.login, { latest: { asked: target.words, reply }, picture: null, state }));
  await github.addReaction(target.kind, target.comment.id, "confused");
  ctx.log(`kane: #${ctx.number} comment ${target.comment.id} refused`);
  return true;
}

/** Leaves a run's result for the report step (it links the evidence the workflow uploads in between). */
function deferResult(ctx, pending, decision, out) {
  writePending(ctx.pipeline, {
    ...pending, phase: "done", lastAction: decision.action, picture: out.picture, impacted: out.impacted, results: out.results,
    rows: out.rows, policy: out.policy, verdict: out.verdict ?? null, runError: out.runError ?? null,
    evidencePath: out.evidencePath, logsPath: out.logsPath, checkId: out.checkId, headTested: out.headTested,
    files: out.files, fileless: out.fileless ?? 0, durationS: out.durationS, policyDoc: out.policyDoc, zero: out.zero ?? null,
  });
  ctx.pipeline.output("evidence-path", out.evidencePath ?? "");
  ctx.pipeline.output("logs-path", out.logsPath ?? "");
}

/** Answers one mention comment. False when kane had already reacted to it (answered before). */
async function answerComment(ctx, target) {
  const { github, mention } = ctx;
  const { comment, kind, words, asked = words } = target;
  const opened = kind === "pull";
  // nobody typed an ask on a new pull request, so the result names and notifies nobody
  const asker = opened ? null : comment.user?.login ?? null;
  const started = ctx.now();

  const reactions = await github.listReactions(kind, comment.id);
  if (reactions.some((r) => r?.user?.login === ctx.botLogin)) return false;

  if (!ctx.isPR) return refuse(ctx, target, NOT_A_PR);
  const { pull, config, configError } = await ctx.prContext();
  if (!pull.head?.repo || pull.head.repo.full_name !== pull.base?.repo?.full_name) return refuse(ctx, target, FORK);
  if (configError) return refuse(ctx, target, configError);
  const association = comment.author_association ?? "NONE";
  const may = await accessFor(ctx, comment, config);
  if (may === null) return refuse(ctx, target, askRefusal(config.access.ask));

  const eyes = await github.addReaction(kind, comment.id, "eyes");
  const receipt = async (content) => {
    await github.addReaction(kind, comment.id, content);
    await github.deleteReaction(kind, comment.id, eyes);
  };
  const head = pull.head.sha ?? null;
  // who asked: named in the quoted ask of the working comment and every progress edit
  ctx.askedBy = asker;
  let prev = emptyState(head);
  // An error result carries `prev` forward, so it is only posted once the real state was read.
  let stateRead = false;
  const thanks = fallbackAnswer(words).action === "none";
  let working = null;
  // "posting" once the result itself is being written: if that fails, the working comment stays.
  let phase = "working";
  try {
    const found = readState(await github.listComments(ctx.number), ctx.botLogin);
    const state = found?.state ?? null;
    prev = state ?? emptyState(head);
    stateRead = true;

    // An obvious thanks gets only 👍, so it never gets a comment. Anything else gets this
    // request's own working comment, carrying the newest state forward.
    if (!thanks) {
      working = await github.createComment(ctx.number, renderWorking({ asked, askedBy: ctx.askedBy, state: prev, mention }));
    }

    const diff = await ctx.diff();
    const files = changedFiles(diff);
    // who and what a run's result is for: the early pending file (a cancelled run) and the full one
    const identity = {
      number: ctx.number, botLogin: ctx.botLogin, notify: ctx.notify, mention: ctx.mention,
      kind, commentId: comment.id, eyes, workingId: working?.id ?? null, asker,
      association, asked, createdAt: comment.created_at, head, defaultBranch: pull.base?.repo?.default_branch ?? undefined,
    };

    // the PR's conversation answers when it can; the word rules below when it can't
    let linked = true;
    if (ctx.conversation && !thanks && !opened) {
      const io = {
        BUSY,
        progressWriter,
        resultBody,
        receipt,
        postResult: (...a) => {
          phase = "posting";
          return postResult(...a);
        },
        nextState: (s, reply, extra = {}) => ({
          ...answeredUpto(addTurns(s, association, words, reply), comment.created_at),
          head_sha: head,
          pending_question: null,
          ...(s.head_sha === head ? {} : { picture: null }),
          ...extra,
        }),
        defer: (pending, decision, out) => deferResult(ctx, pending, decision, out),
      };
      const out = await converse(ctx, { target, pull, config, may, prev, head, working, files, identity, io });
      if (out.handled) return true;
      linked = out.fallback !== "no-project";
      for (const line of fallbackLines(out.fallback)) ctx.log(line);
    } else if (!ctx.conversation) {
      ctx.log("conversation: fallback (no-config)");
    }
    const answer = fallbackAnswer(words, { linked });
    // with no project the word rules are how kane reads, not a failure to say
    const fallback = linked && !opened;
    const known = ctx.pipeline ? knownNames(ctx.pipeline.cwd, state) : [];
    let decision = decide(answer, { may, policies: config.policies, state, dryRun: !ctx.pipeline, runAccess: config.access.run, known });
    // a moved head (or an explicit "check again") re-runs: kane never answers about the PR from an older run
    if (ctx.pipeline && !decision.refused && may.includes("run") && ASKS_ABOUT_PR.has(decision.action)) {
      const moved = Boolean(prev.run_sha) && prev.run_sha !== head;
      const again = AGAIN.test(words) && !/fail/i.test(words);
      if (moved || again) {
        ctx.log(`kane: #${ctx.number} ${moved ? `the head moved since kane's last run (${prev.run_sha.slice(0, 7)})` : "asked to check again"}: impact and tests run again`);
        decision = { ...decision, action: again || config.autoContinue ? "impact_then_run" : "impact", args: { tests: "impacted", policy: decision.args.policy ?? null } };
      }
    }

    if (decision.action === "none") {
      phase = "posting";
      if (working) await dropWorking(ctx, working);
      await receipt("+1");
      ctx.log(`kane: #${ctx.number} comment ${comment.id} → none (+1) in ${ctx.now() - started} ms`);
      return true;
    }

    if (ctx.pipeline && !decision.refused && PIPELINE_ACTIONS.has(decision.action)) {
      const progress = progressWriter(ctx, working, asked, prev);
      let out;
      try {
        out = await pipelineTurn(ctx, { decision, prev, head, pull, config, mayRun: may.includes("run"), pending: { ...identity, reply: decision.reply, fallback }, progress, files, defaultBranch: pull.base?.repo?.default_branch ?? undefined });
      } finally {
        await progress.flush();
      }
      // the word rules say what they would do; here it is done
      const reply = out.busy ? BUSY : "Here's what I found.";
      const next = {
        ...answeredUpto(addTurns(prev, association, asked, reply), comment.created_at),
        head_sha: head,
        last_action: out.busy ? prev.last_action : decision.action,
        pending_question: null,
        ...(out.busy ? {} : { picture: out.picture, impacted: out.impacted, results: out.results }),
      };
      if (out.deferred) {
        // the result needs the evidence link, so the report step posts it after the upload
        deferResult(ctx, { ...identity, reply: out.zero ? zeroSentence(out.zero) : ranSentence(out, head), fallback: out.zero ? false : fallback }, decision, out);
        ctx.log(`kane: #${ctx.number} comment ${comment.id} → ${decision.action}: tests ran; the report step posts the result`);
        return true;
      }
      phase = "posting";
      await postResult(ctx, working, resultBody(ctx, asker, { latest: { asked, reply }, picture: next.picture, state: next, fallback, report: out.busy ? null : out.report }));
      await receipt(out.busy ? "confused" : "rocket");
      ctx.log(`kane: #${ctx.number} comment ${comment.id} → ${decision.action}${out.busy ? " (busy)" : ""} in ${ctx.now() - started} ms`);
      return true;
    }

    const would = decision.refused ? null : wouldText(decision, files.length);
    const understood = oneLine(answer.understood ?? "", MAX_UNDERSTOOD, mention);
    const sha = head ? `for ${head.slice(0, 7)}` : "for this PR";
    const picture = would
      ? `${sha} · ${understood ? `Understood: “${understood}” · ` : ""}${would} (dry run: nothing ran).`
      : prev.head_sha === head
        ? (typeof prev.picture === "string" ? prev.picture : null)
        : null;
    const next = {
      ...answeredUpto(addTurns(prev, association, asked, decision.reply), comment.created_at),
      head_sha: head,
      last_action: decision.action,
      pending_question: decision.action === "clarify" ? decision.reply : null,
      picture,
    };
    phase = "posting";
    await postResult(ctx, working, resultBody(ctx, asker, { latest: { asked, reply: decision.reply }, picture, state: next, fallback }));
    const content = decision.refused || [COULDNT_READ, NOT_LINKED_ASK].includes(decision.reply) ? "confused" : "rocket";
    await receipt(content);
    ctx.log(`kane: #${ctx.number} comment ${comment.id} → ${decision.action} (${content}) in ${ctx.now() - started} ms`);
    return true;
  } catch (e) {
    // An error is a final result too, unless writing the result is what failed, the state
    // wasn't read (posting would replace it with an empty one) or it was a word-rules thanks.
    if (phase === "working" && stateRead && !thanks) {
      try {
        // FAILED is not a turn: the model never sees it, and it pushes no real turn out of the cap.
        // a conversation turn that started a new conversation keeps it, even when its work failed
        const state = answeredUpto(e?.conversation ? { ...prev, ...e.conversation } : prev, comment.created_at);
        // kane's own words for what stopped it (a PipelineError) are shown; anything else stays in the log
        const reply = e instanceof PipelineError ? e.message : FAILED;
        await postResult(ctx, working, resultBody(ctx, asker, { latest: { asked, reply }, picture: null, state }));
      } catch (e2) {
        ctx.log(`kane: #${ctx.number} couldn't post the error result for comment ${comment.id}: ${e2.message}`);
      }
    }
    try {
      await receipt("confused");
    } catch {}
    // a PipelineError is a handled outcome: its words are the posted result and the tests check
    // carries the failure, so the job itself stays green
    if (e instanceof PipelineError && phase === "working" && stateRead && !thanks) {
      ctx.log(`kane: #${ctx.number} comment ${comment.id} → ${e.message}`);
      return true;
    }
    throw e;
  }
}

/**
 * The sweep's lower bound: kane's answered_upto (the newest comment it has handled), read
 * before this run answers anything, else the trigger's time. NaN when neither parses.
 */
async function sweepBound(ctx, trigger) {
  const found = readState(await ctx.github.listComments(ctx.number), ctx.botLogin);
  return Date.parse(found?.state.answered_upto ?? trigger.created_at);
}

/**
 * Mention comments (conversation and review-line) at or after `bound` that no run has
 * answered: GitHub keeps one waiting run per PR, so the runs for some comments never start.
 * At most MAX_SWEEP, oldest first; one comment's failure is logged and the rest still go.
 */
async function sweep(ctx, trigger, triggerKind, bound) {
  if (Number.isNaN(bound)) return;
  const issue = await ctx.github.listComments(ctx.number);
  let review = [];
  try {
    review = await ctx.github.listReviewComments(ctx.number);
  } catch (e) {
    ctx.log(`kane: #${ctx.number} sweep couldn't list review comments: ${e.message}`);
  }
  const items = [...issue.map((c) => ({ c, kind: "issue" })), ...review.map((c) => ({ c, kind: "review" }))]
    .filter(({ c, kind }) => !(kind === triggerKind && c.id === trigger.id) && !ctx.isKane(c.user) && Date.parse(c.created_at) >= bound)
    .map((x) => ({ ...x, words: extractMention(x.c.body, ctx.mention) }))
    .filter(({ words }) => words !== null)
    .sort((a, b) => Date.parse(a.c.created_at) - Date.parse(b.c.created_at));
  let handled = 0;
  for (const { c, kind, words } of items) {
    if (handled >= MAX_SWEEP) break;
    const target = kind === "review" ? { comment: c, kind, event: "review_comment", line: lineOf(c), words } : { comment: c, kind, event: "comment", line: null, words };
    try {
      if (await answerComment(ctx, target)) handled++;
    } catch (e) {
      handled++;
      ctx.log(`kane: #${ctx.number} sweep of ${kind} comment ${c.id} failed: ${e.message}`);
    }
  }
}

/**
 * Handles one issue_comment / pull_request_review_comment event, or a pull_request event for a new one.
 * env: GITHUB_EVENT_NAME, KANE_CONVERSATION_URL, LT_USERNAME, LT_ACCESS_KEY, KANE_LT_TOKEN, KANE_MENTION, KANE_BOT_LOGIN.
 * deps: {github, conversation (a client; default from env), now, log, notifyOnResult (default NOTIFY_ON_RESULT)}.
 */
export async function run(event, env, deps) {
  const { github, now = Date.now, log = () => {}, notifyOnResult = NOTIFY_ON_RESULT } = deps;
  const opened = env.GITHUB_EVENT_NAME === "pull_request" ? event?.pull_request : null;
  const comment = opened ? { id: opened.number, user: opened.user, author_association: opened.author_association, created_at: opened.created_at } : event?.comment;
  const botLogin = env.KANE_BOT_LOGIN?.trim() || KANE_LOGIN;
  const isKane = (user) => isBot(user) || user?.login === botLogin;
  if (!comment || isKane(comment.user) || isKane(event.sender)) return;

  const review = env.GITHUB_EVENT_NAME === "pull_request_review_comment";
  const number = review || opened ? event.pull_request?.number : event.issue?.number;
  if (number == null) return;
  const mention = mentionOf(env);
  const ctx = {
    github,
    pipeline: makePipeline(env, deps),
    appTimeoutMs: deps.appTimeoutMs,
    processList: deps.processList,
    overlapPollMs: deps.overlapPollMs,
    overlapTimeoutMs: deps.overlapTimeoutMs,
    onTestrunStart: deps.onTestrunStart,
    now,
    log,
    mention,
    number,
    botLogin,
    notify: notifyOnResult,
    isKane,
    isPR: review || Boolean(opened ?? event.issue?.pull_request),
    repo: env.GITHUB_REPOSITORY ?? "",
    conversation: deps.conversation !== undefined ? deps.conversation : conversationClient(env, { refresher: deps.refresher }),
    // The default branch's link file (never the PR's own copy), else the project the exchange named. A file
    // that is there but can't be read is not replaced: the conversation could be about the wrong project.
    projectLink: memo(async () => {
      try {
        const file = await github.getDefaultBranchFile(PROJECT_FILE);
        return file === null ? linkedOnPage(env.KANE_PROJECT) : projectOf(file);
      } catch {
        return null;
      }
    }),
    // Best effort: GitHub refuses big diffs (406), and the turn can still answer without one.
    diff: memo(() => github.getDiff(number).catch((e) => `[diff unavailable: ${e?.status ?? "error"}]`)),
    prContext: memo(async () => {
      const pull = await github.getPull(number);
      try {
        return { pull, config: parseConfig(await github.getDefaultBranchFile(CONFIG_PATH)), configError: null };
      } catch (e) {
        if (!(e instanceof ConfigError)) throw e;
        return { pull, config: null, configError: e.message };
      }
    }),
  };

  if (opened) {
    // after a check a comment has a job of its own waiting; a run with nothing to do may have replaced that job
    if (!(await answerOpened(ctx, comment))) await sweep(ctx, comment, "pull", await sweepBound(ctx, comment));
    return;
  }

  const kind = review ? "review" : "issue";
  // Read before this run answers anything, so answering the trigger can't raise the bound past older misses.
  const bound = ctx.isPR ? await sweepBound(ctx, comment) : NaN;
  const words = extractMention(comment.body, mention);
  if (words !== null) {
    await answerComment(ctx, {
      comment,
      kind,
      event: review ? "review_comment" : "comment",
      line: review ? lineOf(comment) : null,
      words,
    });
  }
  if (ctx.isPR) await sweep(ctx, comment, kind, bound);
}

/**
 * Checks a new pull request without a comment, once: kane's reaction on the pull request marks it as done.
 * Nobody asked, so what would refuse a comment is only logged. False when it checked nothing.
 */
async function answerOpened(ctx, comment) {
  const { pull, config, configError } = await ctx.prContext();
  const fork = pull.head?.repo?.full_name !== pull.base?.repo?.full_name;
  const skip = pull.draft ? "it is a draft" : fork ? "it comes from a fork" : configError ?? ((await accessFor(ctx, comment, config))?.includes("run") ? null : "its author may not run tests here");
  if (skip) {
    ctx.log(`::notice::kane didn't check the new pull request: ${skip}`);
    return false;
  }
  const checked = await answerComment(ctx, { comment, kind: "pull", line: null, words: OPENED_ASK, asked: OPENED });
  if (!checked) ctx.log(`kane: #${ctx.number} was already checked when it opened; comment ${ctx.mention} to check it again`);
  return checked;
}

/** Where the run step leaves a deferred result for the report step. */
const pendingFile = (stateDir) => join(stateDir, PENDING);

/** Said when the report step finds a run that never finished (the job was cancelled or timed out). */
export const STOPPED = "the run was stopped before it finished (the job was cancelled or timed out), so there's no result. Ask again to rerun it.";

/**
 * The always-step after the run step: stops the PR's app (and whatever holds its port) and
 * removes kane-cli's per-job HOME (its saved login) and the app's HOME.
 */
export async function stopPhase(env, deps = {}) {
  const p = makePipeline({ ...env, KANE_PIPELINE: "true" }, deps);
  await stopApp(join(p.stateDir, "app.pid"));
  const homes = homesOf(env, p.stateDir);
  rmSync(homes.kane, { recursive: true, force: true });
  rmSync(homes.app, { recursive: true, force: true });
}

/** The final state for a deferred result: the newest state on the PR (a sweep may have added turns) plus this run. */
function finalState(newest, pend) {
  return {
    ...answeredUpto(addTurns(newest, pend.association, pend.asked, pend.reply), pend.createdAt),
    head_sha: pend.head,
    run_sha: pend.head,
    last_action: pend.lastAction,
    pending_question: null,
    picture: pend.picture,
    impacted: pend.impacted,
    results: pend.results,
  };
}

/**
 * The report step (after the workflow uploaded the pack): posts the deferred result with the
 * evidence link, then completes `kane-cli / tests` and, when a policy was applied, creates
 * `kane-cli / policy`. A failing policy fails only that check, never this step.
 * env: KANE_STATE_DIR, KANE_ARTIFACT_ID, GITHUB_REPOSITORY, GITHUB_STEP_SUMMARY.
 */
export async function report(env, deps) {
  const { github, log = () => {} } = deps;
  const p = makePipeline({ ...env, KANE_PIPELINE: "true" }, deps);
  const file = pendingFile(p.stateDir);
  if (!existsSync(file)) {
    log("kane: report: no test run to report");
    return;
  }
  const pend = JSON.parse(readFileSync(file, "utf8"));
  rmSync(file, { force: true });
  const ctx = { github, log, number: pend.number, botLogin: pend.botLogin, notify: pend.notify, mention: pend.mention };
  if (pend.phase === "running") return reportStopped(ctx, pend, deps, env);
  // the name kane.yml gives the upload: kane-evidence-<run id>-<attempt>
  const artifactName = env.KANE_ARTIFACT_NAME || (env.GITHUB_RUN_ID ? `kane-evidence-${env.GITHUB_RUN_ID}-${env.GITHUB_RUN_ATTEMPT || 1}` : null);
  const evidence = { path: pend.evidencePath, repo: env.GITHUB_REPOSITORY ?? "", artifactId: env.KANE_ARTIFACT_ID || null, artifactName, viewerUrl: null };
  const repo = env.GITHUB_REPOSITORY ?? "";
  const runUrl = env.GITHUB_RUN_ID ? `${env.GITHUB_SERVER_URL || "https://github.com"}/${repo}/actions/runs/${env.GITHUB_RUN_ID}` : repo ? `https://github.com/${repo}/actions` : null;
  const render = () =>
    (pend.zero ? renderZero : renderRunReport)({
      zero: pend.zero,
      rows: pend.rows, results: pend.results, ran: true, mention: pend.mention, evidence, policy: pend.policy, verdict: pend.verdict,
      policyDoc: pend.policyDoc, runError: pend.runError, files: pend.files ?? [], fileless: pend.fileless ?? 0, sha: pend.headTested ?? pend.head,
      durationS: pend.durationS, runUrl, repo, defaultBranch: pend.defaultBranch || "main", runId: env.GITHUB_RUN_ID || null,
    });
  let md = render();
  const members = new Map((pend.results ?? []).map((r) => [r.test, { status: r.verdict }]));
  const title = String(pend.picture ?? "").replace(/^for \S+ · /, "");

  // a run the conversation started: its end goes to the conversation, and the turn that starts is the answer
  if (pend.conversation !== undefined) {
    const links = { ...(evidence.artifactId && evidence.repo ? { evidence: evidenceLink(evidence.repo, evidence.artifactId) } : {}), ...(runUrl ? { job: runUrl } : {}) };
    const answered = await reportToConversation(env, deps, p, pend, links);
    // without the task's turn, the pre-run acknowledgement ("running them…") would be stale: say what ran
    pend.reply = answered?.answer ?? (pend.zero ? zeroSentence(pend.zero) : null) ?? ranSentence({ results: pend.results, rows: pend.rows, impacted: pend.impacted }, pend.headTested ?? pend.head);
    pend.blocks = answered?.blocks ?? [];
  }

  let failure = null;
  let posted = null;
  let bodyOf = null;
  try {
    const found = readState(await github.listComments(pend.number), pend.botLogin);
    const state = finalState(found?.state ?? emptyState(pend.head), pend);
    const working = pend.workingId ? { id: pend.workingId } : null;
    bodyOf = (report) => resultBody(ctx, pend.asker, { latest: { asked: pend.asked, reply: pend.reply, blocks: pend.blocks }, picture: pend.picture, state, fallback: pend.fallback, report, verdict: pend.zero ? zeroAlert(pend.zero) : verdictAlert({ rows: pend.rows, results: pend.results, policy: pend.policy, verdict: pend.verdict, policyDoc: pend.policyDoc }) });
    posted = await postResult(ctx, working, bodyOf(md));
    await github.addReaction(pend.kind, pend.commentId, pend.runError ? "confused" : "rocket");
    if (pend.eyes != null) await github.deleteReaction(pend.kind, pend.commentId, pend.eyes).catch(() => {});
  } catch (e) {
    failure = e;
  }
  // the result is already posted: the viewer link is added by an edit, and a failure leaves the comment as it is
  if (posted?.id != null && pend.evidencePath && existsSync(pend.evidencePath)) {
    try {
      evidence.viewerUrl = await (deps.publishViewer ?? publishViewer)({
        github, number: pend.number, headSha: pend.headTested ?? pend.head, packPath: pend.evidencePath,
        runId: env.GITHUB_RUN_ID, runAttempt: env.GITHUB_RUN_ATTEMPT, server: env.GITHUB_SERVER_URL, log,
      });
      if (evidence.viewerUrl) {
        md = render();
        await github.updateComment(posted.id, bodyOf(md));
      }
    } catch (e) {
      log(`kane: #${pend.number} evidence viewer not published: ${e.message}`);
    }
  }
  // the checks are completed even when the comment couldn't be posted
  if (pend.checkId) {
    await github.updateCheckRun(pend.checkId, { status: "completed", conclusion: pend.zero ? zeroConclusion(pend.zero) : testsConclusion({ members, error: pend.runError }), output: { title: title || "kane-cli tests", summary: md } });
  }
  // only a real verdict gets a check: a missing one must never turn the required check red or green
  const applied = hasVerdict(pend.policy, pend.verdict, pend.policyDoc);
  if (applied) {
    await github.createCheckRun({ name: POLICY_CHECK, head_sha: pend.headTested, status: "completed", conclusion: policyConclusion(pend.verdict), output: { title: policyLine(pend.policy, pend.verdict), summary: md } });
  }
  if (env.GITHUB_STEP_SUMMARY) {
    try {
      appendFileSync(env.GITHUB_STEP_SUMMARY, `## kane-cli · PR #${pend.number}\n\n${pend.picture ?? ""}\n\n${md}\n`);
    } catch {}
  }
  log(`kane: #${pend.number} reported the run (${TESTS_CHECK}${applied ? `, ${POLICY_CHECK}` : ""})`);
  if (failure) throw failure;
}

/**
 * Sends a finished run's end to the PR's conversation and reads the turn that starts: kane's answer about
 * the results. Null when there is no client, the end wasn't taken, or no turn came back; the result is then
 * posted with the run's own sentence. The turn may read the PR and the results; it can't start a run here.
 */
async function reportToConversation(env, deps, p, pend, links) {
  const { github, log = () => {} } = deps;
  const client = deps.conversation !== undefined ? deps.conversation : conversationClient(env, { refresher: deps.refresher });
  const c = pend.conversation;
  if (!client || !c?.task_id) return null;
  p.deferred = true;
  const ctx = {
    github, log, now: deps.now ?? Date.now, number: pend.number, repo: env.GITHUB_REPOSITORY ?? "", pipeline: p, conversation: client,
    diff: memo(() => github.getDiff(pend.number).catch((e) => `[diff unavailable: ${e?.status ?? "error"}]`)),
  };
  const reporter = taskReporter(ctx, client, c.conversation_id, c.task_id, c.seq ?? 0);
  const ended = await finishTask(ctx, reporter, runFinished({ results: pend.results ?? [], runError: pend.runError, policy: pend.policy, verdict: pend.verdict, links, sha: pend.headTested ?? pend.head }), deps.queuedWait ?? {});
  const next = ended?.turn;
  if (!next?.turn) return null;
  const pull = await github.getPull(pend.number).catch(() => ({ number: pend.number, head: { sha: pend.head }, base: {} }));
  const state = { ...emptyState(pend.head), run_sha: pend.headTested ?? pend.head, impacted: pend.impacted ?? [], results: pend.results ?? [] };
  const tools = makeTools({
    ctx, pull, config: { policies: [], access: { run: [] } }, may: ["ask"], state, projectLinked: true, queue: [],
    closed: "this run's result is being posted; start another run from a new comment",
  });
  return followTurn(ctx, next.conversation_id ?? c.conversation_id, next.turn, tools);
}

/** The report for a run that never finished: the check is cancelled and the asker is told, through the normal result path. */
async function reportStopped(ctx, pend, deps = {}, env = {}) {
  const { github } = ctx;
  if (pend.conversation?.task_id) {
    const client = deps.conversation !== undefined ? deps.conversation : conversationClient(env, { refresher: deps.refresher });
    if (client) {
      const c = pend.conversation;
      await taskReporter({ ...ctx, now: deps.now ?? Date.now }, client, c.conversation_id, c.task_id, c.seq ?? 0)
        .send("finished", { status: "cancelled", summary: "the run was stopped before it finished", reason: "the job was cancelled or timed out" });
    }
  }
  let failure = null;
  try {
    const found = readState(await github.listComments(pend.number), pend.botLogin);
    const newest = found?.state ?? emptyState(pend.head);
    const state = { ...answeredUpto(addTurns(newest, pend.association, pend.asked, STOPPED), pend.createdAt), head_sha: pend.head, pending_question: null };
    const working = pend.workingId ? { id: pend.workingId } : null;
    await postResult(ctx, working, resultBody(ctx, pend.asker, { latest: { asked: pend.asked, reply: STOPPED }, picture: null, state, fallback: pend.fallback }));
    await github.addReaction(pend.kind, pend.commentId, "confused");
    if (pend.eyes != null) await github.deleteReaction(pend.kind, pend.commentId, pend.eyes).catch(() => {});
  } catch (e) {
    failure = e;
  }
  if (pend.checkId) await github.updateCheckRun(pend.checkId, { status: "completed", conclusion: "cancelled", output: { title: "the run was stopped before it finished", summary: STOPPED } });
  ctx.log(`kane: #${pend.number} the run was stopped before it finished; check cancelled`);
  if (failure) throw failure;
}

/**
 * The env, GitHub client and token refresher a phase runs with. auth: oidc trades the job's OIDC token
 * for both tokens, and the refresher re-exchanges them before GitHub requests and kane-cli calls once
 * they are near expiry. secrets mode never refreshes.
 */
export async function setup(env, { exchange = exchangeTokens, now = Date.now, log = () => {} } = {}) {
  // the always-step only stops the app; it needs no tokens
  if (env.KANE_AUTH !== "oidc" || env.KANE_PHASE === "stop-app") {
    return { env, github: new GitHub(env.GITHUB_TOKEN, env.GITHUB_REPOSITORY, env.GITHUB_API_URL || undefined), refresher: NO_REFRESH };
  }
  let tokens;
  try {
    tokens = await exchange(env);
  } catch (e) {
    // a new pull request kane can't sign in for (it changes kane.yml, the App was disconnected) isn't a failed job: nobody asked
    const told = await postSignInFailure(env, e, log);
    throw Object.assign(e, { unasked: !told && env.GITHUB_EVENT_NAME === "pull_request" });
  }
  const refresher = makeRefresher({ env, tokens, exchange, now, log });
  const github = new GitHub(tokens.githubToken, env.GITHUB_REPOSITORY, env.GITHUB_API_URL || undefined, { beforeRequest: () => refresher.ensure() });
  refresher.onRefresh((t) => {
    github.token = t.githubToken;
  });
  return { env: withTokens(env, tokens), github, refresher };
}

/**
 * Who is waiting on this step: the run step's mention, or in the report step the run it would report.
 * The run step leaves that only after its own sign-in worked, so one failure gets one comment.
 */
async function signInWaiter(env) {
  if (env.KANE_PHASE === "report") {
    const file = pendingFile(makePipeline({ ...env, KANE_PIPELINE: "true" }).stateDir);
    if (!existsSync(file)) return null;
    const pend = JSON.parse(readFileSync(file, "utf8"));
    return { number: pend.number, asker: pend.asker };
  }
  const event = JSON.parse(await readFile(env.GITHUB_EVENT_PATH, "utf8"));
  const comment = event?.comment;
  if (!comment || isBot(comment.user) || isBot(event.sender) || extractMention(comment.body, mentionOf(env)) === null) return null;
  const number = env.GITHUB_EVENT_NAME === "pull_request_review_comment" ? event.pull_request?.number : event.issue?.number;
  return number == null ? null : { number, asker: comment.user?.login };
}

/** The sign-in failure, posted with the workflow's own token (the App token never came); a failed post only warns. False when nobody waits for it. */
async function postSignInFailure(env, error, log) {
  try {
    const waiter = await signInWaiter(env);
    if (!waiter) return false;
    const runUrl = env.GITHUB_RUN_ID ? `${env.GITHUB_SERVER_URL || "https://github.com"}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}` : null;
    const body = [
      `${waiter.asker ? `@${waiter.asker} ` : ""}kane-cli couldn't sign in: ${signInProblem(error)}`,
      ...(runUrl ? ["", `Details are in the [workflow run](${runUrl}).`] : []),
    ].join("\n");
    await new GitHub(env.GITHUB_TOKEN, env.GITHUB_REPOSITORY, env.GITHUB_API_URL || undefined).createComment(waiter.number, body);
  } catch (e) {
    log(`::warning::kane-cli couldn't post the sign-in failure on the PR (the workflow token needs issues: write): ${e.message}`);
  }
  return true;
}

async function main() {
  const log = (m) => console.log(m);
  // the note on a new PR needs only the GitHub token: no sign-in, so a fork's PR doesn't fail on secrets
  if (process.env.KANE_PHASE === "intro") {
    const env = process.env;
    const github = new GitHub(env.GITHUB_TOKEN, env.GITHUB_REPOSITORY, env.GITHUB_API_URL || undefined);
    return intro(JSON.parse(await readFile(env.GITHUB_EVENT_PATH, "utf8")), env, { github, log });
  }
  // only the workflow's own token may upload a picture: the App's can't
  if (process.env.KANE_PHASE === "pictures") {
    const env = process.env;
    const github = new GitHub(env.GITHUB_TOKEN, env.GITHUB_REPOSITORY, env.GITHUB_API_URL || undefined);
    return addPictures(JSON.parse(await readFile(env.GITHUB_EVENT_PATH, "utf8")), env, { github, log });
  }
  const { env, github, refresher } = await setup(process.env, { log });
  const deps = { github, refresher, now: Date.now, log };
  if (env.KANE_PHASE === "report") return report(env, deps);
  // the always-step's safety net: stop the PR's app if a crash left it running
  if (env.KANE_PHASE === "stop-app") return stopPhase(env, deps);
  const event = JSON.parse(await readFile(env.GITHUB_EVENT_PATH, "utf8"));
  await run(event, env, deps);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    if (e.unasked) return console.log(`::warning::kane didn't check the new pull request: ${signInProblem(e)}`);
    console.error(`::error::${e.message}`);
    process.exitCode = 1;
  });
}
