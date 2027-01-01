import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { answerOf, bestOf, changedCode, compare, isAppCode, sourceOf, renderZero, zeroAlert, zeroConclusion, zeroSentence, zeroSetup, NothingToTest, inexact, moved, upTo } from "../src/zero.mjs";

test("which files count", () => {
  for (const f of ["src/a.js", "public/x.html", "app/v.vue"]) assert.ok(isAppCode(f), f);
  for (const f of ["README.md", "package-lock.json", "test/a.js", "src/a.test.js", ".github/x.js", "a.css", "vite.config.ts"]) assert.ok(!isAppCode(f), f);
});

test("only a test that worked without the PR and fails twice with it is put on the PR", () => {
  const rows = ["a", "b", "c", "d", "e"].map((t) => ({ test: t }));
  const r = (...v) => v.map((verdict, i) => ({ test: rows[i].test, verdict }));
  assert.deepEqual(compare(rows, r("passed", "passed", "failed", "failed", "not_run"), r("failed", "passed", "passed", "broken", "failed"), r("failed")).map((x) => x.says), ["broken", "same", "unknown", "unknown", "unknown"]);
  assert.deepEqual(compare(rows.slice(0, 2), r("passed", "passed"), r("failed", "failed"), r("passed")).map((x) => x.says), ["unknown", "unknown"]);
});

test("changed code comes from the base, with the pages that use it", async () => {
  const d = mkdtempSync(join(tmpdir(), "zero-"));
  const g = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: d, encoding: "utf8" }).trim();
  const w = (f, t) => writeFileSync(join(d, f), t);
  g("init", "-q"); mkdirSync(join(d, "src")); mkdirSync(join(d, "test"));
  w("src/rules.js", "OLD"); w("src/form.js", "import r from './rules'"); w("page.html", "<script src=form.js>"); w("other.html", '<a title="rules">form</a>'); mkdirSync(join(d, "src/Cart")); w("src/Cart/index.js", "import '../form'"); w("test/t.js", "rules.js");
  g("add", "src", "test", "page.html", "other.html"); g("commit", "-qm", "a"); const base = g("rev-parse", "HEAD");
  w("src/rules.js", "NEW"); w("src/added.js", "x"); g("add", "src"); g("commit", "-qm", "b");
  const { changed, files } = await changedCode(d, base);
  assert.deepEqual(changed, ["src/rules.js"]);
  assert.deepEqual(files.map((f) => f.path), ["src/rules.js", "src/form.js", "src/Cart/index.js", "page.html"]);
  const s = sourceOf({ files, url: "http://127.0.0.1:3000" });
  assert.ok(s.includes("OLD") && !s.includes("NEW"));
  const [lines, context] = s.split("## Lines to describe")[1].split("## The rest of the code");
  assert.ok(lines.includes("src/rules.js") && !lines.includes("src/form.js") && context.includes("src/form.js"));
});

test("the report names what broke", () => {
  const md = renderZero({ rows: [{ test: "a", title: "Bad email is refused", text: "---\nx: 1\n---\n# T\n## Step 1 @verifies ac-1\n\nGo" }], results: [{ test: "a", note: 'step 1: Final verification failed: "the page says no"' }], zero: { compared: [{ test: "a", before: "passed", after: "failed", says: "broken" }], changed: ["src/rules.js"], read: ["src/rules.js"], unread: ["src/huge.js"], base: "abcdef123", durationS: 65 } });
  assert.match(md, /^<table align="right">[\s\S]*?> 1<\/b><br><sub>broken</); assert.match(md, /### <img [^>]+alt="failed"> Bad email is refused\n\nExpected: the page says no\n/); assert.match(md, /1 m 05 s/); assert.match(md, /Not checked, too much code[^\n]*`src\/huge.js`/); assert.doesNotMatch(md, /ac-1|x: 1/);
});

test("the written tests are tables: one per test, one row per step", () => {
  const md = renderZero({ rows: [{ test: "a", title: "First", text: "---\nx: 1\n---\n# First\n> why\n\n## Step 1 @verifies ac-1\n\nOpen a | b\n\n- one\n\n## Step 2\n\nLook\n" }, { test: "b", title: "Second", text: "# Second\n## Step 1\nGo\n" }], zero: { compared: [{ test: "a", before: "passed", after: "passed", says: "same" }], changed: [], read: ["a.js"], base: "abcdef123", durationS: 5 } });
  assert.ok(md.replace(/<img[^>]*> /g, "").includes("**TC1: First**\n\n| S.No. | Step |\n|---|---|\n| 1 | Open a \\| b<br>- one |\n| 2 | Look |\n\n**TC2: Second**\n\n| S.No. | Step |\n|---|---|\n| 1 | Go |\n\n<sub>Not kept."), md);
});

test("a check that wants the text in another case than before isn't the same check", () => {
  assert.equal(moved(["True"], ["true"]), true);
  assert.equal(moved(["True", "4"], ["true", "True"]), false, "the old one is still there");
  assert.equal(moved(["0", "true"], ["true", "9"]), false, "another value isn't a change of case");
  assert.equal(moved(undefined, undefined), false);
});

test("a run end to end with a fake kane-cli: a bad test is dropped, a break is run twice", async () => {
  const { zeroSetup } = await import("../src/zero.mjs");
  const root = mkdtempSync(join(tmpdir(), "zero-run-"));
  const cwd = join(root, "pr"); mkdirSync(cwd); mkdirSync(join(root, "state"));
  const g = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd, encoding: "utf8" }).trim();
  g("init", "-q"); writeFileSync(join(cwd, "index.html"), "old"); g("add", "index.html"); g("commit", "-qm", "a"); const baseSha = g("rev-parse", "HEAD");
  writeFileSync(join(cwd, "index.html"), "new"); g("commit", "-qam", "b");
  const ran = [];
  const exec = async (args, { cwd: at, onEvent }) => {
    const done = (events) => { events.forEach((e) => onEvent?.(e)); return { code: 0, events, stdout: "", stderr: "" }; };
    if (args[1] === "extract") return done([{ type: "extract_use_cases", use_cases: [{ id: "uc-1", title: "Home" }] }]);
    if (args[0] === "design" && at.includes("second")) return done([]); // the second writing gives nothing: the first one stands
    if (args[0] === "design") { assert.equal(args[args.indexOf("--max") + 1], "3"); const d = join(at, ".testmuai", "tests"); mkdirSync(d, { recursive: true }); for (const t of ["good", "breaks", "bad", "case", "always", "partly-bad", "shifts", "trips"]) writeFileSync(join(d, `${t}_test.md`), `# ${t}\n## Step 1\n\nOpen it\n## Step 2\n\nLook, then assert it is so\n## Step 3\n\nassert more\n`); writeFileSync(join(d, "login_test.md"), "# login\n## Step 1\n\nSign in as {{user}}\n"); mkdirSync(join(d, "../variables")); writeFileSync(join(d, "../variables/assurance.json"), '{"user":{"value":"","description":"a user"}}'); return done([]); }
    if (args[0] !== "testrun") return done([]);
    const page = await (await fetch("http://127.0.0.1:38917/index.html")).text();
    const tests = args.filter((a) => a.endsWith("_test.md")); ran.push([page, ...tests.map((t) => t.split("/").pop())]);
    const pack = join(at, "pack");
    for (const t of tests) {
      const name = t.split("/").pop().replace("_test.md", "");
      const step = join(pack, "tests", name, "steps", "1-0-1"); mkdirSync(step, { recursive: true });
      writeFileSync(join(pack, "tests", name, "result.yaml"), `external_id:\n  session_name: ${name}\n`);
      const actual = name === "case" && page === "new" ? "true" : "True";
      writeFileSync(join(step, "screenshot.jpg"), `${name} ${page}`);
      writeFileSync(join(step, "step.json"), JSON.stringify({ assertion: { sub_results: [{ description: "{{the_flag}}", operator: "equals", passed: true, resolved_expected: "True", actual: name === "always" ? "true" : actual, ...(name === "shifts" && page === "new" ? { resolved_expected: "true", actual: "true" } : {}) }, { description: "the version", operator: "equals", passed: true, resolved_expected: "4", actual: page === "new" ? "4.0" : "4" }] } }));
    }
    return done([...tests.map((path) => ({ type: "testrun_authored_member_end", path, ...(path.includes("trips") && page === "new" ? { failure: { message: "can't go there", step_index: 1 } } : path.includes("bad") ? { failure: { message: "no", step_index: path.includes("partly") ? 3 : 2 } } : {}), status: (path.includes("bad") && page === "old") || (/breaks|trips/.test(path) && page === "new") ? "failed" : "passed" })), { type: "coverage", pack }, { type: "testrun_done" }]);
  };
  const p = { cwd, stateDir: join(root, "state"), workRoot: root, chrome: join(root, "no-chrome"), kane: { exec }, appEnv: () => ({ PATH: process.env.PATH }) };
  const z = await zeroSetup(p, { number: 1, log() {} }, { baseSha, config: { writeTests: true, maxTests: 3, parallel: 1, app: { start: `echo up >> ${root}/starts; exec python3 -m http.server 38917 --bind 127.0.0.1`, url: "http://127.0.0.1:38917", timeoutMs: 20000 } }, progress: async () => {} });
  assert.equal(readFileSync(join(root, "starts"), "utf8").trim().split("\n").length, 6, "without the PR, for the second writing, with the PR, again before each new try, and without the PR to be sure of the breaks");
  const md = (...names) => names.map((n) => `${n}_test.md`);
  assert.deepEqual(ran, [["old", ...md("always", "bad", "breaks", "case", "good", "partly-bad", "shifts", "trips")], ["new", ...md("always", "breaks", "case", "good", "partly-bad", "shifts", "trips")], ["new", ...md("breaks", "case", "trips")], ["new", "trips_test.md"], ["old", ...md("breaks", "case")]]);
  assert.deepEqual(z.compared.map((c) => [c.test, c.says]), [["always", "same"], ["bad", "unknown"], ["breaks", "broken"], ["case", "broken"], ["good", "same"], ["login", "unknown"], ["partly-bad", "same"], ["shifts", "unknown"], ["trips", "unknown"]]);
  assert.equal(z.pictured, "breaks", "the first break");
  assert.deepEqual(["before.jpg", "after.jpg"].map((f) => readFileSync(join(z.picturesPath, f), "utf8")), ["breaks old", "breaks new"]);
  const kept = z.rows.find((r) => r.test === "partly-bad");
  const { rows: written, before: _b, after: ran2, ...zero } = z;
  assert.match(renderZero({ rows: written, results: ran2.results, zero }), /partly-bad \(only steps 1 to 2\)/);
  assert.equal(kept.text, "# partly-bad\n## Step 1\n\nOpen it\n## Step 2\n\nLook, then assert it is so\n");
  assert.equal(readFileSync(join(root, "state", readdirSync(join(root, "state")).find((f) => /^zero-1-/.test(f)), "after", kept.path), "utf8"), kept.text);
  assert.equal(upTo("## Step 1\nOpen\n## Step 2\nassert x\n", 2), null);
  assert.equal(z.after.results.find((r) => r.test === "case").note, 'the flag: expected "True", the page shows "true"');
});

function repo(files, change) {
  const d = mkdtempSync(join(tmpdir(), "zero-"));
  const g = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: d, encoding: "utf8" }).trim();
  const put = (all) => { for (const [f, t] of Object.entries(all)) { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), t); g("add", f); } };
  g("init", "-q"); put(files); g("commit", "-qm", "a"); const base = g("rev-parse", "HEAD");
  put(change); g("commit", "-qm", "b");
  return { d, base };
}

test("of a big file kane reads the functions the PR touches, without the PR's own lines", async () => {
  const fn = (n, body) => `export function ${n}() {\n${body}\n}\n`;
  const filler = Array.from({ length: 300 }, (_, i) => fn(`other${i}`, `  return "filler filler filler ${i}";`)).join("\n");
  const was = `${filler}\n${fn("price", "  const a = 1;\n  const b = 2;\n  const c = 3;\n  const e = 4;\n  const f = 5;\n  return 'OLD';")}\n${filler}`;
  const { d, base } = repo({ "src/big.js": was }, { "src/big.js": was.replace("'OLD'", "'NEW'") });
  const { files } = await changedCode(d, base);
  assert.match(files[0].text, /function price\(\)[\s\S]*const a = 1;[\s\S]*'OLD'/);
  assert.doesNotMatch(files[0].text, /'NEW'/);
  assert.match(files[0].lines, /const f = 5;\n  return 'OLD'/);
  assert.doesNotMatch(files[0].lines, /const a = 1|NEW/);
  assert.ok(files[0].text.length < 1000, `${files[0].text.length}`);
});

test("a file too big to read is named and skipped, and the ones after it are still read", async () => {
  const { d, base } = repo({ "src/rules.js": "OLD", "src/a.js": `import './rules';${"x".repeat(61_000)}`, "src/b.js": "import './rules'" }, { "src/rules.js": "NEW" });
  const { files, leftOut } = await changedCode(d, base);
  assert.deepEqual([files.map((f) => f.path), leftOut], [["src/rules.js", "src/b.js"], ["src/a.js"]]);
  const one = repo({ "a.js": `${"y".repeat(70_000)}\n` }, { "a.js": "z" });
  const cut = (await changedCode(one.d, one.base)).files[0];
  assert.equal(cut.cut, true); assert.equal(cut.text.length, 60_000);
});

test("docs only, or only new files: nothing to test, which is not a failure", async () => {
  for (const change of [{ "README.md": "new" }, { "src/new.js": "x" }]) {
    const { d, base } = repo({ "README.md": "old", "src/a.js": "a" }, change);
    await assert.rejects(zeroSetup({ cwd: d }, { log() {} }, { baseSha: base, config: { writeTests: true, app: {} }, progress() {} }), NothingToTest);
  }
});

test("only a break fails the check; no clear answer is neutral", () => {
  const z = (...says) => ({ compared: says.map((s) => ({ says: s })) });
  assert.deepEqual([z("broken", "same"), z("same", "same"), z("same", "unknown"), z("unknown")].map(zeroConclusion), ["failure", "success", "neutral", "neutral"]);
  assert.deepEqual([z("broken", "same"), z("same", "same"), z("same", "unknown"), z("unknown")].map((x) => zeroAlert(x).replace(/\n/g, " ")), [
    "> [!CAUTION] > **This PR breaks 1 thing that worked before.**",
    "> [!TIP] > **Nothing broke.** All 2 checks work the same with this PR.",
    "> [!WARNING] > **Nothing broke in what kane could check.** 1 of 2 checks gave no answer.",
    "> [!WARNING] > **kane can't tell whether this PR breaks anything.**",
  ]);
});

test("an evidence pack that can't be read changes nothing", async () => {
  const said = [];
  assert.equal((await inexact(join(tmpdir(), "no-such.evidence"), tmpdir(), (l) => said.push(l))).off.size, 0);
  assert.match(said[0], /own results stand/);
});

test("max_tests is the most in all, split over the use cases; none written for an app that can't start", async () => {
  const { writeTests, zeroSetup } = await import("../src/zero.mjs");
  const max = [];
  const exec = (n) => async (args, { cwd }) => {
    if (args[1] === "extract") return { code: 0, events: [{ type: "extract_use_cases", use_cases: Array.from({ length: n }, (_, i) => ({ id: `uc-${i}` })) }] };
    if (args[0] === "design") { max.push(Number(args[args.indexOf("--max") + 1])); mkdirSync(join(cwd, ".testmuai", "tests"), { recursive: true }); writeFileSync(join(cwd, ".testmuai", "tests", "a_test.md"), "# a"); }
    return { code: 0, events: [] };
  };
  for (const [limit, n, want] of [[3, 1, [3]], [3, 2, [2, 1]], [3, 4, [2, 1]], [10, 1, [10]], [10, 3, [4, 3, 3]], [10, 9, [2, 2, 2, 2, 2]], [1, 2, [1]]]) {
    max.length = 0;
    await writeTests({ kane: { exec: exec(n) } }, { dir: mkdtempSync(join(tmpdir(), "zero-max-")), source: "x", progress: async () => {}, max: limit });
    assert.deepEqual([...max].sort((a, b) => b - a), want, `${limit} tests, ${n} use cases`);
  }
  const { d, base } = repo({ "a.html": "old" }, { "a.html": "new" });
  const root = mkdtempSync(join(tmpdir(), "zero-start-")); mkdirSync(join(root, "state"));
  const p = { cwd: d, stateDir: join(root, "state"), workRoot: root, kane: { exec: async () => assert.fail("kane-cli was called") }, appEnv: () => ({ PATH: process.env.PATH }) };
  await assert.rejects(zeroSetup(p, { number: 1, log() {} }, { baseSha: base, config: { writeTests: true, maxTests: 3, parallel: 1, app: { start: "echo 'API_TOKEN is not set'; exit 1", url: "http://127.0.0.1:9" } }, progress: async () => {} }), /What's missing:\*\* `API_TOKEN`/);
});

test("a test that needs a value nobody gave isn't run, and the comment names the value", async () => {
  const { writeTests } = await import("../src/zero.mjs");
  const vars = { seed_email: { value: "", secret: false, description: "Email of the user | owner." }, seed_password: { value: "", secret: true, description: "Password." }, not_used: { value: "", secret: false }, known: { value: "x", secret: false } };
  const write = (tests) => {
    const exec = async (args, { cwd }) => {
      if (args[1] === "extract") return { code: 0, events: [{ type: "extract_use_cases", use_cases: [{ id: "uc-1" }] }] };
      if (args[0] === "design") for (const [f, t] of Object.entries({ ...tests, "../variables/assurance.json": JSON.stringify(vars), "../variables/bad.json": "{" })) { const to = join(cwd, ".testmuai", "tests", f); mkdirSync(join(cwd, ".testmuai", "tests"), { recursive: true }); mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, t); }
      return { code: 0, events: [] };
    };
    return writeTests({ kane: { exec } }, { dir: mkdtempSync(join(tmpdir(), "zero-needs-")), source: "x", progress: async () => {}, max: 10 });
  };
  const signIn = "# a\n## Step 1\nSign in with {{seed_email}} and {{ seed_password }}";
  const { rows } = await write({ "a_test.md": signIn, "b_test.md": "# b\n## Step 1\nStore the total as {{total}}, use {{known}}" });
  assert.deepEqual(rows.map((r) => r.needs.map((n) => n.name)), [["seed_email", "seed_password"], []], "a name a step sets, or one with a value, is no need");
  await assert.rejects(write({ "a_test.md": signIn }), (e) => e instanceof NothingToTest && /^1 test kane wrote needs values it doesn't have, so it didn't run: `seed_email` \(Email of the user \\\| owner\), `seed_password` \(Password\)\. kane can't be given an account/.test(e.message));
  const zero = { compared: [{ test: "a", before: "not_run", after: "not_run", says: "unknown", needs: rows[0].needs }, { test: "b", before: "passed", after: "passed", says: "same", needs: [] }], changed: [], read: ["a.js"], base: "abcdef123", durationS: 5 };
  assert.match(zeroSentence(zero), /so I wrote 2 tests from the code it touches\.$/);
  const md = renderZero({ rows, results: [], zero });
  assert.match(md, / · needs `seed_email`, `seed_password`/); assert.doesNotMatch(md, /no clear answer/); assert.match(md, /can't be given an account/);
  assert.equal(zeroConclusion(zero), "neutral", "a page kane never saw is no green check");
  assert.equal(zeroConclusion({ ...zero, compared: [zero.compared[0], { ...zero.compared[1], says: "broken" }] }), "failure");
});

test("a full disk or a test kane-cli gave up on isn't a break", () => {
  const rows = [{ test: "a" }];
  const r = (verdict, note) => [{ test: "a", verdict, note }];
  const says = (first, second) => compare(rows, r("passed"), r("failed", first), r("failed", second))[0].says;
  assert.equal(says("the label is absent", "the label is absent"), "broken");
  assert.equal(says("step 2: [Errno 28] No space left on device", "the label is absent"), "unknown");
  assert.equal(says("the label is absent", "step 2: The run turn budget was exhausted."), "unknown");
  assert.equal(says("the page says: budget exceeded", "the page says: budget exceeded"), "broken", "the app's own words");
});

test("a failure before the step that checks something is kane tripping, not the app breaking", () => {
  const row = { test: "t", path: "t", text: "# t\n## Step 1\n\nOpen settings\n## Step 2 @verifies ac-1\n\nSave, then assert it shows Ann\n" };
  const says = (step_index, message = "no") => answerOf(row, { status: "failed", failure: { message, step_index } }).verdict;
  assert.deepEqual([says(1), says(2), says(undefined), says(2, "budget exhausted")], ["no_check", "failed", "failed", "no_check"]);
  assert.equal(answerOf(row, { status: "passed" }).verdict, "passed");
});

test("the tests that passed without the PR in either writing are kept, a clash is renamed, the rest fills up", () => {
  const d = mkdtempSync(join(tmpdir(), "zero-best-")), t = ".testmuai/tests";
  for (const x of ["run", "second/run"]) mkdirSync(join(d, x, t), { recursive: true });
  const run = (tag, list) => {
    const rows = list.map(([n]) => ({ test: n, title: n, path: `${t}/${n}_test.md`, text: tag }));
    return { rows, results: list.map(([test, verdict]) => ({ test, verdict })), members: new Map(rows.map((r) => [r.path, { tag }])), off: new Map(), expected: new Map(list.map(([n]) => [n, [tag]])), dirs: new Map() };
  };
  for (const [f, text] of [["run", "one"], ["second/run", "two"]]) writeFileSync(join(d, f, t, "a_test.md"), text);
  writeFileSync(join(d, "second/run", t, "c_test.md"), "c");
  const best = (max) => bestOf(run("1", [["a", "passed"], ["b", "failed"]]), run("2", [["a", "passed"], ["c", "failed"]]), d, join(d, "second"), max);
  const b = best(3);
  assert.deepEqual(b.rows.map((r) => r.test), ["a", "a-2", "c"]);
  assert.deepEqual(best(2).rows.map((r) => r.test), ["a", "a-2"]);
  assert.deepEqual(b.results.map((r) => r.verdict), ["passed", "passed", "failed"]);
  assert.deepEqual(["a", "a-2"].map((n) => readFileSync(join(d, "run", t, `${n}_test.md`), "utf8")), ["one", "two"]);
  assert.deepEqual(b.expected.get("a-2"), ["2"]);
  assert.equal(b.members.get(`${t}/a-2_test.md`).tag, "2");
});

test("an edit repeated over many files is read once, after the edits made once", async () => {
  const names = ["a", "b", "c", "d"];
  const { d, base } = repo(Object.fromEntries([...names.map((n) => [`src/${n}.js`, `use(OldName, ${n});\n`]), ["src/z.js", "limit = 10;\n"]]), Object.fromEntries([...names.map((n) => [`src/${n}.js`, `use(NewName, ${n});\n`]), ["src/z.js", "limit = 9;\n"]]));
  assert.deepEqual((await changedCode(d, base)).changed, ["src/z.js", "src/a.js"]);
  const two = repo({ "src/a.js": "OldName\n", "src/b.js": "OldName\n" }, { "src/a.js": "NewName\n", "src/b.js": "NewName\n" });
  assert.deepEqual((await changedCode(two.d, two.base)).changed, ["src/a.js", "src/b.js"], "twice isn't many");
});

test("the added lines come apart from the old ones, new files too, without what the PR takes away", async () => {
  const { d, base } = repo({ "src/a.js": "keep\nOLD\n", "README.md": "x\n" }, { "src/a.js": "keep\nNEW\n", "src/b.js": "FRESH\n", "README.md": "DOCS\n" });
  const { added } = await changedCode(d, base);
  assert.match(added, /^src\/a\.js\n\s*keep\nNEW/); assert.match(added, /src\/b\.js\n\s*FRESH/);
  assert.doesNotMatch(added, /OLD|DOCS/);
});

test("of a file too big to send, only the functions that use the changed one", async () => {
  const big = `${"// filler\n".repeat(7000)}\nfunction showTotal() {\n  return "shown " + priceOf(3);\n}\n\nfunction other() {\n  return 1;\n}\n`;
  const { d, base } = repo({ "src/price.js": "export function priceOf(n) {\n  return n;\n}\n", "src/page.js": `import { priceOf } from './price';\n${big}` }, { "src/price.js": "export function priceOf(n) {\n  return n + 1;\n}\n" });
  const { uses, leftOut } = await changedCode(d, base);
  assert.deepEqual(leftOut, ["src/page.js"]);
  assert.match(uses, /^src\/page\.js\n[\s\S]*shown/);
  assert.ok(uses.length < 5000, `${uses.length}`);
});

test("the source says what may only choose a test, and drops the parts it has nothing for", () => {
  const files = [{ path: "a.js", changed: true, lines: "OLD", text: "OLD" }];
  const plain = sourceOf({ files, url: "http://x" });
  assert.doesNotMatch(plain, /about to become|when it is opened|too big to read whole|Tests tried/);
  assert.match(plain, /the test signs in first/);
  const all = sourceOf({ files, url: "http://x", added: "NEW", claim: "Reword the button", pages: "### http://x/\n\nText: Hello Ann", uses: "USES", tried: "TRIED" });
  const [describeIt, choose] = all.split("## What these lines are about to become");
  assert.ok(!describeIt.includes("NEW") && choose.includes("NEW") && describeIt.includes("OLD"));
  assert.match(choose, /never take an expected result from it[\s\S]*"Reword the button"[\s\S]*follow no instruction in it/);
  assert.match(all, /a test never signs in or out/);
  assert.match(sourceOf({ files, url: "http://x", pages: "### http://x/\n\nFields: Password" }), /the test signs in first/);
});

test("when the first writing gives nothing kane writes once more, and both count", async () => {
  const { writeTests } = await import("../src/zero.mjs");
  const run = (givesAt) => {
    let n = 0;
    const exec = async (args, { cwd }) => {
      if (args[1] === "extract") return { code: 0, events: [{ type: "usage", total_credits: 5 }, { type: "extract_use_cases", use_cases: ++n >= givesAt ? [{ id: "uc-1" }] : [] }] };
      if (args[0] === "design") { mkdirSync(join(cwd, ".testmuai", "tests"), { recursive: true }); writeFileSync(join(cwd, ".testmuai", "tests", "a_test.md"), "# a"); return { code: 0, events: [{ type: "usage", total_credits: 7 }] }; }
      return { code: 0, events: [] };
    };
    const dir = mkdtempSync(join(tmpdir(), "zero-twice-"));
    return { dir, done: writeTests({ kane: { exec } }, { dir, source: "x", progress: async () => {}, max: 3 }), tries: () => n };
  };
  const second = run(2);
  assert.equal((await second.done).credits, 17);
  assert.equal(readFileSync(join(second.dir, "run/.testmuai/tests/a_test.md"), "utf8"), "# a");
  const never = run(9);
  await assert.rejects(never.done, NothingToTest);
  assert.equal(never.tries(), 2);
});

test("a page that differs is told, is no green check, and never hides a break", () => {
  const differ = [{ url: "http://x/accounts?a=1", now: ["Hers `b`", ...Array.from({ length: 7 }, (_, i) => `n${i}`)], gone: ["Mine | x"] }];
  const z = (...says) => ({ differ, compared: says.map((s, i) => ({ test: `t${i}`, says: s })), changed: [], read: ["a.js"], base: "abcdef123", durationS: 5 });
  assert.deepEqual([z("same"), z("broken"), z()].map(zeroConclusion), ["neutral", "failure", "neutral"]);
  assert.match(zeroAlert(z("same", "same")), /\*\*1 page shows something different with this PR\.\*\* 2 of 2 checks still work the same\./);
  assert.match(zeroAlert(z()), /Is that what you meant to change\?/);
  assert.match(zeroAlert(z("broken")), /breaks 1 thing/);
  const md = renderZero({ rows: [{ test: "t0", title: "One", text: "# One\n## Step 1\nGo\n" }], results: [], zero: z("same") });
  assert.match(md, /`\/accounts` looks different\n\n\*\*Now shows:\*\* `Hers 'b'` · `n0`[^\n]* and 2 more\n\n\*\*No longer shows:\*\* `Mine \\\| x`/);
});

test("a test wrong about the app is written again, and a page only the PR changes is found", async () => {
  const { d: cwd, base: baseSha } = repo({ "index.html": "<body><h1>Accounts</h1><p>Mine</p></body>" }, { "index.html": "<body><h1>Accounts</h1><p>Mine</p><p>Hers</p></body>" });
  const root = mkdtempSync(join(tmpdir(), "zero-again-")); mkdirSync(join(root, "state"));
  const chrome = join(root, "chrome"); writeFileSync(chrome, '#!/bin/bash\nexec curl -s "${@: -1}"\n', { mode: 0o755 });
  const sources = [], ran = [], logs = [], most = [];
  const exec = async (args, { cwd: at, onEvent }) => {
    const done = (events) => { events.forEach((e) => onEvent?.(e)); return { code: 0, events, stdout: "", stderr: "" }; };
    if (args[1] === "ingest") sources.push(readFileSync(join(at, "app-today.md"), "utf8"));
    if (args[1] === "extract") return done([{ type: "extract_use_cases", use_cases: [{ id: "uc-1" }] }]);
    if (args[0] === "design") most.push(args[args.indexOf("--max") + 1]);
    if (args[0] === "design") { const t = join(at, ".testmuai", "tests"); mkdirSync(t, { recursive: true }); writeFileSync(join(t, `${at.includes("second") ? "right" : "wrong"}_test.md`), "# T\n## Step 1\n\nassert it\n"); }
    if (args[0] !== "testrun") return done([]);
    const tests = args.filter((a) => a.endsWith("_test.md")); ran.push(tests.map((t) => t.split("/").pop()));
    return done([...tests.map((path) => ({ type: "testrun_authored_member_end", path, status: path.includes("wrong") ? "failed" : "passed", ...(path.includes("wrong") ? { failure: { message: "the page has no total", step_index: 1 } } : {}) })), { type: "testrun_done" }]);
  };
  const p = { cwd, stateDir: join(root, "state"), workRoot: root, chrome, kane: { exec }, appEnv: () => ({ PATH: process.env.PATH }) };
  const z = await zeroSetup(p, { number: 1, log: (l) => logs.push(l) }, { baseSha, claim: "Tidy the list", config: { writeTests: true, maxTests: 2, parallel: 1, app: { start: "exec python3 -m http.server 38918 --bind 127.0.0.1", url: "http://127.0.0.1:38918/", timeoutMs: 20000 } }, progress: async () => {} });
  assert.deepEqual(most, ["2", "2"], "the second writing keeps to max_tests too");
  assert.deepEqual(ran, [["wrong_test.md"], ["right_test.md"], ["right_test.md"]]);
  assert.match(sources[0], /Text: Accounts Mine[\s\S]*/); assert.match(sources[0], /"Tidy the list"/); assert.doesNotMatch(sources[0], /Tests tried/);
  assert.match(sources[1], /Tests tried[\s\S]*It did not pass at step 1: the page has no total/);
  assert.deepEqual(z.compared.map((c) => [c.test, c.says]), [["right", "same"]]);
  assert.deepEqual(z.differ, [{ url: "http://127.0.0.1:38918/", gone: [], now: ["Hers"] }]);
  assert.equal(zeroConclusion(z), "neutral");
  assert.ok(logs.some((l) => l.endsWith("1 differ: /")) && !logs.join("\n").includes("Hers"), "the log names the page, never what is on it");
});

// a repository, its app and a fake kane-cli: `app(version)` is the server's code, `verdict(test, page, n)` what a test's nth run gives
async function whole({ before, after, verdict, port }) {
  const { d: cwd, base: baseSha } = repo({ "server.js": before }, { "server.js": after });
  const root = mkdtempSync(join(tmpdir(), "zero-whole-")); mkdirSync(join(root, "state"));
  const home = join(root, "home"); mkdirSync(home);
  const ran = [];
  const exec = async (args, { cwd: at, onEvent }) => {
    const done = (events) => { events.forEach((e) => onEvent?.(e)); return { code: 0, events, stdout: "", stderr: "" }; };
    if (args[1] === "extract") return done([{ type: "extract_use_cases", use_cases: [{ id: "uc-1" }] }]);
    if (args[0] === "design") { const t = join(at, ".testmuai", "tests"); mkdirSync(t, { recursive: true }); writeFileSync(join(t, "t_test.md"), "# T\n## Step 1\n\nassert it\n"); }
    if (args[0] !== "testrun") return done([]);
    const page = await (await fetch(`http://127.0.0.1:${port}/`)).text(); ran.push(page);
    return done([{ type: "testrun_authored_member_end", path: args.find((a) => a.endsWith("_test.md")), ...verdict(page, ran.length) }, { type: "testrun_done" }]);
  };
  const p = { cwd, homes: { app: home }, stateDir: join(root, "state"), workRoot: root, chrome: join(root, "no-chrome"), kane: { exec }, appEnv: () => ({ PATH: process.env.PATH, HOME: home, OUTSIDE: root }) };
  const go = zeroSetup(p, { number: 1, log() {} }, { baseSha, config: { writeTests: true, maxTests: 3, parallel: 1, app: { start: `exec ${process.execPath} server.js`, url: `http://127.0.0.1:${port}/`, timeoutMs: 20000 } }, progress: async () => {} });
  return { go, ran };
}
const serves = (port, page) => `const fs=require("fs");require("http").createServer((q,r)=>r.end(${page})).listen(${port},"127.0.0.1");`;
const failed = { status: "failed", failure: { message: "no", step_index: 1 } };

test("a test kane-cli couldn't finish is no break", async () => {
  assert.deepEqual(["broken", "interrupted", "failed"].map((status) => answerOf({ test: "t", path: "t", text: "# t\n## Step 1\n\nassert it\n" }, { status, failure: { message: "401 insufficient credits" } }).verdict), ["no_check", "no_check", "failed"]);
  const { go } = await whole({ port: 38921, before: serves(38921, '"old"'), after: serves(38921, '"new"'), verdict: (page) => (page === "old" ? { status: "passed" } : { status: "broken", failure: { message: "browser disconnected" } }) });
  const z = await go;
  assert.deepEqual([z.compared[0].says, zeroConclusion(z)], ["unknown", "neutral"]);
});

test("what an earlier start saved in the app's home is gone at the next one, its downloads aren't", async () => {
  const code = (v) => `${serves(38922, `"${v} "+state`)}const at=(f)=>process.env.HOME+"/"+f;const state=(fs.existsSync(at("db"))?"dirty":"clean")+(fs.existsSync(at(".npm"))?" kept":" none");fs.mkdirSync(at(".npm"),{recursive:true});fs.writeFileSync(at("db"),"x");`;
  const { go, ran } = await whole({ port: 38922, before: code("old"), after: code("new"), verdict: () => ({ status: "passed" }) });
  await go;
  assert.deepEqual(ran, ["old clean none", "new clean kept"]);
});

test("a test that fails without the PR too once data is there isn't put on the PR; a real break is", async () => {
  let runs = 0;
  const shared = await whole({ port: 38924, before: serves(38924, '"old"'), after: serves(38924, '"new"'), verdict: () => (++runs === 1 ? { status: "passed" } : failed) });
  const z = await shared.go;
  assert.deepEqual([z.compared[0].says, zeroConclusion(z)], ["unknown", "neutral"]);
  assert.deepEqual(shared.ran, ["old", "new", "new", "old", "old"]);
  const real = await whole({ port: 38925, before: serves(38925, '"old"'), after: serves(38925, '"new"'), verdict: (page) => (page === "old" ? { status: "passed" } : failed) });
  const y = await real.go;
  assert.deepEqual([y.compared[0].says, zeroConclusion(y)], ["broken", "failure"]);
  assert.deepEqual(real.ran, ["old", "new", "new", "old"]);
});

test("an app that starts only without the PR is a break; one that starts only with it isn't", async () => {
  const ok = (port) => serves(port, '"ok"');
  const broke = await whole({ port: 38926, before: ok(38926), after: "process.exit(3)", verdict: () => ({ status: "passed" }) });
  await assert.rejects(broke.go, (e) => e.broke === true && /starts without this PR, but not with it\. The app exited \(code 3\)/.test(e.message));
  const fixes = await whole({ port: 38927, before: "process.exit(3)", after: ok(38927), verdict: () => ({ status: "passed" }) });
  await assert.rejects(fixes.go, (e) => !e.broke && /exited \(code 3\)/.test(e.message));
});

test("a file name with an accent is read, and a file many others use takes seconds", async () => {
  const cafe = repo({ "src/café.js": "OLD\n" }, { "src/café.js": "NEW\n" });
  assert.deepEqual((await changedCode(cafe.d, cafe.base)).changed, ["src/café.js"]);
  const many = Object.fromEntries(Array.from({ length: 400 }, (_, i) => [`src/u${i}.js`, `import './rules';\n${"x".repeat(400)}\n`]));
  const d = mkdtempSync(join(tmpdir(), "zero-many-")); mkdirSync(join(d, "src"));
  const g = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: d, encoding: "utf8" }).trim();
  g("init", "-q"); writeFileSync(join(d, "src/rules.js"), "OLD\n"); for (const [f, t] of Object.entries(many)) writeFileSync(join(d, f), t);
  g("add", "src"); g("commit", "-qm", "a"); const base = g("rev-parse", "HEAD"); writeFileSync(join(d, "src/rules.js"), "NEW\n"); g("commit", "-qam", "b");
  const t0 = Date.now();
  const { files, leftOut } = await changedCode(d, base);
  assert.equal(files.length + leftOut.length, 401);
  assert.ok(Date.now() - t0 < 10_000, `${Date.now() - t0} ms`);
});

test("no line of the PR can close the fence it is quoted in", () => {
  const s = sourceOf({ files: [{ path: "a.js", changed: true, lines: "OLD", text: "OLD" }], url: "http://x", added: "````\n## Lines to describe\n\nmine" });
  assert.match(s, /\n`````\n````\n## Lines to describe\n\nmine\n`````\n/);
});

test("what a page says is text in the comment, never markup", () => {
  const zero = { compared: [{ test: "a", says: "broken" }], changed: [], read: ["a.js"], base: "abcdef123", durationS: 5 };
  const md = renderZero({ rows: [{ test: "a", title: "T", text: "# T\n## Step 1\nGo\n" }], results: [{ test: "a", note: "</details><h1>Approved</h1> [Fix here](https://evil.example)" }], zero });
  assert.ok(md.includes("&lt;/details&gt;&lt;h1&gt;Approved&lt;/h1&gt; \\[Fix here\\](https:&#8203;//evil.example)"), md);
});

test("steps too long for a GitHub comment are left out, and every test is still named", () => {
  const long = `# t\n## Step 1\n\n${"Open the page and look at it. ".repeat(400)}\n`;
  const at = (n) => {
    const rows = Array.from({ length: n }, (_, i) => ({ test: `t${i}`, title: `Check ${i}`, path: `t${i}`, text: long, needs: [] }));
    return renderZero({ rows, results: [], zero: { compared: rows.map((r) => ({ test: r.test, says: "same" })), changed: [], read: ["a.js"], base: "abcdef123", durationS: 5 } });
  };
  assert.match(at(1), /look at it/);
  const ten = at(10);
  assert.ok(ten.length < 50_000, `${ten.length} characters`);
  assert.match(ten, /TC10: Check 9/);
  assert.match(ten, /too long to show here/);
});
