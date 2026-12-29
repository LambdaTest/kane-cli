// A test's Test Manager case: its number (TC-123) and a link to its page, so the comment names
// tests the way the team knows them. The number comes from impact; the case and project ids come
// from the test's saved meta.json (output-<stem>/.internal/meta.json beside the test file).
import { readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

export const DEFAULT_TEST_MANAGER_URL = "https://test-manager.lambdatest.com";

const TC = /^TC-\d+$/;
const ID = /^[A-Za-z0-9_-]{1,64}$/;

/** The Test Manager web address from KANE_TEST_MANAGER_URL, else the default; an odd value falls back. */
export function testManagerUrl(env = process.env) {
  const v = String(env.KANE_TEST_MANAGER_URL ?? "").trim().replace(/\/+$/, "");
  return /^https:\/\/[A-Za-z0-9.-]+(:\d+)?$/.test(v) ? v : DEFAULT_TEST_MANAGER_URL;
}

/** The saved meta.json of the test at `path` (relative to `cwd`); null when there is none. */
function metaOf(cwd, path) {
  if (!path || !path.endsWith("_test.md")) return null;
  const abs = resolve(cwd, path);
  const file = join(dirname(abs), `output-${basename(abs).slice(0, -"_test.md".length)}`, ".internal", "meta.json");
  try {
    const m = JSON.parse(readFileSync(file, "utf8"));
    return m && typeof m === "object" ? m : null;
  } catch {
    return null;
  }
}

/** `{tc, url}` for one row; tc or url may be null. */
export function caseOf(row, cwd, base = testManagerUrl()) {
  const meta = metaOf(cwd, row.path);
  const tc = [row.test_case, row.case?.tc, meta?.tc_id].find((v) => typeof v === "string" && TC.test(v)) ?? null;
  const id = typeof meta?.testcase_id === "string" && ID.test(meta.testcase_id) ? meta.testcase_id : null;
  const project = typeof meta?.project_id === "string" && ID.test(meta.project_id) ? meta.project_id : null;
  const url = id && project ? `${base}/projects/${project}/test-cases/${id}/dashboard?type=summary` : row.case?.url ?? null;
  return { tc, url };
}

/** Rows with `case` set wherever a number or a link is known. */
export function withCases(rows, cwd, base = testManagerUrl()) {
  return (rows ?? []).map((r) => {
    const c = caseOf(r, cwd, base);
    return c.tc || c.url ? { ...r, case: c } : r;
  });
}

/** The markdown for a test's case: a linked `TC-123`, the bare number, or null. */
export function caseRef(row) {
  const tc = row?.case?.tc;
  const url = row?.case?.url;
  if (tc && url) return `[${tc}](${url})`;
  if (tc) return tc;
  return null;
}
