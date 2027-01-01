// Word rules for when the converse endpoint can't be reached.

export const USAGE = [
  "Here's what kane understands, after `@kane-cli` at the start of a line:",
  "",
  "- **check impact** – which tests this PR's changes affect (`@kane-cli check impact`)",
  "- **go ahead** / **rerun** – run the impacted tests, or rerun the failed ones (`@kane-cli rerun the failed tests`)",
  "- **ask a question** – about this PR and kane's results (`@kane-cli why would this break checkout?`)",
  "- **help** – this list",
].join("\n");

export const COULDNT_READ = "kane couldn't read that right now. Try `@kane-cli go ahead` or `@kane-cli help`.";
/** The same with no linked project: asking again later wouldn't help. */
export const NOT_LINKED_ASK = "kane can't answer questions here yet: that needs a linked Test Manager project. Without one it can test this PR: `@kane-cli check impact`.";

const NONE = { tests: null, policy: null };

/** Asks about what already happened, or not to do something: never a reason to start tests. */
const NOT_AN_ORDER = /^(why|what|how) (did|was|were|is|are)\b(?!.*\b(impact|affect|break))|\b(don'?t|do not)\b|^(please )?(stop|cancel)\b/;

/** An endpoint-shaped answer from plain word rules. `linked`: false when the repository links no project. */
export function fallbackAnswer(words, { linked = true } = {}) {
  const w = String(words ?? "").trim().toLowerCase();
  if (w === "" || /^help[\s.!?]*$/.test(w)) {
    return { understood: "show what kane can do", reply: linked ? USAGE : USAGE.replace(/^- \*\*ask a question.*\n/m, ""), action: "help", args: { ...NONE } };
  }
  const unread = { understood: w.slice(0, 120), reply: linked ? COULDNT_READ : NOT_LINKED_ASK, action: "answer", args: { ...NONE } };
  if (NOT_AN_ORDER.test(w.replace(/’/g, "'"))) return unread;
  if (/\b(go ahead|re-?run|run)\b|^(please )?test\b(?!.*\bresults?\b)/.test(w)) {
    const tests = /fail/.test(w) ? "failed" : "impacted";
    return { understood: `run the ${tests} tests`, reply: `I would run the ${tests} tests on this PR.`, action: "run", args: { tests, policy: null } };
  }
  if (/\b(check|impact|break|affect)/.test(w)) {
    return { understood: "check which tests this PR affects", reply: "I would check which tests this PR's changes affect.", action: "impact", args: { ...NONE } };
  }
  if (/\b(thanks|thank you|ty)\b/.test(w)) {
    return { understood: "thanks", reply: "", action: "none", args: { ...NONE } };
  }
  return unread;
}
