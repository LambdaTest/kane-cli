// Finds a `@KaneAI` request in a comment body (mirrors kane-github-app/src/mention.ts).

/** The words kane answers to; the first is the one its hints show. @kane-cli stays for repos set up before @KaneAI. */
export const DEFAULT_MENTIONS = ["@KaneAI", "@kane", "@kane-cli"];

const FENCE = /^\s*(```|~~~)/;

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * The text after the first line-leading `mention` (one word or a list), or null when no line starts with it.
 * Fenced code and `>` quoted lines are skipped; the match is case-insensitive and must not
 * be followed by a letter, digit, `_` or `-`. A `:` or `,` right after it is dropped. The
 * result spans the rest of that line plus every following line, trimmed.
 */
export function extractMention(body, mention = DEFAULT_MENTIONS) {
  const names = (Array.isArray(mention) ? mention : [mention]).map(escapeRegExp).join("|");
  const lead = new RegExp(`^\\s*(?:${names})(?![A-Za-z0-9_-])`, "i");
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
