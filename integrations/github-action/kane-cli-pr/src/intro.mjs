// The note kane leaves when a pull request opens: what the PR changes, how kane is set up for this
// repo, and what to ask. Built here from the PR and the repo's files: no sign-in, no model, no credits.
// `intro: false` in .github/kane-cli.yml turns it off.
import { CONFIG_PATH, ConfigError, parseConfig } from "./config.mjs";
import { HEADER } from "./final.mjs";
import { PROJECT_FILE } from "./conversation/turn.mjs";
import { mentionOf } from "./mention.mjs";

export const INTRO_MARKER = "<!-- kane-cli:pr-intro -->";
/** The pull_request actions the note is posted on (a draft gets it when it is marked ready). */
export const INTRO_ACTIONS = new Set(["opened", "reopened", "ready_for_review"]);
const MAX_FILES_SHOWN = 4;

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const code = (s) => `\`${String(s).replace(/`/g, "ˋ")}\``;

/** The linked project's name from .testmuai/assurance.json; null when absent or unreadable. */
export function projectNameOf(text) {
  try {
    const v = JSON.parse(text);
    const name = typeof v?.projectName === "string" ? v.projectName.trim() : "";
    return name && name.length <= 120 ? name : null;
  } catch {
    return null;
  }
}

/**
 * The intro comment. `pull`: GitHub's pull; `files`: its changed files; `config`: the parsed
 * .github/kane-cli.yml (null when it has a problem, `configError` then says what); `project`: the
 * linked project's name or null.
 */
export function renderIntro({ pull, files = [], config, configError = null, project = null, mention = "@kane-cli" }) {
  const adds = files.reduce((n, f) => n + (f.additions ?? 0), 0);
  const dels = files.reduce((n, f) => n + (f.deletions ?? 0), 0);
  const shown = files.slice(0, MAX_FILES_SHOWN).map((f) => code(f.filename));
  const more = files.length - shown.length;
  const parts = [HEADER, ""];
  parts.push(`kane checks this pull request against your tests. Mention ${code(mention)} in a comment and kane answers in its own comment, which updates as the work goes.`, "");
  parts.push(`**This PR** · ${plural(files.length, "file")} changed · +${adds} −${dels} · into ${code(pull?.base?.ref ?? "main")}`);
  if (shown.length) parts.push(`<sub>${shown.join(" · ")}${more > 0 ? ` · ${more} more` : ""}</sub>`);
  parts.push("", "| Set up | |", "|---|---|");
  parts.push(`| Tests from | ${project ? `the ${code(project)} project` : `no project yet: link one in ${code(PROJECT_FILE)}`} |`);
  if (config) {
    parts.push(`| Policy | ${config.policy ? `${code(config.policy)} judges every run` : "none: runs pass or fail on their tests alone"} |`);
    parts.push(`| After impact | ${config.autoContinue ? "the impacted tests run straight away" : "kane lists the impacted tests and asks before running"} |`);
  } else if (configError) {
    parts.push(`| Settings | ${CONFIG_PATH} has a problem: ${configError.replace(/\|/g, "\\|")} |`);
  }
  parts.push("", "**What you can ask**");
  for (const [ask, why] of [
    ["which tests does this PR impact?", "the tests the change affects, and why"],
    ["does this break anything?", "runs them against this PR's build and judges the policy"],
    ["run the checkout tests", "any test in the project, even one this PR doesn't touch"],
    ["why did the last run fail?", "kane reads the evidence: screenshots, network and console"],
    ["show the results as a chart", "a chart of the latest run"],
  ]) parts.push(`- \`${mention} ${ask}\` · ${why}`);
  parts.push("", `<sub>\`${mention} help\` lists everything · turn this note off with \`intro: false\` in ${code(CONFIG_PATH)}</sub>`);
  parts.push("", INTRO_MARKER);
  return parts.join("\n");
}

/**
 * The intro phase, on a pull_request event: posts the note once per PR unless `intro: false`.
 * deps: {github, log}. Never throws for a GitHub refusal (a fork's read-only token): it logs.
 */
export async function intro(event, env, { github, log = () => {} }) {
  const pull = event?.pull_request;
  if (!pull || !INTRO_ACTIONS.has(event.action)) return log("kane: intro: not a pull request opening");
  if (pull.draft) return log("kane: intro: the PR is a draft; the note comes when it is ready for review");
  let config = null;
  let configError = null;
  try {
    config = parseConfig(await github.getDefaultBranchFile(CONFIG_PATH));
  } catch (e) {
    if (!(e instanceof ConfigError)) throw e;
    configError = e.message;
  }
  if (config && config.intro === false) return log("kane: intro: off (intro: false)");
  const comments = await github.listComments(pull.number);
  if (comments.some((c) => String(c.body ?? "").includes(INTRO_MARKER))) return log("kane: intro: already posted");
  const files = await github.listPullFiles(pull.number).catch(() => []);
  const projectText = await github.getDefaultBranchFile(PROJECT_FILE).catch(() => null);
  const body = renderIntro({ pull, files, config, configError, project: projectText ? projectNameOf(projectText) : null, mention: mentionOf(env) });
  try {
    await github.createComment(pull.number, body);
  } catch (e) {
    log(`::warning::kane-cli couldn't post its note on the PR (the token needs issues: write; a fork's token is read-only): ${e.message}`);
  }
}
