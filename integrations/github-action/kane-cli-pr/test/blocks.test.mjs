// The blocks an answer carries, drawn as GitHub markdown: tables, figures and Mermaid charts with their numbers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderBlocks, unlinkBlocks, MAX_ROWS } from "../src/conversation/blocks.mjs";

const bar = { type: "chart", kind: "bar_chart", title: "Runs by status", source: "t1", x: "status", y: "runs", series: [{ name: "runs", points: [{ x: "passed", y: 14 }, { x: "failed", y: 4 }, { x: "error", y: 1 }] }] };

test("a bar chart is a horizontal Mermaid xychart under its bold title, with its numbers in a table under it", () => {
  const md = renderBlocks([bar]);
  assert.ok(md.startsWith("**Runs by status**\n```mermaid\n---\nconfig:\n  theme: base\n"));
  assert.match(md, /backgroundColor: "transparent"/);
  assert.match(md, /showDataLabel: true\n    chartOrientation: horizontal\n---\nxychart-beta horizontal\n/);
  assert.doesNotMatch(md, /title "/, "no title inside the chart");
  assert.match(md, /x-axis \["passed", "failed", "error"\]/);
  assert.match(md, /y-axis "runs" 0 --> 16/);
  // the failing verdict is its own series, so Mermaid draws it red
  assert.match(md, /plotColorPalette: "#2f81f7, #e5534b"/);
  assert.match(md, /\n    bar \[14, 0, 1\]\n    bar \[0, 4, 0\]\n```/);
  assert.match(md, /<details>\n<summary>The numbers<\/summary>\n\n\| status \| runs \|\n\|---\|---\|\n\| passed \| 14 \|/);
});

test("bars with no failing verdict are one blue series", () => {
  const md = renderBlocks([{ ...bar, series: [{ name: "s", points: [{ x: "Checkout", y: 48 }, { x: "Cart", y: 18 }] }] }]);
  assert.match(md, /\n    bar \[48, 18\]\n```/);
  assert.equal((md.match(/\n    bar /g) ?? []).length, 1);
});

test("a line chart is a Mermaid line", () => {
  const md = renderBlocks([{ ...bar, kind: "line_chart", title: "Pass rate", y: "pass %", series: [{ name: "pass %", points: [{ x: "12-18", y: 60 }, { x: "12-19", y: 67 }] }] }]);
  assert.match(md, /\n    line \[60, 67\]\n/);
});

test("what a chart can't show truly is a table: stacked bars, several series, one point, a negative or a non-number", () => {
  const two = { ...bar, series: [bar.series[0], { name: "other", points: [{ x: "passed", y: 1 }] }] };
  for (const b of [{ ...bar, kind: "stacked_bar_chart" }, two, { ...bar, series: [{ name: "r", points: [{ x: "a", y: 1 }] }] }, { ...bar, series: [{ name: "r", points: [{ x: "a", y: -1 }, { x: "b", y: 2 }] }] }, { ...bar, series: [{ name: "r", points: [{ x: "a", y: "x" }, { x: "b", y: 2 }] }] }]) {
    const md = renderBlocks([b]);
    assert.doesNotMatch(md, /mermaid/, JSON.stringify(b.series));
    assert.match(md, /^\*\*Runs by status\*\*\n\n\| status \|/);
  }
  assert.match(renderBlocks([two]), /\| status \| runs \| other \|\n\|---\|---\|---\|\n\| passed \| 14 \| 1 \|\n\| failed \| 4 \|  \|/);
});

test("a table keeps its row links (https only), escapes pipes, defangs mentions and caps its rows", () => {
  const rows = Array.from({ length: MAX_ROWS + 3 }, (_, i) => [`t-${i}`, i === 0 ? "a | b @octocat <!-- x" : "ok"]);
  const md = renderBlocks([{ type: "table", title: "Tests", source: "t2", columns: ["test", "note"], rows, row_links: ["https://example.test/t-0", "javascript:alert(1)"] }]);
  assert.match(md, /^\*\*Tests\*\*\n\n\| test \| note \|/);
  assert.ok(md.includes("| [t-0](https://example.test/t-0) | a \\| b @\u200Boctocat &lt;!-- x |"));
  assert.ok(md.includes("| t-1 | ok |"), "a non-https link is dropped");
  assert.equal(md.split("\n").filter((l) => /^\| \[?t-/.test(l)).length, MAX_ROWS);
  assert.match(md, /<sub>3 more rows not shown\.<\/sub>/);
});

test("a figure is one bold line; unknown or broken blocks are skipped", () => {
  assert.equal(renderBlocks([{ type: "metric", label: "Pass rate", value: "67%", source: "t3" }, { type: "map" }, null, "x"]), "**Pass rate:** 67%");
  assert.equal(renderBlocks(undefined), "");
});

test("a chart label can't break out of the Mermaid block", () => {
  const md = renderBlocks([{ ...bar, title: 'x"]\n```\n<!-- y', series: [{ name: "r", points: [{ x: '"]; click', y: 1 }, { x: "```", y: 2 }] }] }]);
  const fence = md.split("<details>")[0];
  assert.equal((fence.match(/```/g) ?? []).length, 2, "only the block's own fences");
  assert.doesNotMatch(fence, /<!--/);
});

test("a link that isn't a web address (a turn's step, a relative path) becomes its text; web links stay", () => {
  const text = "See [Runs by status](t1) and [the docs](https://example.test/d), not [x](t9).";
  // t9 is the call that showed the block (present), not its source: still a step, so still plain text
  assert.equal(unlinkBlocks(text, [bar]), "See Runs by status and [the docs](https://example.test/d), not x.");
  assert.equal(unlinkBlocks("[a](https://e.test/t1) [b](t12x) [c](src/x.ts) [d](#4) [e](HTTP://e.test)", []), "[a](https://e.test/t1) b c d [e](HTTP://e.test)");
  assert.equal(unlinkBlocks("[Chart](t2)", []), "Chart");
});
