#!/usr/bin/env node
// Releases of this action are git tags, never GitHub releases (those are kane-cli's own):
//
//   kane-cli-pr-v1.2.0          one version; never moves
//   kane-cli-pr-v1.3.0-beta.1   a beta; never moves, never promoted
//   kane-cli-pr-v1              the version everyone on v1 runs; moved by `promote`
//
//   node scripts/release.mjs check <version>     fail unless this checkout is ready to be <version>
//   node scripts/release.mjs release <version>   check, then tag this commit and push the tag
//   node scripts/release.mjs promote <version>   point v<major> at a released version (also the rollback)
//
// Run by .github/workflows/kane-cli-pr-release.yml.
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { hashOf } from "./pack-register.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PREFIX = "kane-cli-pr-v";
/** Everything that tells a user which ref to write, relative to the action. */
const DOCS = ["README.md", "examples/kane.yml", "../README.md"];

export function parseVersion(text) {
  const m = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-beta\.[1-9]\d*)?$/.exec(text ?? "");
  if (!m) throw new Error(`"${text ?? ""}" is not a version. Use 1.2.0, or 1.2.0-beta.1 for a beta.`);
  return { version: m[0], base: `${m[1]}.${m[2]}.${m[3]}`, major: m[1], beta: Boolean(m[4]) };
}

/** The notes under `## <base version>` in the changelog; "" when there are none. */
export function notesFor(changelog, base) {
  const lines = changelog.split(/\r?\n/);
  const start = lines.findIndex((l) => l === `## ${base}` || l.startsWith(`## ${base} `));
  if (start < 0) return "";
  const next = lines.findIndex((l, i) => i > start && l.startsWith("## "));
  return lines.slice(start + 1, next < 0 ? undefined : next).join("\n").trim();
}

/** What stops this checkout from being released as `v`; [] when it is ready. */
export function problems(v, changelog, docs) {
  const found = [];
  if (!notesFor(changelog, v.base)) found.push(`CHANGELOG.md has no notes under "## ${v.base}".`);
  if (!v.beta) {
    // A stable version's own docs must send people to the tag that promote moves.
    const want = `${PREFIX}${v.major}`;
    for (const [name, text] of Object.entries(docs)) {
      const refs = [...text.matchAll(/github-action\/kane-cli-pr@([\w.-]+)/g)].map((m) => m[1]);
      const wrong = [...new Set(refs.filter((r) => r !== want))];
      if (wrong.length) found.push(`${name} says @${wrong.join(", @")}; a stable release needs @${want}.`);
    }
  }
  return found;
}

const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

/** The commit a tag points at on origin; "" when origin has no such tag. */
function remoteCommit(cwd, tag) {
  const rows = git(cwd, "ls-remote", "origin", `refs/tags/${tag}`, `refs/tags/${tag}^{}`)
    .split("\n")
    .filter(Boolean)
    .map((l) => l.split("\t"));
  return (rows.find(([, ref]) => ref.endsWith("^{}")) ?? rows[0])?.[0] ?? "";
}

export function release(cwd, v) {
  const tag = PREFIX + v.version;
  if (remoteCommit(cwd, tag)) throw new Error(`${tag} already exists, and a released version never changes. Use the next version.`);
  const commit = git(cwd, "rev-parse", "HEAD");
  // No force: if someone else creates the tag first, this push is refused.
  git(cwd, "push", "origin", `${commit}:refs/tags/${tag}`);
  return { tag, commit };
}

export function promote(cwd, v) {
  if (v.beta) throw new Error(`${v.version} is a beta; only a stable version can be promoted.`);
  const from = PREFIX + v.version;
  const tag = PREFIX + v.major;
  const commit = remoteCommit(cwd, from);
  if (!commit) throw new Error(`${from} does not exist. Release ${v.version} first.`);
  const before = remoteCommit(cwd, tag);
  if (before !== commit) {
    git(cwd, "fetch", "--no-tags", "origin", `refs/tags/${from}`);
    // The lease refuses the push when v<major> moved since it was read.
    git(cwd, "push", `--force-with-lease=refs/tags/${tag}:${before}`, "origin", `${commit}:refs/tags/${tag}`);
  }
  return { tag, from, commit, before };
}

function say(text) {
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
}

function main([command, text]) {
  if (!["check", "release", "promote"].includes(command)) throw new Error("Usage: release.mjs check|release|promote <version>");
  const v = parseVersion(text);
  if (command === "promote") {
    const { tag, from, commit, before } = promote(ROOT, v);
    say(before === commit ? `\`${tag}\` is already \`${from}\` (${commit}).` : `\`${tag}\` now points to \`${from}\` (${commit}). Before: ${before || "it did not exist"}.`);
    return;
  }
  const changelog = readFileSync(join(ROOT, "CHANGELOG.md"), "utf8");
  const found = problems(v, changelog, Object.fromEntries(DOCS.map((f) => [f, readFileSync(join(ROOT, f), "utf8")])));
  if (found.length) throw new Error(`Not ready to release ${v.version}:\n- ${found.join("\n- ")}`);
  if (command === "check") {
    say(`Ready to release ${v.version}.`);
    return;
  }
  const { tag, commit } = release(ROOT, v);
  const pack = hashOf(readFileSync(join(ROOT, "src/conversation/pack.json"), "utf8"));
  say(`## ${tag}\n\nCommit ${commit}. Tool pack \`${pack}\`.\n\n${notesFor(changelog, v.base)}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error(String(e.stderr || e.message).trim());
    process.exit(1);
  }
}
