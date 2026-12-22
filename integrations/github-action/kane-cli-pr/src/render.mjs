// kane's comments on the PR, one per request: the working comment while it runs, then the
// result (latest answer, current picture, hidden state). The PR thread is the history.
import { asMention } from "./mention.mjs";
import { caseRef } from "./cases.mjs";
import { MARKER, writeState } from "./state.mjs";
import { HEADER, splitCard } from "./final.mjs";
import { renderBlocks, unlinkBlocks } from "./conversation/blocks.mjs";
import { alert, iconize, iconizeAll, nextLine, quoteAsk, tryNext } from "./look.mjs";

export { HEADER };

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Breaks every @-mention with a zero-width space so model or PR text notifies nobody.
 * The one exception is the `mention` token itself (case-insensitive, as a whole token):
 * it isn't a GitHub account, so it pings nobody, and kane's `@kane-cli …` hints stay copyable.
 */
export function defang(text, mention = "@kane-cli") {
  const name = escapeRegExp(mention.replace(/^@/, ""));
  return String(text ?? "").replace(new RegExp(`@(?!${name}(?![A-Za-z0-9_-]))(?=[A-Za-z0-9_-])`, "gi"), "@\u200B");
}

/** Defanged, and unable to open an HTML comment (so never a fake state block). */
function safe(text, mention) {
  // kane's answer and the fallback lines name the repo's own trigger word
  return defang(asMention(text, mention), mention).replace(/<!--/g, "&lt;!--");
}

/** One line of defanged text, at most `max` chars (ends in … when cut). */
export const oneLine = (text, max, mention) => {
  const s = safe(text, mention).replace(/\s+/g, " ").trim();
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
};

/** The ask as a quote reply; `who` is the asker's login, shown with its @ broken. */
const quote = (who, text, mention) => quoteAsk(who && /^[A-Za-z0-9-]+$/.test(who) ? who : null, safe(text, mention).trim().split(/\r?\n/));

/** Try next under an answer that ran nothing. */
export const ANSWER_ASKS = [
  ["check impact", "which tests this change affects"],
  ["does this break anything?", "run the impacted tests and judge"],
];

/** Said under the reply when the conversation could not answer and the word rules did. */
export const FALLBACK_NOTE = "<sub>kane's reader was unavailable; matched by keywords.</sub>";

/** How much of the ask a progress line may quote. */
export const MAX_WORKING = 120;

/**
 * A request's working comment: the header, the quoted ask, kane's answer so far, the Working
 * note and the progress list (one line per test while tests run, status icons), then the hidden
 * state (copied forward). It mentions nobody: the result is what notifies.
 */
export function renderWorking({ asked, askedBy = null, progress = [], state, mention = "@kane-cli", answer = null }) {
  const parts = [HEADER, "", quote(askedBy, asked, mention), ""];
  // kane's answer so far (a task it started): what it said it would do, above the live progress
  if (answer && String(answer).trim()) parts.push(iconizeAll(safe(answer, mention).trim()), "");
  parts.push(alert("NOTE", "**Working on it…** This comment updates as each step finishes."));
  const lines = progress.filter((l) => String(l ?? "").trim());
  if (lines.length) parts.push("", ...lines.map((l) => `- ${iconize(oneLine(l, 300, mention))}`));
  parts.push("", nextLine(["results land in this comment", `\`${mention} help\``]));
  parts.push("", MARKER, writeState(state));
  return parts.join("\n");
}

/**
 * A request's result: the header, the quoted ask, the verdict alert (a judged run), then kane's
 * answer opening with a live @asker (the one notification; null mentions nobody). `askedBy` names
 * who asked in the quote without notifying. `mention` is the configured mention word; it alone is
 * left live in the text. `fallback` adds FALLBACK_NOTE under the answer. `report` (a run's
 * scorecard and sections, final.mjs) replaces the picture and the answer's Try next.
 */
export function renderComment({ asker, askedBy = asker, latest, picture, state, mention = "@kane-cli", fallback = false, report = null, verdict = null, cases = state?.impacted ?? [] }) {
  const who = asker == null ? "" : `${/^[A-Za-z0-9-]+$/.test(asker) ? `@${asker}` : safe(asker, mention)} `;
  // a run's scorecard floats top right, beside the ask, the alert and the answer
  const [card, rest] = report ? splitCard(safe(report, mention).trim()) : [null, null];
  const parts = [HEADER, ""];
  if (card) parts.push(card, "");
  parts.push(quote(askedBy, latest.asked, mention), "");
  if (verdict) parts.push(verdict, "");
  const answer = linkCases(iconizeAll(safe(unlinkBlocks(latest.reply, latest.blocks), mention).trim()), cases);
  parts.push(`${who}${report ? leadOf(answer) : answer}`);
  if (fallback) parts.push(FALLBACK_NOTE);
  // the tables, figures and charts the conversation built from the tools' own numbers, under the answer
  const blocks = renderBlocks(latest.blocks, mention);
  if (blocks) parts.push("", blocks);
  if (report) parts.push("", rest);
  else {
    if (picture) parts.push("", `**Current picture** · ${safe(picture, mention).trim()}`);
    parts.push("", tryNext(ANSWER_ASKS, mention));
  }
  parts.push("", MARKER, writeState(state));
  return parts.join("\n");
}

/**
 * Above a run report the answer keeps its first paragraph; the rest (kane often lists each test
 * again, which the report already shows) is folded.
 */
function leadOf(answer) {
  const [first, ...more] = answer.split(/\n\s*\n/);
  const rest = more.join("\n\n").trim();
  return rest ? [first, "", "<details>", "<summary>More from kane</summary>", "<br>", "", rest, "", "</details>"].join("\n") : first;
}

/**
 * kane's answer names tests by their project ids (`t-9`); where a test's Test Manager case is
 * known the id becomes the linked case (TC-123), as the team knows it.
 */
export function linkCases(text, rows) {
  const refs = new Map((rows ?? []).flatMap((r) => (r?.test && caseRef(r) ? [[String(r.test).toLowerCase(), caseRef(r)]] : [])));
  if (refs.size === 0) return text;
  // a code span holding only the id, or the bare id as a word; never inside a link or another code span
  return String(text).replace(/`([A-Za-z]+-\d+)`|(?<![\w/\[(.-])([A-Za-z]+-\d+)(?![\w\]-])/g, (m, coded, bare) => refs.get(String(coded ?? bare).toLowerCase()) ?? m);
}
