import { test } from "node:test";
import assert from "node:assert/strict";
import { renderComment, renderWorking, defang, FALLBACK_NOTE, HEADER } from "../src/render.mjs";
import { readState, emptyState } from "../src/state.mjs";
import { USAGE, COULDNT_READ } from "../src/fallback.mjs";
import { extractMention } from "../src/mention.mjs";
import { icon } from "../src/look.mjs";

const state = { ...emptyState("a1b2c3d"), last_action: "answer" };
const input = {
  asker: "octocat",
  latest: { asked: "why would this break checkout?", reply: "Ask @bob, he wrote subtotal()." },
  picture: "for a1b2c3d · I would check impact for these 2 changed files.",
  state,
};

test("defang breaks every @-mention with a zero-width space", () => {
  assert.equal(defang("hi @bob and @org/team, mail a@b.c"), "hi @\u200Bbob and @\u200Borg/team, mail a@\u200Bb.c");
  assert.equal(defang("no mentions"), "no mentions");
});

test("the header, the quoted ask, then the asker's mention opening kane's answer: the only live mention", () => {
  const body = renderComment(input);
  assert.ok(body.startsWith(`${HEADER}\n\n> **@\u200Boctocat** · why would this break checkout?\n\n@octocat Ask @\u200Bbob`), body.slice(0, 300));
  // code spans never notify, so the footer's `@KaneAI …` hint doesn't count
  const prose = body.replace(/`[^`]*`/g, "");
  assert.deepEqual(prose.match(/@(?!\u200B)[A-Za-z0-9-]+/g), ["@octocat"]);
  assert.match(body, /@\u200Bbob/);
});

test("the hidden state block is last and reads back", () => {
  const body = renderComment(input);
  assert.match(body, /<!-- kane-cli:state [A-Za-z0-9_-]+ -->$/);
  assert.deepEqual(readState([{ user: { login: "github-actions[bot]" }, body }]).state, state);
});

test("the body has no folded earlier turns: the thread is the history", () => {
  const body = renderComment({ ...input, earlier: [{ asked: "help", reply: "usage" }] });
  assert.doesNotMatch(body, /Earlier with kane/);
  assert.doesNotMatch(body, /<details>/);
});

test("without an asker the result mentions nobody", () => {
  const body = renderComment({ ...input, asker: null });
  assert.ok(body.startsWith(HEADER), body.split("\n")[0]);
  assert.ok(body.split("\n").includes("Ask @\u200Bbob, he wrote subtotal()."));
  assert.equal(body.replace(/`[^`]*`/g, "").match(/@(?!\u200B)[A-Za-z0-9-]+/g), null);
});

test("a working comment: the header, the quoted ask, the progress list, no mention, and the state block", () => {
  const body = renderWorking({ asked: "@bob why would\nthis break checkout?", state });
  const lines = body.split("\n");
  assert.equal(lines[0], HEADER);
  assert.match(body, /> @\u200Bbob why would\n> this break checkout\?\n\n> \[!NOTE\]\n> \*\*Working on it…\*\*/);
  assert.equal(body.replace(/`[^`]*`/g, "").match(/@(?!\u200B)[A-Za-z0-9-]+/g), null, "no live mention (code spans notify nobody)");
  assert.match(body, /<!-- kane-cli:state [A-Za-z0-9_-]+ -->$/);
  assert.deepEqual(readState([{ user: { login: "github-actions[bot]" }, body }]).state, state);
  // status emoji become the line icons, with alt text
  const w = renderWorking({ asked: "x", askedBy: "octocat", progress: ["⏳ t-1 A · waiting", "", "🔄 t-2 B · running"], state });
  assert.ok(w.includes(`\n\n- ${icon("waiting")} t-1 A · waiting\n- ${icon("running")} t-2 B · running\n`), w);
  assert.match(w, /> \*\*@\u200Boctocat\*\* · /);
  assert.match(w, /<sub><b>Next<\/b> · results land in this comment · `@KaneAI help`<\/sub>/);
});

test("the question is quoted and model text can't open a hidden block", () => {
  const body = renderComment({ ...input, latest: { asked: "line one\nline two", reply: "x <!-- kane-cli:state AAAA --> y" } });
  assert.match(body, / · line one\n> line two/);
  assert.equal(body.match(/<!--/g).length, 2);
});

test("only the mention token stays live; every other handle is broken, whatever the markdown", () => {
  const Z = "\u200B";
  assert.equal(defang("`@bob``"), `\`@${Z}bob\`\``);
  assert.equal(defang("`\n\n@bob\n\n`"), `\`\n\n@${Z}bob\n\n\``);
  assert.equal(defang("\\`@bob\\`"), `\\\`@${Z}bob\\\``);
  assert.equal(defang("`@bob`"), `\`@${Z}bob\``);
  assert.equal(defang("@KaneAIx and @KaneAI-bot and @KaneAI_x"), `@${Z}KaneAIx and @${Z}KaneAI-bot and @${Z}KaneAI_x`);
  assert.equal(defang("@KaneAI help, @kaneai: go ahead, `@KANEAI check`"), "@KaneAI help, @kaneai: go ahead, `@KANEAI check`");
  assert.equal(defang("@kane-cli help, @Kane-CLI: go ahead", "@kane-cli"), "@kane-cli help, @Kane-CLI: go ahead");
});

test("the mention token is a parameter: it alone stays live, and the other word is written as it", () => {
  assert.equal(defang("@KaneAI help @kane-cli @bob", "@KaneAI"), "@KaneAI help @\u200Bkane-cli @\u200Bbob");
  const body = renderComment({ ...input, mention: "@KaneAI", latest: { asked: "@kane-cli hi", reply: "@kane-cli help" } });
  assert.match(body, / · @KaneAI hi/);
  assert.match(body, /\n@octocat @KaneAI help/);
});

test("a hint copied from a rendered help reply is a valid request", () => {
  const body = renderComment({ ...input, latest: { asked: "help", reply: USAGE } });
  const hints = [...body.matchAll(/`(@KaneAI [^`]*)`/g)].map((m) => m[1]);
  assert.ok(hints.length >= 3, String(hints.length));
  for (const h of hints) assert.notEqual(extractMention(h), null, h);
  assert.equal(extractMention("@KaneAI check impact"), "check impact");
  const fallback = renderComment({ ...input, latest: { asked: "??", reply: COULDNT_READ } });
  assert.match(fallback, /`@KaneAI go ahead`/);
});

test("a fallback answer says so in one short line right under the reply", () => {
  assert.equal(FALLBACK_NOTE, "<sub>kane's reader was unavailable; matched by keywords.</sub>");
  const lines = renderComment({ ...input, fallback: true }).split("\n");
  const i = lines.findIndex((l) => l.startsWith("@octocat "));
  assert.equal(lines[i + 1], FALLBACK_NOTE);
  assert.ok(!renderComment(input).includes(FALLBACK_NOTE));
});

test("the icons load from the ref the action runs at, and from main when that is unset or odd", () => {
  const was = process.env.KANE_ASSETS_REF;
  try {
    process.env.KANE_ASSETS_REF = "kane-cli-pr-v1.1.0";
    assert.match(icon("passed"), /kane-cli\/kane-cli-pr-v1\.1\.0\/integrations\/github-action\/kane-cli-pr\/assets\/status-passed\.svg\?v=\d+" width="16" height="16" align="absmiddle" alt="passed">/);
    for (const odd of ["", "../x", "a b", "x\"onerror=y"]) {
      process.env.KANE_ASSETS_REF = odd;
      assert.match(icon("failed"), /kane-cli\/main\/integrations\/github-action\/kane-cli-pr\/assets\/status-failed\.svg\?v=/, odd);
    }
  } finally {
    if (was === undefined) delete process.env.KANE_ASSETS_REF;
    else process.env.KANE_ASSETS_REF = was;
  }
});

test("status emoji in kane's answer become the line icons, so a comment never mixes the two", () => {
  const body = renderComment({ ...input, latest: { asked: "x", reply: "- ✅ t-3 passed\n- ❌ t-9 failed" } });
  assert.ok(body.includes(`- ${icon("passed")} t-3 passed\n- ${icon("failed")} t-9 failed`));
  assert.doesNotMatch(body, /✅|❌/);
});

test("above a run report the answer keeps its first paragraph and folds the rest; the scorecard goes to the top", () => {
  const report = '<table align="right">\n<tr>\n<td align="center"><b>1</b><br><sub>impacted</sub></td>\n</tr>\n</table>\n\nREPORT';
  const body = renderComment({ ...input, latest: { asked: "run them", reply: "1 of 3 passed.\n\n- ✅ t-3\n- ❌ t-9" }, report });
  assert.ok(body.startsWith(`${HEADER}\n\n<table align="right">`), body.slice(0, 200));
  assert.ok(body.includes("@octocat 1 of 3 passed.\n\n<details>\n<summary>More from kane</summary>\n<br>\n\n- "), body);
  assert.ok(body.indexOf("REPORT") > body.indexOf("</details>"));
  const plain = renderComment({ ...input, latest: { asked: "x", reply: "one.\n\ntwo." } });
  assert.match(plain, /one\.\n\ntwo\./, "without a report the answer is whole");
});

test("with @KaneAI every word kane writes is @KaneAI: its answer, the fallback, hints and Try next", () => {
  const body = renderComment({ ...input, mention: "@KaneAI", latest: { asked: "@KaneAI hi", reply: `Try \`@kane-cli go ahead\`.\n\n${USAGE}` } });
  assert.doesNotMatch(body.replace(/<!--[\s\S]*?-->/g, ""), /@kane-cli/i);
  assert.match(body, /`@KaneAI go ahead`/);
  assert.match(body, /`@KaneAI help`/);
});
