import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetchViewer, viewerPage, publishViewer, viewerArtifactName, VIEWER_ARTIFACT, MAX_VIEWER_BYTES } from "../src/viewer.mjs";

const INDEX = `<!doctype html><html lang="en"><head><meta charset="utf-8"/><link rel="icon" href="/favicon.ico"/><script defer="defer" src="/builds/evidence-1/static/js/main.abc.js"></script><link href="/builds/evidence-1/static/css/main.def.css" rel="stylesheet"></head><body><div id="root"></div></body></html>`;
const JS = `console.log("viewer");var s="</script>";`;
const CSS = `body{color:red}`;

function siteFetch(overrides = {}) {
  const seen = [];
  const files = { "https://evidence.test/": INDEX, "https://evidence.test/builds/evidence-1/static/js/main.abc.js": JS, "https://evidence.test/builds/evidence-1/static/css/main.def.css": CSS, ...overrides };
  const impl = async (url) => {
    seen.push(String(url));
    const text = files[String(url)];
    return { ok: text != null, status: text == null ? 404 : 200, text: async () => text };
  };
  return { impl, seen };
}

test("fetchViewer: the index page plus each script and stylesheet it names, from the viewer's own site", async () => {
  const { impl, seen } = siteFetch();
  const v = await fetchViewer({ base: "https://evidence.test/", fetchImpl: impl });
  assert.equal(v.index, INDEX);
  assert.equal(v.assets.get("/builds/evidence-1/static/js/main.abc.js"), JS);
  assert.equal(v.assets.get("/builds/evidence-1/static/css/main.def.css"), CSS);
  assert.equal(seen.length, 3);
});

test("fetchViewer: a missing asset or a page without a script fails", async () => {
  await assert.rejects(fetchViewer({ base: "https://evidence.test/", fetchImpl: siteFetch({ "https://evidence.test/builds/evidence-1/static/js/main.abc.js": null }).impl }), /answered 404 for \/builds\/evidence-1\/static\/js\/main.abc.js/);
  await assert.rejects(fetchViewer({ base: "https://evidence.test/", fetchImpl: siteFetch({ "https://evidence.test/": "<html><body></body></html>" }).impl }), /no script to inline/);
});

test("viewerPage: one page, no external reference, the pack and the viewer inside a srcdoc frame", async () => {
  const v = await fetchViewer({ base: "https://evidence.test/", fetchImpl: siteFetch().impl });
  const page = viewerPage(v, Buffer.from("PK-pack-bytes"), "exec-1.evidence");
  const frame = /<iframe title="Kane CLI evidence" srcdoc="([^"]*)"><\/iframe>/.exec(page);
  assert.ok(frame, "the viewer runs in a srcdoc frame");
  assert.doesNotMatch(page.replace(frame[0], ""), /<script/, "the outer page has no script");
  const inner = frame[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  assert.ok(inner.includes(Buffer.from("PK-pack-bytes").toString("base64")));
  assert.ok(inner.includes('"exec-1.evidence"'));
  assert.ok(inner.includes(`<style>${CSS}</style>`));
  assert.ok(inner.includes('console.log("viewer");var s="<\\/script>";'), "a closing tag inside the viewer's code can't end its script");
  assert.doesNotMatch(inner, /src="\/builds|href="\/builds|rel="icon"/, "nothing left to fetch");
  assert.ok(inner.indexOf("localStorage") < inner.indexOf('console.log("viewer")'), "the sandbox shim runs before the viewer");
});

test("publishViewer: PUTs the page as embedded_html on the PR and returns the artifact page", async () => {
  const dir = mkdtempSync(join(tmpdir(), "kane-pack-"));
  const packPath = join(dir, "exec-1.evidence");
  writeFileSync(packPath, "PK");
  const v = await fetchViewer({ base: "https://evidence.test/", fetchImpl: siteFetch().impl });
  const calls = [];
  const github = { repo: "octo-org/shop", request: async (method, path, opts) => (calls.push({ method, path, body: opts.body }), { data: { number: 12 } }) };
  const sha = "a".repeat(40);
  const url = await publishViewer({ github, number: 5, headSha: sha, packPath, runId: "987", runAttempt: "2", fetchViewerImpl: async () => v });
  assert.equal(url, "https://github.com/octo-org/shop/pull/5/artifacts/12");
  assert.equal(calls[0].method, "PUT");
  assert.equal(calls[0].path, "/repos/octo-org/shop/pulls/5/artifacts/kane-evidence-viewer-987-2", "one artifact per run");
  assert.equal(calls[0].body.type, "embedded_html");
  assert.equal(calls[0].body.commit_oid, sha);

  calls.length = 0;
  await publishViewer({ github, number: 5, headSha: "a1b2c3", packPath, fetchViewerImpl: async () => v });
  assert.ok(!("commit_oid" in calls[0].body), "a short sha is left out (GitHub refuses it)");
});

test("publishViewer: a page over the limit is skipped, nothing is sent", async () => {
  const dir = mkdtempSync(join(tmpdir(), "kane-pack-"));
  const packPath = join(dir, "big.evidence");
  writeFileSync(packPath, Buffer.alloc(Math.ceil(MAX_VIEWER_BYTES * 0.8)));
  const v = await fetchViewer({ base: "https://evidence.test/", fetchImpl: siteFetch().impl });
  let sent = false;
  const github = { repo: "octo-org/shop", request: async () => ((sent = true), { data: { number: 1 } }) };
  const logs = [];
  assert.equal(await publishViewer({ github, number: 5, headSha: "", packPath, fetchViewerImpl: async () => v, log: (l) => logs.push(l) }), null);
  assert.equal(sent, false);
  assert.match(logs[0], /evidence viewer skipped: .* MB is over the artifact limit/);
});

test("viewerArtifactName: per run and attempt, the bare name without a run id, never a character GitHub refuses", () => {
  assert.equal(viewerArtifactName({ runId: "987", attempt: "2" }), "kane-evidence-viewer-987-2");
  assert.equal(viewerArtifactName({ runId: "987" }), "kane-evidence-viewer-987-1");
  assert.equal(viewerArtifactName({}), VIEWER_ARTIFACT);
  assert.equal(viewerArtifactName({ runId: "" , attempt: "1" }), VIEWER_ARTIFACT);
  assert.equal(viewerArtifactName({ runId: "1 (x)/y", attempt: "1" }), VIEWER_ARTIFACT, "only a numeric run id is used");
  assert.match(viewerArtifactName({ runId: "987", attempt: "x)" }), /^[A-Za-z0-9-]+$/);
});

const innerOf = (page) => /srcdoc="([^"]*)"/.exec(page)[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&");

test("viewerPage: an HTML comment opener in the viewer's code or the pack name can't open a comment in the page", async () => {
  const v = await fetchViewer({ base: "https://evidence.test/", fetchImpl: siteFetch({ "https://evidence.test/builds/evidence-1/static/js/main.abc.js": 'var a="<!--";', "https://evidence.test/builds/evidence-1/static/css/main.def.css": "/*<!--*/" }).impl });
  const inner = innerOf(viewerPage(v, Buffer.from("PK"), "run<!--x</script>.evidence"));
  assert.ok(inner.includes('var a="<\\!--";'));
  assert.ok(inner.includes("<style>/*<\\!--*/</style>"));
  assert.ok(inner.includes('"run<\\!--x<\\/script>.evidence"'), "the pack name goes through the same escaping");
  assert.doesNotMatch(inner, /<!--/);
  assert.equal(inner.match(/<\/script>/g).length, inner.match(/<script[ >]/g).length, "every script ends where it should");
});

test("viewerPage: a stylesheet the page can't inline fails instead of shipping an unstyled viewer", async (t) => {
  const v = await fetchViewer({ base: "https://evidence.test/", fetchImpl: siteFetch().impl });
  await t.test("a stylesheet link in another shape", () => {
    const index = v.index.replace("</head>", '<link rel="stylesheet" href="/builds/evidence-1/static/css/extra.css"></head>');
    assert.throws(() => viewerPage({ ...v, index }, Buffer.from("PK"), "p.evidence"), /stylesheet that wasn't inlined/);
  });
  await t.test("a stylesheet that wasn't fetched", () => {
    const assets = new Map(v.assets);
    assets.delete("/builds/evidence-1/static/css/main.def.css");
    assert.throws(() => viewerPage({ ...v, assets }, Buffer.from("PK"), "p.evidence"), /main.def.css wasn't fetched/);
  });
});

test("publishViewer: the size limit is on the JSON body GitHub receives, not the page", async () => {
  const dir = mkdtempSync(join(tmpdir(), "kane-pack-"));
  const packPath = join(dir, "p.evidence");
  writeFileSync(packPath, "PK");
  // backslashes double when JSON-escaped: the page is under the limit, the request body over it
  const js = "\\".repeat(Math.ceil(MAX_VIEWER_BYTES * 0.6));
  const v = await fetchViewer({ base: "https://evidence.test/", fetchImpl: siteFetch({ "https://evidence.test/builds/evidence-1/static/js/main.abc.js": js }).impl });
  assert.ok(Buffer.byteLength(viewerPage(v, Buffer.from("PK"), "p.evidence")) < MAX_VIEWER_BYTES, "the page alone fits");
  let sent = false;
  const github = { repo: "octo-org/shop", request: async () => ((sent = true), { data: { number: 1 } }) };
  assert.equal(await publishViewer({ github, number: 5, headSha: "", packPath, fetchViewerImpl: async () => v }), null);
  assert.equal(sent, false);
});
