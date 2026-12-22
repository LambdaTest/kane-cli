// The comment's shared pieces: status icons, the quoted ask, GitHub alerts and Try next.

/**
 * The icons load from the ref this action runs at (KANE_ASSETS_REF, the workflow's `@ref`), so a
 * version's comments show that version's icons; `main` when it is unset or not a plain ref.
 */
const assets = () => {
  const ref = process.env.KANE_ASSETS_REF ?? "";
  const at = /^[A-Za-z0-9._/-]{1,100}$/.test(ref) && !ref.includes("..") ? ref : "main";
  return `https://raw.githubusercontent.com/LambdaTest/kane-cli/${at}/integrations/github-action/kane-cli-pr/assets`;
};

/** Status name → icon file and alt text. */
const ICONS = {
  passed: ["passed", "passed"],
  failed: ["failed", "failed"],
  broken: ["failed", "broken"],
  interrupted: ["failed", "interrupted"],
  healed: ["healed", "healed"],
  running: ["running", "running"],
  waiting: ["skipped", "waiting"],
  skipped: ["skipped", "not run"],
  warning: ["warning", "warning"],
};

/** A 14 px line icon for a status; the alt text reads where images don't load. */
export function icon(status) {
  const [file, alt] = ICONS[status] ?? ICONS.warning;
  return `<img src="${assets()}/status-${file}.svg" width="14" height="14" alt="${alt}">`;
}

/** Leading status emoji (progress lines, gate rows) → the matching line icon. */
const EMOJI = [
  ["✅", "passed"],
  ["❌", "failed"],
  ["💥", "broken"],
  ["⏹️", "interrupted"],
  ["🩹", "healed"],
  ["🔄", "running"],
  ["⏳", "waiting"],
  ["⚠️", "warning"],
  ["❔", "warning"],
];
export function iconize(line) {
  const s = String(line ?? "");
  for (const [e, status] of EMOJI) if (s.startsWith(e)) return `${icon(status)}${s.slice(e.length)}`;
  return s;
}

/** A GitHub alert block: NOTE, TIP, IMPORTANT, WARNING or CAUTION. */
export function alert(kind, text) {
  return [`> [!${kind}]`, ...String(text).trim().split(/\r?\n/).map((l) => `> ${l}`)].join("\n");
}

/**
 * The ask, quoted like a GitHub quote reply: who asked in small text, then their words.
 * `who` is shown with its @ broken, so the quote notifies nobody.
 */
export function quoteAsk(who, lines) {
  const by = who ? `<sub><b>@\u200B${who}</b> asked</sub>` : `<sub>asked</sub>`;
  return [`> ${by}`, ">", ...lines.map((l) => `> ${l}`)].join("\n");
}

/** What kane can do, said once under Try next. */
export const CAN_ALSO = "kane can also check impact, run any project test, chart results and explain a policy";

/** Try next: up to 3 [ask, why] pairs, each ask a full copyable `@kane-cli …` line. */
export function tryNext(asks, mention = "@kane-cli") {
  const items = asks.slice(0, 3).map(([ask, why]) => `- \`${mention} ${ask}\`${why ? ` · ${why}` : ""}`);
  return ["**Try next**", ...items, "", `<sub>${CAN_ALSO} · \`${mention} help\`</sub>`].join("\n");
}

/** The one-line Next for short comments. */
export const nextLine = (parts) => `<sub><b>Next</b> · ${parts.join(" · ")}</sub>`;
