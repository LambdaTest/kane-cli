// The conversation client against a local HTTP server that speaks the API: SSE turns, tool calls and
// their results, a dropped stream, the pack upload on CLIENT_PACK_UNKNOWN, a lost turn, task events.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { ConversationClient, ConversationError, clipResult } from "../src/conversation/client.mjs";
import { readSse } from "../src/conversation/sse.mjs";

const PACK = { hash: "sha256:abc", body: '{"format":1}' };

/** A server whose routes are given per test; it records every request. */
async function server(routes) {
  const seen = [];
  const srv = createServer(async (req, res) => {
    let body = "";
    for await (const c of req) body += c;
    const r = { method: req.method, url: req.url, headers: req.headers, body: body ? (req.method !== "PUT" && req.headers["content-type"]?.includes("json") ? JSON.parse(body) : body) : null };
    seen.push(r);
    const h = routes[`${req.method} ${req.url.split("?")[0]}`];
    if (!h) {
      res.writeHead(404, { "content-type": "application/json" }).end(JSON.stringify({ error: { code: "NOT_FOUND", message: "no route" } }));
      return;
    }
    await h(r, res, seen);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${srv.address().port}/v1`;
  return { base, seen, close: () => new Promise((ok) => srv.close(ok)) };
}

const sse = (res, events, { end = true } = {}) => {
  res.writeHead(200, { "content-type": "text/event-stream" });
  for (const [id, event, data] of events) res.write(`id: ${id}\nevent: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  if (end) res.end();
};

const client = (base, extra = {}) =>
  new ConversationClient({ baseUrl: base, client: "kane-cli-pr/test", pack: PACK, authorization: async () => "Bearer t", backoffMs: () => 1, ...extra });

const json = (res, status, body) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));

test("a turn: the body carries the pack, a tool call is answered and posted back, the done event resolves", async () => {
  const s = await server({
    "POST /v1/conversation": (r, res) =>
      sse(res, [
        ["1.1-1", "conversation", { conversation_id: "c1", turn: 1, attempt: 1, new: true, contract: 1 }],
        ["1.1-2", "client_tool_call", { id: "call_a", name: "gh_results", version: 1, args: {}, deadline: "" }],
        ["1.1-3", "done", { turn: 1, attempt: 1, outcome: "complete", answer: "All green." }],
      ]),
    "POST /v1/conversation/c1/turns/1/client-results": (r, res) => json(res, 202, {}),
  });
  const calls = [];
  const done = await client(s.base).runTurn(
    { client_turn_id: "gh-issue-1", surface: "github", context: { project_id: "p" }, client: { time_zone: "UTC" }, message: { text: "hi" } },
    { onClientTool: async (call, at) => (calls.push([call.name, at]), { status: "ok", summary: "x".repeat(400) }) },
  );
  await s.close();
  assert.equal(done.answer, "All green.");
  assert.equal(done.conversation_id, "c1");
  assert.deepEqual(calls, [["gh_results", { conversationId: "c1", turn: 1, attempt: 1 }]]);
  const [turn, result] = s.seen;
  assert.equal(turn.body.client.pack, PACK.hash);
  assert.equal(turn.headers.authorization, "Bearer t");
  assert.equal(turn.headers["x-conversation-contract"], "1");
  assert.equal(turn.headers["x-client"], "kane-cli-pr/test");
  assert.equal(turn.headers.accept, "text/event-stream");
  assert.deepEqual({ ...result.body, result: { ...result.body.result, summary: result.body.result.summary.length } }, { attempt: 1, call_id: "call_a", result: { status: "ok", summary: 300 } });
});

test("a dropped stream reconnects after the last event it saw, and a tool call is never answered twice", async () => {
  let answered = 0;
  const s = await server({
    "POST /v1/conversation": (r, res) =>
      sse(res, [
        ["1.1-1", "conversation", { conversation_id: "c1", turn: 1, attempt: 1 }],
        ["1.1-2", "client_tool_call", { id: "call_a", name: "gh_results", args: {} }],
      ]),
    "GET /v1/conversation/c1/turns/1/events": (r, res) =>
      sse(res, [
        ["1.1-2", "client_tool_call", { id: "call_a", name: "gh_results", args: {} }],
        ["1.1-3", "done", { turn: 1, attempt: 1, outcome: "complete", answer: "ok" }],
      ]),
    "POST /v1/conversation/c1/turns/1/client-results": (r, res) => json(res, 202, {}),
  });
  const done = await client(s.base).runTurn({ client_turn_id: "t" }, { onClientTool: async () => (answered++, { status: "ok", summary: "s" }) });
  await s.close();
  assert.equal(done.answer, "ok");
  assert.equal(answered, 1);
  const reconnect = s.seen.find((r) => r.method === "GET");
  assert.equal(reconnect.headers["last-event-id"], "1.1-2");
});

test("CLIENT_PACK_UNKNOWN: the pack's exact bytes are PUT once, then the same turn is sent again", async () => {
  let n = 0;
  const s = await server({
    "POST /v1/conversation": (r, res) =>
      n++ === 0
        ? json(res, 409, { error: { code: "CLIENT_PACK_UNKNOWN", message: "send the pack", retryable: true } })
        : sse(res, [["1.1-1", "conversation", { conversation_id: "c1", turn: 1, attempt: 1 }], ["1.1-2", "done", { outcome: "complete", answer: "hi" }]]),
    "PUT /v1/conversation/packs/sha256%3Aabc": (r, res) => res.writeHead(204).end(),
  });
  const done = await client(s.base).runTurn({ client_turn_id: "t" }, { onClientTool: async () => ({}) });
  await s.close();
  assert.equal(done.answer, "hi");
  assert.deepEqual(s.seen.map((r) => r.method), ["POST", "PUT", "POST"]);
  assert.equal(s.seen[1].body, PACK.body, "the bytes as built, never re-serialised");
  assert.equal(s.seen[0].body.client_turn_id, s.seen[2].body.client_turn_id);
});

test("a refusal is a ConversationError with the controller's code; an unlisted pack is not retried", async () => {
  const s = await server({ "POST /v1/conversation": (r, res) => json(res, 422, { error: { code: "CLIENT_PACK_NOT_LISTED", message: "not listed" } }) });
  await assert.rejects(client(s.base).runTurn({ client_turn_id: "t" }, { onClientTool: async () => ({}) }), (e) => e instanceof ConversationError && e.code === "CLIENT_PACK_NOT_LISTED" && e.status === 422);
  await s.close();
  assert.equal(s.seen.length, 1);
});

test("TURN_LOST: the same client_turn_id is sent again and its new attempt is read", async () => {
  let n = 0;
  const s = await server({
    "POST /v1/conversation": (r, res) =>
      n++ === 0
        ? sse(res, [["1.1-1", "conversation", { conversation_id: "c1", turn: 1, attempt: 1 }], ["1.1-2", "error", { code: "TURN_LOST", message: "lost", retryable: true }]])
        : sse(res, [["1.2-1", "conversation", { conversation_id: "c1", turn: 1, attempt: 2 }], ["1.2-2", "done", { outcome: "complete", answer: "again" }]]),
  });
  const done = await client(s.base).runTurn({ client_turn_id: "t" }, { onClientTool: async () => ({}) });
  await s.close();
  assert.equal(done.answer, "again");
  assert.equal(s.seen[1].body.conversation_id, "c1");
  assert.equal(s.seen[1].body.client_turn_id, "t");
});

test("followTurn reads a task-end turn from its first event; task routes post JSON and read the answer", async () => {
  const s = await server({
    "GET /v1/conversation/c1/turns/4/events": (r, res) => sse(res, [["4.1-1", "conversation", { conversation_id: "c1", turn: 4, attempt: 1 }], ["4.1-2", "done", { outcome: "complete", answer: "Done." }]]),
    "POST /v1/conversation/c1/tasks": (r, res) => json(res, 201, { task_id: "k_1", created: true }),
    "POST /v1/conversation/c1/tasks/k_1/events": (r, res) => json(res, 200, { stored: 1, duplicates: 0, last_seq: 1, state: "finished", turn: { conversation_id: "c1", turn: 4, attempt: 1 }, turn_queued: false }),
  });
  const c = client(s.base);
  assert.equal((await c.followTurn("c1", 4, { onClientTool: async () => ({}) })).answer, "Done.");
  assert.deepEqual(await c.registerTask("c1", { client_task_id: "x", kind: "testrun_run", ref: "1.call_a", display: "Run" }), { task_id: "k_1", created: true });
  const ended = await c.postTaskEvents("c1", "k_1", [{ seq: 1, type: "finished", at: "2026-12-18T00:00:00Z", data: { status: "passed" } }]);
  await s.close();
  assert.equal(ended.turn.turn, 4);
  assert.equal(s.seen[0].headers["last-event-id"], undefined, "from the first event");
  assert.deepEqual(s.seen[2].body.events[0].data, { status: "passed" });
});

test("a request that gets no answer in time is a retryable TIMEOUT; nothing hangs", async () => {
  const s = await server({ "POST /v1/conversation/c1/tasks": () => {} });
  await assert.rejects(client(s.base, { requestTimeoutMs: 50, maxReconnects: 1 }).registerTask("c1", {}), (e) => e.code === "TIMEOUT" && e.retryable);
  s.close();
});

test("clipResult: a summary over 300 characters is cut, data over 64 KB becomes an error", () => {
  assert.equal(clipResult({ status: "ok", summary: "y".repeat(500) }).summary.length, 300);
  assert.equal(clipResult({ status: "ok", summary: "s", data: { t: "z".repeat(70_000) } }).status, "error");
});

test("readSse: comments are skipped, multi-line data joins, CRLF works, non-object data is dropped", async () => {
  const text = ': keep-alive\r\nid: 1\r\nevent: text\r\ndata: {"a":\r\ndata: 1}\r\n\r\nevent: x\ndata: [1]\n\nid: 2\nevent: done\ndata: {"b":2}\n\n';
  const out = [];
  for await (const e of readSse([Buffer.from(text.slice(0, 17)), Buffer.from(text.slice(17))])) out.push(e);
  assert.deepEqual(out, [
    { id: "1", event: "text", data: { a: 1 } },
    { id: "2", event: "done", data: { b: 2 } },
  ]);
});
