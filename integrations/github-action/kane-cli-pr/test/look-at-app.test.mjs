import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, lookAgain, lookAtApp, pagesText, pagesThatDiffer } from "../src/look-at-app.mjs";

const page = (...names) => [describe("http://x/a", `<body><style>.a{b:c}</style><h1>Accounts</h1>${names.map((n) => `<li>${n}</li>`).join("")}<input name="phone" value="1"></body>`)];

test("a page counts as different only when both versions hold still", () => {
  const [mine, all, half] = [page("Mine"), page("Mine", "Hers", "Hers"), page()];
  assert.deepEqual(pagesThatDiffer(mine, mine, all, all), [{ url: "http://x/a", gone: [], now: ["Hers", "Hers"] }]);
  assert.deepEqual(pagesThatDiffer(all, all, mine, mine), [{ url: "http://x/a", gone: ["Hers", "Hers"], now: [] }]);
  assert.deepEqual(pagesThatDiffer(mine, mine, mine, mine), []);
  assert.deepEqual([pagesThatDiffer(mine, all, all, all), pagesThatDiffer(mine, mine, half, mine), pagesThatDiffer(mine, mine, all, []), pagesThatDiffer(mine, [], all, all)], [[], [], [], []]);
});

test("a page that came back empty was not seen", () => {
  const empty = [describe("http://x/a", "")];
  assert.deepEqual([pagesThatDiffer(page("Mine"), page("Mine"), empty, empty), pagesThatDiffer(page("Mine"), empty, page("Hers"), page("Hers"))], [[], []]);
});

test("what a page holds, never a password's value", () => {
  const text = pagesText([describe("http://x/a", '<body><!-- no --><script>no()</script><a href="/b">Go &amp; see</a><button>Pay</button><input type="hidden" name="csrf" value="h1"><input type="password" name="pin" value="p1"><input name="city" value="Pune"></body>')]);
  assert.match(text, /Buttons: Pay\nFields: pin \| city \(now "Pune"\)\nLinks: Go & see\nText: Go & see Pay/);
  assert.doesNotMatch(text, /h1|p1|csrf|no\(/);
});

test("it opens the app's own pages, one of each kind, and no link that signs out or deletes", async () => {
  const asked = [];
  const links = ["/a", "/item/1", "/item/2", "/logout", "/x?do=delete", "https://example.com/", "/a#top", "mailto:a@b.c"].map((h) => `<a href="${h}">${h}</a>`).join("");
  const server = createServer((q, r) => { asked.push(q.url); r.end(`<body>${q.url === "/" ? links : `page ${q.url}`}</body>`); });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const chrome = join(mkdtempSync(join(tmpdir(), "look-")), "chrome");
  writeFileSync(chrome, '#!/bin/bash\nexec curl -s "${@: -1}"\n', { mode: 0o755 });
  try {
    const seen = await lookAtApp(`http://127.0.0.1:${server.address().port}/`, chrome);
    assert.deepEqual(asked.sort(), ["/", "/a", "/item/1"]);
    assert.deepEqual(pagesThatDiffer(seen, await lookAgain(seen, chrome), seen, seen), []);
  } finally {
    server.close();
  }
});
