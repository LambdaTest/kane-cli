import { test } from "node:test";
import assert from "node:assert/strict";
import { intro, renderIntro, projectNameOf, INTRO_MARKER } from "../src/intro.mjs";
import { parseConfig } from "../src/config.mjs";
import { HEADER } from "../src/final.mjs";

const pull = { number: 7, draft: false, base: { ref: "main" } };
const files = [
  { filename: "src/lib/pricing.ts", additions: 10, deletions: 2 },
  { filename: "src/app/checkout/page.tsx", additions: 3, deletions: 1 },
  { filename: "a.ts", additions: 1, deletions: 0 },
  { filename: "b.ts", additions: 1, deletions: 0 },
  { filename: "c.ts", additions: 1, deletions: 0 },
];
const CONFIG = "version: 1\npolicy: .github/kane/checkout-policy.yaml\nauto_continue: true\n";
const LINK = JSON.stringify({ projectId: "p1", projectName: "swag-store" });

function github({ config = CONFIG, link = LINK, comments = [], refuse = false } = {}) {
  const posted = [];
  return {
    posted,
    getDefaultBranchFile: async (p) => (p.endsWith("kane-cli.yml") ? config : link),
    listComments: async () => comments,
    listPullFiles: async () => files,
    createComment: async (n, body) => {
      if (refuse) throw new Error("Resource not accessible by integration");
      posted.push({ n, body });
    },
  };
}

test("the note: what the PR changes, how kane is set up, what to ask, and how to turn it off", () => {
  const body = renderIntro({ pull, files, config: parseConfig(CONFIG), project: "swag-store" });
  assert.ok(body.startsWith(`${HEADER}\n\n`));
  assert.ok(body.includes("**This PR** · 5 files changed · +16 −3 · into `main`"));
  assert.ok(body.includes("<sub>`src/lib/pricing.ts` · `src/app/checkout/page.tsx` · `a.ts` · `b.ts` · 1 more</sub>"));
  assert.ok(body.includes("| Tests from | the `swag-store` project |"));
  assert.ok(body.includes("| Policy | `.github/kane/checkout-policy.yaml` judges every run |"));
  assert.ok(body.includes("- `@kane-cli which tests does this PR impact?` · the tests the change affects, and why"));
  assert.ok(body.includes("`intro: false`"));
  assert.ok(body.trimEnd().endsWith(INTRO_MARKER));
});

test("posted once on a new PR; not on a draft, a second time, other actions, or with intro: false", async () => {
  const g = github();
  await intro({ action: "opened", pull_request: pull }, {}, { github: g });
  assert.equal(g.posted.length, 1);
  assert.equal(g.posted[0].n, 7);

  const again = github({ comments: [{ body: `x\n${INTRO_MARKER}` }] });
  await intro({ action: "reopened", pull_request: pull }, {}, { github: again });
  assert.equal(again.posted.length, 0, "already there");

  const draft = github();
  await intro({ action: "opened", pull_request: { ...pull, draft: true } }, {}, { github: draft });
  assert.equal(draft.posted.length, 0);

  const sync = github();
  await intro({ action: "synchronize", pull_request: pull }, {}, { github: sync });
  assert.equal(sync.posted.length, 0);

  const off = github({ config: `${CONFIG}intro: false\n` });
  await intro({ action: "opened", pull_request: pull }, {}, { github: off });
  assert.equal(off.posted.length, 0);
});

test("a settings problem is said in the note; a refused post (a fork's token) only logs", async () => {
  const bad = github({ config: "parallel: 99\n", link: null });
  await intro({ action: "ready_for_review", pull_request: pull }, {}, { github: bad });
  assert.match(bad.posted[0].body, /\| Settings \| \.github\/kane-cli\.yml has a problem: parallel must be/);
  assert.match(bad.posted[0].body, /no project yet: link one in `\.testmuai\/assurance\.json`/);
  assert.match(bad.posted[0].body, /`@kane-cli which tests/);
  const logs = [];
  await intro({ action: "opened", pull_request: pull }, {}, { github: github({ refuse: true }), log: (m) => logs.push(m) });
  assert.match(logs.join("\n"), /couldn't post its note/);
});

test("the project name from the link file; null when it has none", () => {
  assert.equal(projectNameOf(LINK), "swag-store");
  assert.equal(projectNameOf("{"), null);
  assert.equal(projectNameOf("{}"), null);
});

test("intro is a true/false setting, on by default", () => {
  assert.equal(parseConfig("").intro, true);
  assert.equal(parseConfig("intro: false").intro, false);
  assert.throws(() => parseConfig("intro: maybe"), /intro must be true or false/);
});

test("the note names the repo's word", async () => {
  const g = github();
  await intro({ action: "opened", pull_request: pull }, { KANE_MENTION: "@kaneai" }, { github: g });
  assert.match(g.posted[0].body, /`@KaneAI which tests does this PR impact\?`/);
  assert.doesNotMatch(g.posted[0].body, /@kane-cli/);
});
