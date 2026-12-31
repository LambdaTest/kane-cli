// The shipped examples: the workflow people copy, and the config it reads.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { parseConfig } from "../src/config.mjs";

const dir = join(import.meta.dirname, "..");
const wf = parse(readFileSync(join(dir, "examples/kane.yml"), "utf8"));
const action = parse(readFileSync(join(dir, "action.yml"), "utf8"));
const checkouts = () => wf.jobs.kane.steps.filter((s) => String(s.uses ?? "").startsWith("actions/checkout"));

test("the first checkout is the default branch, even on pull_request_review_comment (whose default ref is the PR's merge ref)", () => {
  const [first, pr] = checkouts();
  assert.equal(first.with.ref, "${{ github.event.repository.default_branch }}");
  assert.equal(first.with.path, undefined, "the policy files come from the workspace root");
  assert.equal(pr.with.path, "pr");
  assert.equal(pr.with["fetch-depth"], 0, "the base commit splits tests into impacted and new");
  for (const c of checkouts()) assert.equal(c.with["persist-credentials"], false);
});

test("the workflow answers comments, skips bots and comments without the mention, and runs one job per PR", () => {
  assert.deepEqual(Object.keys(wf.on).sort(), ["issue_comment", "pull_request", "pull_request_review_comment"]);
  assert.deepEqual(wf.on.pull_request.types, ["opened", "reopened", "ready_for_review"]);
  const job = wf.jobs.kane;
  assert.match(job.if, /github\.event\.comment\.user\.type != 'Bot'/);
  assert.match(job.if, /contains\(github\.event\.comment\.body, '@kane-cli'\)/);
  assert.equal(job.concurrency["cancel-in-progress"], false);
  assert.match(job.concurrency.group, /github\.event\.issue\.number \|\| github\.event\.pull_request\.number/);
  assert.equal(job["runs-on"], "ubuntu-latest");
  assert.deepEqual(wf.permissions, { contents: "read", issues: "write", "pull-requests": "write", checks: "write" });
});

test("a new PR gets kane's note from its own job: the intro phase, no checkout and no secrets", () => {
  const job = wf.jobs.intro;
  assert.equal(job.if, "github.event_name == 'pull_request'");
  assert.equal(job.steps.length, 1);
  assert.match(job.steps[0].uses, /^LambdaTest\/kane-cli\/integrations\/github-action\/kane-cli-pr@(main|kane-cli-pr-v\d+)$/);
  assert.deepEqual(job.steps[0].with, { phase: "intro" });
  assert.doesNotMatch(JSON.stringify(job), /secrets\./);
});

test("the workflow uses the published action for both phases, uploading the pack between them", () => {
  const steps = wf.jobs.kane.steps;
  const uses = steps.filter((s) => String(s.uses ?? "").includes("kane-cli-pr"));
  assert.equal(uses.length, 2);
  assert.match(uses[0].uses, /^LambdaTest\/kane-cli\/integrations\/github-action\/kane-cli-pr@(main|kane-cli-pr-v\d+)$/);
  assert.equal(uses[1].uses, uses[0].uses);
  assert.deepEqual(uses.map((s) => s.with.phase), ["run", "report"]);
  const run = steps.indexOf(uses[0]);
  const upload = steps.findIndex((s) => s.id === "evidence");
  assert.ok(run < upload && upload < steps.indexOf(uses[1]));
  assert.equal(uses[1].with["artifact-id"], "${{ steps.evidence.outputs.artifact-id }}");
});

test("the example config parses, and its policy path is one of the named policies", () => {
  const config = parseConfig(readFileSync(join(dir, "examples/kane-cli.yml"), "utf8"));
  assert.equal(config.policy, config.policyPaths.checkout);
  assert.equal(config.app.url, "http://127.0.0.1:3000");
  assert.equal(config.heal, true);
});

test("an empty conversation-url defaults to the kane controller for kane-env", () => {
  const step = action.runs.steps.find((s) => s.id === "kane");
  const expr = step.env.KANE_CONVERSATION_URL;
  assert.ok(expr.includes("inputs.conversation-url != '' && inputs.conversation-url"));
  assert.ok(expr.includes("'https://kaneai-api.lambdatest.com/v16-controller/v1'"));
  assert.ok(expr.includes("inputs.kane-env == 'stage' && 'https://auteur-stage-automind.lambdatestinternal.com/v16-controller/v1'"));
  assert.equal(action.inputs["conversation-url"].default, "");
  assert.equal(action.inputs["converse-url"], undefined, "the old one-shot endpoint is gone");
});

test("an empty exchange-url defaults to the Kane exchange for kane-env", () => {
  const step = action.runs.steps.find((s) => s.id === "kane");
  const expr = step.env.KANE_EXCHANGE_URL;
  assert.ok(expr.includes("inputs.exchange-url != '' && inputs.exchange-url"));
  assert.ok(expr.includes("'https://api.lambdatest.com/lis/api/v1/githubci/oidc/exchange'"));
  assert.ok(expr.includes("inputs.kane-env == 'stage' && 'https://stage-integrations.lambdatestinternal.com/api/githubci/oidc/exchange'"));
  assert.equal(action.inputs["exchange-url"].default, "");
});

test("kane-cli is installed from npm unless the kane-cli input names a command", () => {
  const install = action.runs.steps.find((s) => s.name === "Install Kane CLI");
  assert.match(install.if, /inputs\.kane-cli == ''/);
  assert.match(install.run, /npm install -g "@testmuai\/kane-cli@\$\{KANE_VERSION\}"/);
  assert.equal(action.inputs["kane-cli-version"].default, "latest");
  const step = action.runs.steps.find((s) => s.id === "kane");
  assert.equal(step.env.KANE_CLI_CMD, "${{ inputs.kane-cli != '' && inputs.kane-cli || 'kane-cli' }}");
});

test("the comment header's mascot is the image shipped in this directory", async () => {
  const { MASCOT_URL } = await import("../src/final.mjs");
  const prefix = "https://raw.githubusercontent.com/LambdaTest/kane-cli/main/integrations/github-action/kane-cli-pr/";
  assert.ok(MASCOT_URL.startsWith(prefix), MASCOT_URL);
  assert.ok(readFileSync(join(dir, MASCOT_URL.slice(prefix.length))).length > 0);
});

test("only the pictures job may write to the repository, and it runs none of the PR's code", () => {
  const job = wf.jobs.pictures;
  assert.deepEqual(job.permissions, { contents: "write", "pull-requests": "write" });
  for (const [name, j] of Object.entries(wf.jobs)) if (name !== "pictures") assert.equal(j.permissions, undefined, name);
  assert.equal(job.needs, "kane");
  assert.equal(job.if, "needs.kane.outputs.pictures == 'true'");
  assert.equal(wf.jobs.kane.outputs.pictures, "${{ steps.kane.outputs.pictures }}");
  assert.equal(job.steps.length, 2);
  assert.match(job.steps[0].uses, /^actions\/download-artifact@/);
  assert.equal(job.steps[0].with.name, wf.jobs.kane.steps.find((s) => s.name === "Upload kane-cli's run log").with.name);
  assert.equal(job.steps[1].with.phase, "pictures");
  assert.equal(action.outputs.pictures.value, "${{ steps.kane.outputs.pictures }}");
  assert.doesNotMatch(JSON.stringify(job), /secrets\.|actions\/checkout/);
});
