import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetchViewer, viewerPage, publishViewer, VIEWER_ARTIFACT, MAX_VIEWER_BYTES } from "../src/viewer.mjs";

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
  const url = await publishViewer({ github, number: 5, headSha: sha, packPath, fetchViewerImpl: async () => v });
  assert.equal(url, "https://github.com/octo-org/shop/pull/5/artifacts/12");
  assert.equal(calls[0].method, "PUT");
  assert.equal(calls[0].path, `/repos/octo-org/shop/pulls/5/artifacts/${VIEWER_ARTIFACT}`);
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
