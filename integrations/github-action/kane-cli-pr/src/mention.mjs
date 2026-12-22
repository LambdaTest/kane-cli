// Finds a `@kane-cli` request in a comment body (mirrors kane-github-app/src/mention.ts).

/** The words kane can answer to: a repo picks one (the action's `mention` input). The first is the default. */
export const MENTIONS = ["@kane-cli", "@KaneAI"];
export const DEFAULT_MENTION = MENTIONS[0];

/** The trigger word for `env.KANE_MENTION`, in its own spelling; the default when unset or not one of MENTIONS. */
export function mentionOf(env = {}) {
  const v = String(env.KANE_MENTION ?? "").trim().toLowerCase();
  return MENTIONS.find((m) => m.toLowerCase() === v) ?? DEFAULT_MENTION;
}

/** True when KANE_MENTION is set to something kane can't answer to (the run warns and uses the default). */
export const unknownMention = (env = {}) => String(env.KANE_MENTION ?? "").trim() !== "" && !MENTIONS.some((m) => m.toLowerCase() === String(env.KANE_MENTION).trim().toLowerCase());

const WORD = new RegExp(`(?<![A-Za-z0-9_-])(?:${MENTIONS.map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![A-Za-z0-9_-])`, "gi");

/** Every trigger word in `text` (kane's answer, the fallback lines) written as `mention`, so a comment names one word. */
export const asMention = (text, mention = DEFAULT_MENTION) => String(text ?? "").replace(WORD, mention);

const FENCE = /^\s*(```|~~~)/;

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * The text after the first line-leading `mention`, or null when no line starts with it.
 * Fenced code and `>` quoted lines are skipped; the match is case-insensitive and must not
 * be followed by a letter, digit, `_` or `-`. A `:` or `,` right after it is dropped. The
 * result spans the rest of that line plus every following line, trimmed.
 */
export function extractMention(body, mention = "@kane-cli") {
  const lead = new RegExp(`^\\s*${escapeRegExp(mention)}(?![A-Za-z0-9_-])`, "i");
  const lines = String(body ?? "").split(/\r?\n/);
  let inFence = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (FENCE.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence || /^\s*>/.test(line)) continue;
    const match = lead.exec(line);
    if (!match) continue;
    const rest = [line.slice(match[0].length), ...lines.slice(i + 1)].join("\n");
    return rest.trim().replace(/^[:,]\s*/, "");
  }
  return null;
}
