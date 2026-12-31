import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addPictures, cut, pair, placeFor, savePictures } from "../src/pictures.mjs";
import { renderComment } from "../src/render.mjs";
import { emptyState } from "../src/state.mjs";
import { FakeGitHub } from "./fake-github.mjs";

const tmp = () => mkdtempSync(join(tmpdir(), "pics-"));
const PNG = Buffer.concat([Buffer.from([0x89]), Buffer.from("PNG....")]);
const JPG = Buffer.from([0xff, 0xd8, 0xff, 1]);

function packOf(steps) {
  const d = tmp();
  for (const s of steps) { mkdirSync(join(d, "steps", s), { recursive: true }); writeFileSync(join(d, "steps", s, "screenshot.jpg"), s); }
  return d;
}

test("the pair is the last screen with the PR and the last of the same step without it", () => {
  const before = packOf(["1-0-1", "2-1-1", "10-1-2", "11-2-1"]);
  const after = packOf(["1-0-1", "9-1-1", "10-1-6"]);
  const p = pair(before, after);
  assert.deepEqual([p.before, p.after].map((f) => readFileSync(f, "utf8")), ["10-1-2", "10-1-6"]);
  assert.equal(pair(packOf(["1-0-1"]), after), null, "that step never ran without the PR");
  assert.equal(pair(undefined, after), null);
  assert.equal(pair(before, tmp()), null);
});

test("a Chrome that doesn't answer leaves the screens whole", async () => {
  const d = tmp();
  const files = pair(packOf(["1-0-1"]), packOf(["1-0-2"]));
  const said = [];
  const out = await cut(files, d, { chrome: join(d, "none"), log: (m) => said.push(m) });
  assert.deepEqual([out.before.ext, String(out.after.bytes)], ["jpg", "1-0-2"]);
  assert.match(said[0], /using them whole/);
  assert.equal(await savePictures({ dir: join(d, "p") }), false);
});

const chrome = [process.env.KANE_CLI_CHROME_PATH, "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((c) => c && existsSync(c));
test("Chrome cuts both screens to the same part, the one that differs; equal screens give none", { skip: !chrome && "no Chrome here" }, async () => {
  const at = join(import.meta.dirname, "fixtures", "pictures");
  const files = { before: join(at, "before.jpg"), after: join(at, "after.jpg") };
  const size = (b) => [b.readUInt32BE(16), b.readUInt32BE(20)];
  const out = await cut(files, tmp(), { chrome });
  assert.equal(out.before.ext, "png");
  assert.deepEqual(size(out.before.bytes), size(out.after.bytes));
  const [w, h] = size(out.after.bytes);
  assert.ok(w >= 800 && w < 1200 && h >= 450 && h < 700, `${w}x${h}`);
  assert.equal(await cut({ before: files.before, after: files.before }, tmp(), { chrome }), null);
});

function world({ before = PNG, after = PNG, ext = "png", who = { type: "Bot" }, runId = "77", refuse = null } = {}) {
  const dir = tmp();
  if (before) writeFileSync(join(dir, `before.${ext}`), before);
  if (after) writeFileSync(join(dir, `after.${ext}`), after);
  const body = renderComment({ asker: "ann", latest: { asked: "check impact", reply: "one breaks" }, picture: null, state: emptyState("a".repeat(40)), report: `**x**: it broke\n\n${placeFor("77")}\n\nend` });
  const github = new FakeGitHub({ comments: [{ id: 5, user: who, body }] });
  github.token = "t";
  const asked = [];
  github.request = async (...a) => { asked.push(a); if (refuse) throw new Error(refuse); return { data: { upload_token: "grant" } }; };
  const sent = [];
  const fetchImpl = async (url, o) => { sent.push([new URL(url), o]); return new Response(JSON.stringify({ url: `https://github.com/user-attachments/assets/pic-${sent.length}` }), { status: 201 }); };
  const said = [];
  const go = (f = fetchImpl) => addPictures({ issue: { number: 3 } }, { GITHUB_RUN_ID: runId, GITHUB_REPOSITORY_ID: "42", KANE_PICTURES_PATH: dir }, { github, fetchImpl: f, log: (m) => said.push(m) });
  return { github, go, asked, sent, said, body };
}

test("the pictures go in kane's comment, where the report left room, and the rest stays", async () => {
  const w = world();
  assert.ok(w.body.includes(placeFor("77")), "the place survives the comment's cleaning");
  await w.go();
  const now = w.github.comments[0].body;
  assert.match(now, /alt="passed"> Without this PR \| <img [^>]+alt="failed"> With this PR \|\n\|---\|---\|\n\| <img src="https:\/\/github\.com\/user-attachments\/assets\/pic-1"[^|]+\| <img src="https:\/\/github\.com\/user-attachments\/assets\/pic-2"/);
  assert.equal(now.replace(/\| <img [^>]+> Without this PR[\s\S]*?\|\n\nend/, `${placeFor("77")}\n\nend`), w.body);
  assert.deepEqual(w.asked[0].slice(0, 2), ["POST", "/repositories/42/pulls/3/artifacts/attachment-uploads"]);
  assert.equal(w.sent[0][0].searchParams.get("upload_token"), "grant");
  await w.go();
  assert.equal(w.github.writes.length, 1, "a second pass finds no place left");
});

test("anything wrong leaves the comment as it was, without failing the job", async () => {
  for (const [why, opts, said] of [
    ["not an image", { after: Buffer.from("<svg>") }, /isn't an image/],
    ["a picture missing", { after: null }, /no pictures to add/],
    ["another run's comment", { runId: "78" }, /no comment of this run/],
    ["a person's comment", { who: { type: "User" } }, /no comment of this run/],
    ["no write access", { refuse: "404: Not Found" }, /::warning::.*404/],
  ]) {
    const w = world(opts);
    await w.go();
    assert.equal(w.github.writes.length, 0, why);
    assert.match(w.said.join("\n"), said, why);
  }
  const w = world({ before: JPG, after: JPG, ext: "jpg" });
  await w.go(async () => new Response(JSON.stringify({ url: "https://evil.example/x.png" }), { status: 201 }));
  assert.equal(w.github.writes.length, 0);
  assert.match(w.said.join(), /no address/);
});
