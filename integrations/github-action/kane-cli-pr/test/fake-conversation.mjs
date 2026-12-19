// A conversation client for tests: each turn is scripted. A turn spec is {tools: [{name, args}], answer,
// outcome?, fail?: code}; its tools are called through the action's handlers in order, and their results
// are kept. A finished task event starts the turn `afterTask(task, data)` returns (null: none).
import { ConversationError } from "../src/conversation/client.mjs";

export const CONV = "c_test";

export class FakeConversation {
  /** script(body, n) → the turn spec for the n-th person's turn (from 1). */
  constructor({ script = () => ({ answer: "ok" }), afterTask = (task, data) => ({ answer: `Task ${task.kind} ${data.status}.` }) } = {}) {
    this.script = script;
    this.afterTask = afterTask;
    this.turns = []; // the turn bodies sent
    this.results = []; // {turn, name, args, result}
    this.tasks = []; // registered
    this.events = []; // {task_id, ...event}
    this.followed = [];
    this.pending = new Map(); // turn → spec
    this.n = 0;
  }

  async play(spec, turn, handlers) {
    if (spec.fail) throw new ConversationError(spec.status ?? 0, spec.fail, `fake ${spec.fail}`, Boolean(spec.retryable));
    handlers.onConversation?.({ conversation_id: CONV, turn, attempt: 1 });
    let i = 0;
    for (const t of spec.tools ?? []) {
      const call = { id: `call_${turn}_${++i}`, name: t.name, version: 1, args: t.args, deadline: "" };
      const result = await handlers.onClientTool(call, { conversationId: CONV, turn, attempt: 1 });
      this.results.push({ turn, name: t.name, args: t.args, result });
    }
    const refused = spec.relay ? this.results.filter((r) => r.turn === turn && r.result.status === "error").at(-1) : null;
    return { turn, attempt: 1, outcome: spec.outcome ?? "complete", answer: refused ? refused.result.summary : spec.answer ?? "", blocks: spec.blocks ?? [], conversation_id: CONV };
  }

  async runTurn(body, handlers) {
    this.turns.push(body);
    const turn = ++this.n;
    const spec = (await this.script(body, this.turns.length)) ?? { answer: "" };
    if (spec.fail && body.conversation_id && spec.restartOnly) return this.play({ ...spec, fail: undefined }, turn, handlers);
    return this.play(spec, turn, handlers);
  }

  async followTurn(conversationId, turn, handlers) {
    this.followed.push(turn);
    const spec = this.pending.get(turn);
    if (!spec) throw new ConversationError(404, "NOT_FOUND", "no such turn");
    return this.play(spec, turn, handlers);
  }

  async registerTask(conv, task) {
    const t = { task_id: `k_${this.tasks.length + 1}`, ...task };
    this.tasks.push(t);
    return { task_id: t.task_id, created: true };
  }

  async postTaskEvents(conv, taskId, events) {
    for (const e of events) this.events.push({ task_id: taskId, ...e });
    const fin = events.find((e) => e.type === "finished");
    if (!fin) return { stored: events.length, duplicates: 0, last_seq: events.at(-1).seq, state: "running" };
    const task = this.tasks.find((t) => t.task_id === taskId);
    const spec = this.afterTask(task, fin.data);
    if (!spec) return { stored: 1, duplicates: 0, last_seq: fin.seq, state: "finished" };
    const turn = ++this.n;
    this.pending.set(turn, spec);
    return { stored: 1, duplicates: 0, last_seq: fin.seq, state: "finished", turn: { conversation_id: conv, turn } };
  }
}

/** A turn spec from an old-style answer ({reply, action, args}): the tool a run or impact request calls. */
export function turnOf(answer) {
  if (!answer) return { fail: "NETWORK", retryable: true };
  const { action, args = {}, reply = "" } = answer;
  const tests = args.tests ?? "impacted";
  if (action === "run") {
    const selection = Array.isArray(tests) ? "ids" : tests === "failed" ? "failed" : "impacted";
    return { tools: [{ name: "gh_run", args: { selection, ids: Array.isArray(tests) ? tests : null, use_case: null, policy: args.policy ?? null } }], answer: reply, relay: true };
  }
  if (action === "impact") return { tools: [{ name: "gh_impact", args: { then_run: true } }], answer: reply, relay: true };
  if (action === "impact_then_run") return { tools: [{ name: "gh_impact", args: { then_run: true } }], answer: reply, relay: true };
  return { answer: reply };
}
