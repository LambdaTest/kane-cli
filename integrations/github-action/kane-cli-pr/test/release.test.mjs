import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parse } from "yaml";
import { notesFor, parseVersion, problems, promote, release } from "../scripts/release.mjs";

const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

/** A clone with one commit and a bare origin. */
function repo(t) {
  const dir = mkdtempSync(join(tmpdir(), "kane-release-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const origin = join(dir, "origin.git");
  const work = join(dir, "work");
  git(dir, "init", "-q", "--bare", origin);
  git(dir, "clone", "-q", origin, work);
  const commit = () => {
    git(work, "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", "commit", "-q", "--allow-empty", "-m", "c");
    return git(work, "rev-parse", "HEAD");
  };
  return { work, commit, at: (tag) => git(origin, "rev-parse", `refs/tags/${tag}`) };
}

test("a version is x.y.z or a beta of it, and nothing else", () => {
  assert.deepEqual(parseVersion("1.2.0"), { version: "1.2.0", base: "1.2.0", major: "1", beta: false });
  assert.deepEqual(parseVersion("2.0.0-beta.3"), { version: "2.0.0-beta.3", base: "2.0.0", major: "2", beta: true });
  for (const bad of ["", undefined, "v1.2.0", "1.2", "01.2.0", "1.2.0-rc.1", "1.2.0-beta.0", "1.2.0 ", "1.2.0;id", "--force"]) {
    assert.throws(() => parseVersion(bad), /is not a version/);
  }
});

test("a version's notes are its own section of the changelog", () => {
  const log = "# Changelog\n\n## 1.10.0 (2027-01-02)\n\n- ten\n\n## 1.1.0\n\n- one\n\n## 1.0.0\n";
  assert.equal(notesFor(log, "1.10.0"), "- ten");
  assert.equal(notesFor(log, "1.1.0"), "- one");
  assert.equal(notesFor(log, "1.0.0"), "");
  assert.equal(notesFor(log, "1.1"), "");
});

test("a stable version needs notes and docs on its own major tag; a beta needs only the notes", () => {
  const log = "## 1.0.0\n\n- first\n";
  const on = (ref) => ({ "README.md": `uses: LambdaTest/kane-cli/integrations/github-action/kane-cli-pr@${ref}\n` });
  assert.deepEqual(problems(parseVersion("1.0.0"), log, on("kane-cli-pr-v1")), []);
  assert.deepEqual(problems(parseVersion("1.0.0-beta.1"), log, on("main")), []);
  assert.match(problems(parseVersion("1.0.0"), log, on("main")).join(), /README\.md says @main; a stable release needs @kane-cli-pr-v1/);
  assert.match(problems(parseVersion("1.1.0-beta.1"), log, {}).join(), /no notes under "## 1\.1\.0"/);
});

test("release tags the commit once; promote moves the major tag, back as well as forward", (t) => {
  const r = repo(t);
  const one = r.commit();
  release(r.work, parseVersion("1.0.0"));
  assert.equal(r.at("kane-cli-pr-v1.0.0"), one);
  assert.throws(() => r.at("kane-cli-pr-v1"), "a release alone moves nobody");
  assert.equal(promote(r.work, parseVersion("1.0.0")).before, "");
  assert.equal(r.at("kane-cli-pr-v1"), one);

  const two = r.commit();
  assert.throws(() => release(r.work, parseVersion("1.0.0")), /already exists/);
  release(r.work, parseVersion("1.1.0"));
  assert.equal(r.at("kane-cli-pr-v1"), one);
  assert.equal(promote(r.work, parseVersion("1.1.0")).before, one);
  assert.equal(r.at("kane-cli-pr-v1"), two);
  assert.equal(promote(r.work, parseVersion("1.1.0")).before, two, "promoting again changes nothing");

  promote(r.work, parseVersion("1.0.0"));
  assert.equal(r.at("kane-cli-pr-v1"), one);
  assert.equal(r.at("kane-cli-pr-v1.1.0"), two);
});

test("a new major leaves the old one alone; a beta or an unreleased version is never promoted", (t) => {
  const r = repo(t);
  const one = r.commit();
  release(r.work, parseVersion("1.0.0"));
  promote(r.work, parseVersion("1.0.0"));
  const two = r.commit();
  release(r.work, parseVersion("2.0.0-beta.1"));
  assert.throws(() => promote(r.work, parseVersion("2.0.0-beta.1")), /is a beta/);
  assert.throws(() => promote(r.work, parseVersion("2.0.0")), /does not exist/);
  release(r.work, parseVersion("2.0.0"));
  promote(r.work, parseVersion("2.0.0"));
  assert.equal(r.at("kane-cli-pr-v1"), one);
  assert.equal(r.at("kane-cli-pr-v2"), two);
});

test("the release workflow runs only from main, tests before it tags, and makes no GitHub release", () => {
  const text = readFileSync(new URL("../../../../.github/workflows/kane-cli-pr-release.yml", import.meta.url), "utf8");
  const wf = parse(text);
  assert.deepEqual(Object.keys(wf.on), ["workflow_dispatch"]);
  assert.deepEqual(wf.permissions, { contents: "read" });
  for (const job of Object.values(wf.jobs)) assert.match(job.if, /github\.ref == 'refs\/heads\/main'/);
  assert.equal(wf.jobs.release.needs, "test");
  assert.doesNotMatch(text, /gh release|action-gh-release|createRelease/);
  // The typed version reaches the shell only as an environment variable.
  for (const job of Object.values(wf.jobs)) for (const s of job.steps ?? []) assert.doesNotMatch(s.run ?? "", /\$\{\{/);
});
