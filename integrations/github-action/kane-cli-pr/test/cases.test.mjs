import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { caseOf, caseRef, testManagerUrl, withCases, DEFAULT_TEST_MANAGER_URL } from "../src/cases.mjs";
import { linkCases } from "../src/render.mjs";

function repo(meta) {
  const cwd = mkdtempSync(join(tmpdir(), "kane-cases-"));
  const dir = join(cwd, ".testmuai", "tests", "output-checkout", ".internal");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(cwd, ".testmuai", "tests", "checkout_test.md"), "# x\n");
  if (meta) writeFileSync(join(dir, "meta.json"), JSON.stringify(meta));
  return cwd;
}
const path = ".testmuai/tests/checkout_test.md";

test("a test's case: the number from impact, the link from its saved meta.json", () => {
  const cwd = repo({ testcase_id: "case1", project_id: "proj1" });
  assert.deepEqual(caseOf({ test: "t-9", test_case: "TC-111", path }, cwd, "https://tm.example"), { tc: "TC-111", url: "https://tm.example/projects/proj1/test-cases/case1/dashboard?type=summary" });
  assert.equal(caseRef(withCases([{ test: "t-9", test_case: "TC-111", path }], cwd, "https://tm.example")[0]), "[TC-111](https://tm.example/projects/proj1/test-cases/case1/dashboard?type=summary)");
});

test("the number alone when there is no meta.json; meta's tc_id when impact named none; nothing when neither", () => {
  assert.equal(caseRef(withCases([{ test: "t-9", test_case: "TC-111", path }], repo(null))[0]), "TC-111");
  assert.equal(caseOf({ test: "t-9", path }, repo({ tc_id: "TC-7" })).tc, "TC-7");
  const [row] = withCases([{ test: "t-9", path }], repo(null));
  assert.equal(row.case, undefined);
  assert.equal(caseRef(row), null);
});

test("odd ids and numbers are never put in a link", () => {
  const c = caseOf({ test: "t-9", test_case: "TC-1)x", path }, repo({ testcase_id: "a/b", project_id: "p" }));
  assert.deepEqual(c, { tc: null, url: null });
});

test("the Test Manager address: the input when it is a plain https origin, else the default", () => {
  assert.equal(testManagerUrl({ KANE_TEST_MANAGER_URL: "https://tm.example/" }), "https://tm.example");
  assert.equal(testManagerUrl({}), DEFAULT_TEST_MANAGER_URL);
  assert.equal(testManagerUrl({ KANE_TEST_MANAGER_URL: "javascript:alert(1)" }), DEFAULT_TEST_MANAGER_URL);
  assert.equal(testManagerUrl({ KANE_TEST_MANAGER_URL: "https://tm.example/x?y" }), DEFAULT_TEST_MANAGER_URL);
});

test("kane's answer: a test id becomes its case; links, paths and longer ids are left alone", () => {
  const rows = [{ test: "t-9", case: { tc: "TC-111", url: "https://tm.example/c" } }, { test: "t-20", case: { tc: "TC-222", url: null } }];
  assert.equal(
    linkCases("- `t-9` — a\n- `t-20` — b, see t-9. [t-9](u) dir/t-9 t-90", rows),
    "- [TC-111](https://tm.example/c) — a\n- TC-222 — b, see [TC-111](https://tm.example/c). [t-9](u) dir/t-9 t-90",
  );
  assert.equal(linkCases("t-9", []), "t-9");
});

test("the report names each test by its linked case, in the Tests table and the To merge list", async () => {
  const { testsSection, toMerge } = await import("../src/final.mjs");
  const rows = [{ test: "t-9", title: "Keep free shipping", path, case: { tc: "TC-111", url: "https://tm.example/c" } }];
  const results = [{ test: "t-9", path, verdict: "failed", note: "shipping $5" }];
  assert.ok(testsSection(rows, results).includes("[TC-111](https://tm.example/c) · **Keep free shipping** | shipping $5 |"));
  assert.ok(toMerge({ rows, results, ran: true, policy: { configured: false } }).includes("update [TC-111](https://tm.example/c) · **Keep free shipping**"));
});
