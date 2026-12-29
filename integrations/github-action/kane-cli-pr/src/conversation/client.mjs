// The conversation API's client: one turn over SSE (reconnecting by Last-Event-ID, resending a lost turn
// with the same client_turn_id), the answers to the tools a turn asks the action for, and the task routes.
// It never logs a request or response body.
import { readSse } from "./sse.mjs";

export const CONTRACT = 1;
export const SURFACE = "github";

export class ConversationError extends Error {
  constructor(status, code, message, retryable = false) {
    super(message);
    this.name = "ConversationError";
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

/** A failure that may pass: no answer, a 5xx, or one the controller says to retry. Never a cancel. */
export function passing(e) {
  if (!(e instanceof ConversationError) || e.code === "CANCELLED") return false;
  return e.status === 0 || e.status >= 500 || e.retryable;
}

/** The limits on a tool's answer: summary up to 300 characters, data up to 64 KB. */
export function clipResult(r) {
  const summary = String(r.summary ?? "");
  const out = { ...r, summary: summary.length > 300 ? `${summary.slice(0, 297)}...` : summary };
  if (out.data !== undefined && JSON.stringify(out.data).length > 64 * 1024) {
    return { status: "error", summary: "the result was too large to send; ask for a smaller part" };
  }
  return out;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * opts: baseUrl (ending in /v1), authorization() (the header's current value, awaited before every request),
 * client (X-Client), pack {hash, body}, fetchImpl, requestTimeoutMs (a plain request), turnTimeoutMs (one turn's
 * stream, reconnects included), maxReconnects, backoffMs(attempt).
 */
export class ConversationClient {
  constructor(opts) {
    this.opts = opts;
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.requestTimeout = opts.requestTimeoutMs ?? 20_000;
    this.turnTimeout = opts.turnTimeoutMs ?? 8 * 60_000;
    this.maxReconnects = opts.maxReconnects ?? 5;
    this.backoff = opts.backoffMs ?? ((a) => Math.min(8000, 500 * 2 ** (a - 1)));
  }

  async headers(extra = {}) {
    return {
      Authorization: await this.opts.authorization(),
      "X-Conversation-Contract": String(CONTRACT),
      "X-Client": this.opts.client,
      ...extra,
    };
  }

  url(path) {
    return `${this.opts.baseUrl.replace(/\/+$/, "")}/conversation${path}`;
  }

  /**
   * Runs one turn to its end. handlers: onConversation({conversation_id, turn, attempt}), onEvent(ev),
   * onClientTool(call, {conversationId, turn, attempt}) → a tool result. Resolves the done event with its
   * conversation_id; throws ConversationError.
   */
  async runTurn(body, handlers) {
    const deadline = AbortSignal.timeout(this.turnTimeout);
    const send = (conv) => this.postTurn({ ...body, ...(conv ? { conversation_id: conv } : {}) }, deadline);
    return this.readTurn(await send(body.conversation_id), { conversationId: body.conversation_id ?? "", turn: 0 }, send, handlers, deadline);
  }

  /** Follows a turn that already runs or ran (a task's end started it): its events from the first, to its end. */
  async followTurn(conversationId, turn, handlers) {
    const deadline = AbortSignal.timeout(this.turnTimeout);
    return this.readTurn(await this.reconnect(conversationId, turn, "", deadline), { conversationId, turn }, null, handlers, deadline);
  }

  async readTurn(first, of, resend, handlers, signal) {
    let { conversationId, turn } = of;
    let attempt = 0;
    let lastId = "";
    const answered = new Set();
    let reconnects = 0;
    let retries = 0;
    let res = first;
    for (;;) {
      let ended = null;
      try {
        for await (const ev of readSse(res.body)) {
          if (ev.id) lastId = ev.id;
          handlers.onEvent?.(ev);
          if (ev.event === "conversation") {
            conversationId = ev.data.conversation_id;
            turn = ev.data.turn;
            attempt = ev.data.attempt;
            handlers.onConversation?.(ev.data);
          } else if (ev.event === "client_tool_call") {
            const call = ev.data;
            const key = `${attempt}:${call.id}`;
            if (answered.has(key)) continue;
            answered.add(key);
            let result;
            try {
              result = await handlers.onClientTool(call, { conversationId, turn, attempt });
            } catch (e) {
              result = { status: "error", summary: `the action could not answer: ${e?.message ?? "error"}` };
            }
            const [c, t, a] = [conversationId, turn, attempt];
            await this.retrying(() => this.postClientResult(c, t, a, call.id, result, signal), signal);
          } else if (ev.event === "done") {
            ended = { done: ev.data };
            break;
          } else if (ev.event === "error") {
            ended = { error: ev.data };
            break;
          }
        }
      } catch (e) {
        if (signal.aborted) throw new ConversationError(0, "TURN_TIMEOUT", "the turn took too long", true);
        if (e instanceof ConversationError) throw e;
        // a dropped connection: reconnect below
      }
      if (ended?.done) return { ...ended.done, conversation_id: conversationId };
      if (ended?.error) {
        const err = ended.error;
        if (resend && err.code === "TURN_LOST" && err.retryable && retries < 2) {
          retries++;
          res = await resend(conversationId);
          continue;
        }
        throw new ConversationError(0, err.code ?? "ERROR", err.message ?? "the turn failed", Boolean(err.retryable));
      }
      if (!conversationId || !turn) throw new ConversationError(0, "STREAM_CLOSED", "the controller closed the stream before the turn started", true);
      for (;;) {
        if (++reconnects > this.maxReconnects) throw new ConversationError(0, "STREAM_LOST", "lost the turn's stream and could not reconnect", true);
        await sleep(this.backoff(reconnects));
        try {
          res = await this.reconnect(conversationId, turn, lastId, signal);
          break;
        } catch (e) {
          if (!passing(e)) throw e;
        }
      }
    }
  }

  async retrying(fn, signal) {
    for (let tries = 1; ; tries++) {
      try {
        return await fn();
      } catch (e) {
        if (signal?.aborted || !passing(e) || tries > this.maxReconnects) throw e;
        await sleep(this.backoff(tries));
      }
    }
  }

  /** Posts a turn with the pack's hash. A pack the controller does not hold yet is sent once, then the turn again. */
  async postTurn(body, signal) {
    const send = async () =>
      this.call(this.url(""), {
        method: "POST",
        headers: await this.headers({ "Content-Type": "application/json", Accept: "text/event-stream" }),
        body: JSON.stringify({ ...body, client: { ...body.client, pack: this.opts.pack.hash } }),
        signal,
      });
    let res;
    try {
      res = await send();
    } catch (e) {
      if (!(e instanceof ConversationError) || e.code !== "CLIENT_PACK_UNKNOWN") throw e;
      await this.putPack();
      res = await send();
    }
    if (!res.body) throw new ConversationError(res.status, "NO_BODY", "the controller answered with no stream");
    return res;
  }

  /** Sends the pack: its exact bytes, named by their sha256. */
  async putPack() {
    const res = await this.call(this.url(`/packs/${encodeURIComponent(this.opts.pack.hash)}`), {
      method: "PUT",
      headers: await this.headers({ "Content-Type": "application/json" }),
      body: this.opts.pack.body,
      signal: AbortSignal.timeout(this.requestTimeout),
    });
    await res.body?.cancel().catch(() => {});
  }

  async reconnect(conv, turn, lastId, signal) {
    const res = await this.call(this.url(`/${encodeURIComponent(conv)}/turns/${turn}/events`), {
      method: "GET",
      headers: await this.headers({ Accept: "text/event-stream", ...(lastId ? { "Last-Event-ID": lastId } : {}) }),
      signal,
    });
    if (!res.body) throw new ConversationError(res.status, "NO_BODY", "the controller answered with no stream");
    return res;
  }

  /** Answers a tool call. A 409 (no longer pending) is not an error; an answer refused as invalid is replaced by one that says so. */
  async postClientResult(conv, turn, attempt, callId, result, signal) {
    const send = async (r) =>
      this.call(this.url(`/${encodeURIComponent(conv)}/turns/${turn}/client-results`), {
        method: "POST",
        headers: await this.headers({ "Content-Type": "application/json" }),
        body: JSON.stringify({ attempt, call_id: callId, result: clipResult(r) }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(this.requestTimeout)].filter(Boolean)),
      });
    try {
      await (await send(result)).body?.cancel().catch(() => {});
      return "accepted";
    } catch (e) {
      if (e?.status === 409) return "not_pending";
      if (e?.status !== 400 && e?.status !== 413) throw e;
      try {
        await (await send({ status: "error", summary: `the action's answer could not be used: ${e.message}` })).body?.cancel().catch(() => {});
        return "refused";
      } catch (again) {
        if (again?.status === 409) return "not_pending";
        throw again;
      }
    }
  }

  /** Registers a task (idempotent on client_task_id): {task_id, created}. */
  async registerTask(conv, task) {
    return this.json(`/${encodeURIComponent(conv)}/tasks`, "POST", task);
  }

  /** Sends task events (deduped on seq): {stored, duplicates, last_seq, state, turn?}. */
  async postTaskEvents(conv, taskId, events) {
    return this.json(`/${encodeURIComponent(conv)}/tasks/${encodeURIComponent(taskId)}/events`, "POST", { events });
  }

  async json(path, method, body) {
    const res = await this.retrying(async () =>
      this.call(this.url(path), {
        method,
        headers: await this.headers({ "Content-Type": "application/json" }),
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.requestTimeout),
      }),
    );
    const text = await res.text();
    return text ? JSON.parse(text) : {};
  }

  async call(url, init) {
    let res;
    try {
      res = await this.fetchImpl(url, init);
    } catch (e) {
      if (init.signal?.aborted) {
        const timeout = init.signal.reason?.name === "TimeoutError";
        throw new ConversationError(0, timeout ? "TIMEOUT" : "CANCELLED", timeout ? "the controller did not answer in time" : "cancelled", timeout);
      }
      throw new ConversationError(0, "NETWORK", `could not reach the controller (${e?.cause?.code ?? e?.name ?? "error"})`, true);
    }
    if (res.ok) return res;
    const text = await res.text().catch(() => "");
    let err = null;
    try {
      err = JSON.parse(text)?.error ?? null;
    } catch {}
    const code = err?.code ?? (res.status === 404 ? "NOT_FOUND" : res.status === 401 || res.status === 403 ? "UNAUTHORIZED" : `HTTP_${res.status}`);
    throw new ConversationError(res.status, code, String(err?.message ?? `the controller answered ${res.status}`).slice(0, 300), Boolean(err?.retryable));
  }
}
