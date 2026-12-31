// What a person finds when they open the running app: its first pages, with their text and controls.
// Only opens links (GET), never clicks, and leaves out links that sign out or delete.
import { execFile } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const MAX_PAGES = 8;
const MAX_TEXT = 900;
const MAX_HTML = 2_000_000;
// a word list can't know every link that changes something; it leaves out the usual ones
const UNSAFE = /(log|sign)[\s_-]*(out|off)|session\/(end|destroy)|delete|destroy|remove|clear|cancel|reset|archive|revoke|unsubscribe|disable|deactivate|approve|reject|refund|purge|empty|undo|revert/i;
const unescaped = (s) => s.replace(/&nbsp;/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const plain = (s) => unescaped(s.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
const attr = (tag, name) => unescaped(new RegExp(`\\s${name}="([^"]*)"`, "i").exec(tag)?.[1] ?? "");

/** `html` without its comments, scripts, styles and the like. One pass: a page can hold any number of unclosed ones. */
function visible(html) {
  const opens = /<!--|<(script|style|svg|noscript|template)\b/gi;
  let out = "";
  let from = 0;
  for (let m = opens.exec(html); m; m = opens.exec(html)) {
    out += `${html.slice(from, m.index)} `;
    const close = new RegExp(m[1] ? `</${m[1]}>` : "-->", "gi");
    close.lastIndex = m.index;
    if (!close.exec(html)) return out;
    from = opens.lastIndex = close.lastIndex;
  }
  return out + html.slice(from);
}

function dom(chrome, url) {
  const dir = mkdtempSync(join(tmpdir(), "kane-look-"));
  return new Promise((res) => execFile(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--user-data-dir=${dir}`, "--window-size=1280,900", "--timeout=15000", "--virtual-time-budget=10000", "--dump-dom", url], { timeout: 25_000, maxBuffer: 32 * 1024 * 1024 }, (_e, out) => { rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); res(String(out ?? "").slice(0, MAX_HTML)); }));
}

export function describe(url, html) {
  const body = visible(/<body[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ?? html);
  const links = [...body.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)].map((m) => ({ href: attr(m[0], "href"), text: plain(m[1]) || attr(m[0], "aria-label") })).filter((l) => l.href);
  const buttons = [...body.matchAll(/<(button)\b[^>]*>([\s\S]*?)<\/\1>|<div\b[^>]*role="button"[^>]*>([\s\S]*?)<\/div>/gi)].map((m) => plain(m[2] ?? m[3]) || attr(m[0], "aria-label")).filter(Boolean);
  const fields = [...body.matchAll(/<(input|select|textarea)\b[^>]*>/gi)].filter((m) => attr(m[0], "type") !== "hidden").map((m) => `${attr(m[0], "aria-label") || attr(m[0], "placeholder") || attr(m[0], "name") || attr(m[0], "id")}${attr(m[0], "type") !== "password" && attr(m[0], "value") ? ` (now "${plain(attr(m[0], "value"))}")` : ""}`).filter(Boolean);
  return { url, loaded: /<body\b/i.test(html), text: plain(body), parts: body.split(/<[^>]*>/).map(plain).filter(Boolean), links, buttons: [...new Set(buttons)].slice(0, 40), fields: [...new Set(fields)].slice(0, 30) };
}

/** Two at a time: more browsers at once than a small CI machine can take, and pages come back empty. */
async function lookAt(urls, chrome) {
  const out = [];
  for (let i = 0; i < urls.length; i += 2) out.push(...(await Promise.all(urls.slice(i, i + 2).map(async (u) => describe(u, await dom(chrome, u))))));
  return out;
}

/** The first pages of the running app, one of each kind. */
export async function lookAtApp(url, chrome) {
  const at = (h) => { try { const u = new URL(h, url); u.hash = ""; return u.origin === new URL(url).origin ? u.href : null; } catch { return null; } };
  const first = describe(url, await dom(chrome, url));
  if (!first.text) return [];
  const shape = (u) => new URL(u).pathname.replace(/\/[^/]*\d[^/]*(?=\/|$)/g, "/#"); // one page of each kind
  const seen = new Set([shape(at(url))]);
  const pages = [first];
  for (let i = 0; i < pages.length && pages.length < MAX_PAGES; i++) {
    const next = [];
    for (const l of pages[i].links) { const u = at(l.href); if (u && !UNSAFE.test(l.href + l.text) && !seen.has(shape(u)) && pages.length + next.length < MAX_PAGES) { seen.add(shape(u)); next.push(u); } }
    pages.push(...(await lookAt(next, chrome)).filter((p) => p.text));
  }
  return pages;
}

/** The same pages again, by address. */
export const lookAgain = (pages, chrome) => lookAt(pages.map((p) => p.url), chrome);

export const pagesText = (pages) => pages.map((p) => [`### ${p.url}`, "", p.buttons.length ? `Buttons: ${p.buttons.join(" | ")}` : "", p.fields.length ? `Fields: ${p.fields.join(" | ")}` : "", p.links.length ? `Links: ${[...new Set(p.links.map((l) => l.text).filter(Boolean))].slice(0, 25).join(" | ")}` : "", `Text: ${p.text.slice(0, MAX_TEXT)}`, ""].filter((l, i) => l || i === 1).join("\n")).join("\n");

/** What `a` shows more often than `b` does. */
function less(a, b) {
  const left = new Map();
  for (const x of [...b.parts, ...b.fields]) left.set(x, (left.get(x) ?? 0) + 1);
  return [...a.parts, ...a.fields].filter((x) => {
    const n = left.get(x) ?? 0;
    left.set(x, n - 1);
    return n <= 0;
  });
}

/** What each page shows only without, or only with, the PR. A page that differs between two looks at the same version, or that the browser couldn't load, is left out. */
export function pagesThatDiffer(before, again, after, afterAgain = after) {
  return before.flatMap((b, i) => {
    const [x, a, y] = [again[i], after[i], afterAgain[i]];
    const same = (m, n) => !less(m, n).length && !less(n, m).length;
    if (!x?.text || !a?.loaded || !y?.loaded || !same(b, x) || !same(a, y)) return [];
    const [gone, now] = [less(b, a), less(a, b)];
    return gone.length || now.length ? [{ url: b.url, gone, now }] : [];
  });
}
