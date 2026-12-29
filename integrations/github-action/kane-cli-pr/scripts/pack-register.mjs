#!/usr/bin/env node
// The action's tool pack: the gh_ tools it answers, their guide topics and its part of the prompt, all
// from conversation-pack/. The pack is named by the sha256 of its exact bytes and sent as client.pack on
// every turn; the controller takes only packs on its allowlist.
//
//   npm run pack:register                         rebuild src/conversation/pack.json and print its hash
//   npm run pack:register -- --allowlist <file>   also add the hash to that allowlist file
//   npm run pack:register -- --check              change nothing; fail when pack.json is out of date
//
// Never edit pack.json or compute a hash by hand.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const SOURCE = join(ROOT, "conversation-pack");
export const OUT = join(ROOT, "src", "conversation", "pack.json");

/** JSON with every object's keys sorted and no spaces: the same pack is always the same bytes. */
export function canonical(v) {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") {
    return `{${Object.keys(v)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v);
}

export const hashOf = (body) => `sha256:${createHash("sha256").update(body, "utf8").digest("hex")}`;

/** The pack built from conversation-pack/: {pack, body, hash}. */
export function buildPack(source = SOURCE) {
  const tools = readdirSync(join(source, "tools"))
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(source, "tools", f), "utf8")));
  const guides = {};
  for (const f of readdirSync(join(source, "guide")).filter((f) => f.endsWith(".md")).sort()) {
    guides[f.slice(0, -3)] = readFileSync(join(source, "guide", f), "utf8");
  }
  const rules = readFileSync(join(source, "rules.txt"), "utf8");
  const pack = { format: 1, surface: "github", tools, guides, rules };
  const body = canonical(pack);
  return { pack, body, hash: hashOf(body) };
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function main(argv) {
  const { body, hash } = buildPack();
  if (argv.includes("--check")) {
    const current = existsSync(OUT) ? readFileSync(OUT, "utf8") : "";
    if (current !== body) {
      console.error("src/conversation/pack.json is older than conversation-pack/. Run: npm run pack:register");
      process.exit(1);
    }
    console.log(`pack ${hash} is up to date`);
    return;
  }
  writeFileSync(OUT, body);
  console.log(`pack ${hash} (${Buffer.byteLength(body)} bytes)`);
  const i = argv.indexOf("--allowlist");
  if (i >= 0) {
    const file = argv[i + 1];
    if (!file) throw new Error("--allowlist needs a file");
    const list = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
    if (list[hash]) {
      console.log("already on the allowlist");
      return;
    }
    list[hash] = { added: today() };
    const sorted = Object.fromEntries(Object.keys(list).sort().map((k) => [k, list[k]]));
    writeFileSync(file, `${JSON.stringify(sorted, null, 2)}\n`);
    console.log(`added to ${file}`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main(process.argv.slice(2));
