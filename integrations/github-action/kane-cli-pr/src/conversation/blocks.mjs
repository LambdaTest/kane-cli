// The blocks a turn's answer carries (tables, figures and charts the controller built from a tool's own numbers),
// as GitHub markdown: a table is a markdown table, a figure one bold line, a chart a Mermaid xychart with its numbers
// in a table under it. What a chart can't show truly (stacked bars, several series, too many points) is a table.

/** At most this many blocks in one comment, rows in one table and points in one chart. */
export const MAX_BLOCKS = 6;
export const MAX_ROWS = 50;
export const MAX_POINTS = 30;
const MAX_CELL = 200;
const MAX_LABEL = 40;

const text = (v) => (v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));

/** One table cell: one line, no pipe that would split it, no HTML comment, no mention that pings. */
function cell(v, mention) {
  let s = text(v).replace(/\s+/g, " ").trim();
  if (s.length > MAX_CELL) s = s.slice(0, MAX_CELL - 1) + "…";
  return s
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .replace(/</g, "&lt;")
    .replace(new RegExp(`@(?!${escapeRegExp(String(mention ?? "").replace(/^@/, ""))}(?![A-Za-z0-9_-]))(?=[A-Za-z0-9_-])`, "gi"), "@\u200B");
}

/** render.mjs's defang rule, kept here so the two modules don't import each other. */
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A link only when it is plain https. */
const link = (u) => (typeof u === "string" && /^https:\/\/[^\s()<>]+$/.test(u) ? u : null);

/** A label inside a Mermaid string: no quote, bracket, backtick or line break can end it. */
function label(v) {
  const s = text(v).replace(/[\s"`[\]{}<>;#]+/g, " ").trim();
  return s.length > MAX_LABEL ? s.slice(0, MAX_LABEL - 1) + "…" : s || "-";
}

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

function table(columns, rows, links, mention) {
  const cols = (columns ?? []).map((c) => cell(c, mention));
  if (!cols.length) return null;
  const shown = (rows ?? []).slice(0, MAX_ROWS);
  const lines = [`| ${cols.join(" | ")} |`, `|${cols.map(() => "---").join("|")}|`];
  shown.forEach((r, i) => {
    const cells = cols.map((_, j) => cell(Array.isArray(r) ? r[j] : "", mention));
    const u = link(links?.[i]);
    if (u && cells[0]) cells[0] = `[${cells[0]}](${u})`;
    lines.push(`| ${cells.join(" | ")} |`);
  });
  if ((rows ?? []).length > shown.length) lines.push("", `<sub>${rows.length - shown.length} more rows not shown.</sub>`);
  return lines.join("\n");
}

/** A chart's numbers as a table: the x column, then one column per series. */
function seriesTable(b, mention) {
  const series = b.series ?? [];
  const xs = [];
  for (const s of series) for (const p of s.points ?? []) if (!xs.some((x) => text(x) === text(p.x))) xs.push(p.x);
  const rows = xs.map((x) => [x, ...series.map((s) => (s.points ?? []).find((p) => text(p.x) === text(x))?.y ?? "")]);
  return table([b.x || "", ...series.map((s) => s.name || b.y || "")], rows, null, mention);
}

/** Chart colours: blue, and red for a failing verdict. They read on GitHub light and dark, and apart for colour-blind readers. */
export const BLUE = "#2f81f7";
export const RED = "#e5534b";
const MUTED = "#6e7781";
const FAILING_VERDICT = /^(failed|failing|broken|interrupted)$/i;

/** The chart's look: one theme for both GitHub themes (transparent ground, muted axis text), values on the bars. */
function style(palette, horizontal) {
  return [
    "---",
    "config:",
    "  theme: base",
    "  themeVariables:",
    "    xyChart:",
    '      backgroundColor: "transparent"',
    `      plotColorPalette: "${palette.join(", ")}"`,
    ...["titleColor", "xAxisLabelColor", "yAxisLabelColor", "xAxisTitleColor", "yAxisTitleColor", "xAxisLineColor", "yAxisLineColor", "xAxisTickColor", "yAxisTickColor"].map((k) => `      ${k}: "${MUTED}"`),
    "  xyChart:",
    "    showDataLabel: true",
    ...(horizontal ? ["    chartOrientation: horizontal"] : []),
    "---",
  ];
}

/**
 * A Mermaid xychart for one series of a bar or line chart; null when it would not be true to
 * the numbers. Bars are horizontal (names stay readable) and blue; a bar whose name is a failing
 * verdict is red, drawn as its own series (Mermaid colours by series, not by bar). The title is
 * the comment's bold line, so the chart has none.
 */
function mermaid(b) {
  const series = b.series ?? [];
  if (series.length !== 1 || (b.kind !== "bar_chart" && b.kind !== "line_chart")) return null;
  const points = series[0].points ?? [];
  if (points.length < 2 || points.length > MAX_POINTS || points.some((p) => num(p.y) == null || p.y < 0)) return null;
  const max = Math.max(...points.map((p) => p.y));
  const top = max <= 0 ? 1 : Math.ceil(max * 1.1);
  const bar = b.kind === "bar_chart";
  const red = bar ? points.map((p) => FAILING_VERDICT.test(text(p.x).trim())) : points.map(() => false);
  const lines = bar && red.some(Boolean) && !red.every(Boolean)
    ? [`    bar [${points.map((p, i) => (red[i] ? 0 : p.y)).join(", ")}]`, `    bar [${points.map((p, i) => (red[i] ? p.y : 0)).join(", ")}]`]
    : [`    ${bar ? "bar" : "line"} [${points.map((p) => p.y).join(", ")}]`];
  const palette = red.every(Boolean) && bar ? [RED] : [BLUE, RED];
  return [
    "```mermaid",
    ...style(palette, bar),
    `xychart-beta${bar ? " horizontal" : ""}`,
    `    x-axis [${points.map((p) => `"${label(p.x)}"`).join(", ")}]`,
    `    y-axis "${label(b.y || series[0].name || "")}" 0 --> ${top}`,
    ...lines,
    "```",
  ].join("\n");
}

function render(b, mention) {
  const title = b.title ? `**${cell(b.title, mention)}**` : null;
  if (b.type === "metric") return `**${cell(b.label || b.title || "", mention)}:** ${cell(b.value, mention)}`;
  if (b.type === "table") {
    const t = table(b.columns, b.rows, b.row_links, mention);
    return t && [title, t].filter(Boolean).join("\n\n");
  }
  if (b.type === "chart") {
    const numbers = seriesTable(b, mention);
    if (!numbers) return null;
    const chart = mermaid(b);
    if (!chart) return [title, numbers].filter(Boolean).join("\n\n");
    // the title is the bold line above the chart; no backtick in it, so it can never look like a fence
    return [...(title ? [title.replace(/`/g, "'")] : []), chart, "<details>", "<summary>The numbers</summary>", "", numbers, "", "</details>"].join("\n");
  }
  return null;
}

/**
 * The answer with each link to one of the turn's steps (`[title](t2)`: the tool call a block was built from, or the call
 * that showed it) as plain text: the block itself is drawn under the answer, and on GitHub such a link points nowhere.
 */
export function unlinkBlocks(answer, blocks) {
  const sources = new Set((Array.isArray(blocks) ? blocks : []).map((b) => b?.source).filter((s) => typeof s === "string" && s));
  // and any target that isn't a web address: on a PR comment it resolves against the PR's own URL and breaks
  const step = (target) => sources.has(target) || !/^https?:\/\//i.test(target);
  return String(answer ?? "").replace(/\[([^\]\n]+)\]\(\s*([^)\s]+)\s*\)/g, (m, label, target) => (step(target) ? label : m));
}

/** The turn's blocks as markdown, in order; "" when there are none it can show. */
export function renderBlocks(blocks, mention = "@kane-cli") {
  if (!Array.isArray(blocks)) return "";
  return blocks
    .filter((b) => b && typeof b === "object")
    .slice(0, MAX_BLOCKS)
    .map((b) => {
      try {
        return render(b, mention);
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .join("\n\n");
}
