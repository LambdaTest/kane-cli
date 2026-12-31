// Screenshots of the first thing the PR breaks, without and with the PR. The run phase takes them from the
// evidence packs; the "pictures" phase, in a job of its own, uploads them and adds them to kane's comment.
import { icon } from "./look.mjs";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const SIDES = ["before", "after"];
const MAX_BYTES = 5 * 1024 * 1024;
const ASSET = /^https:\/\/github\.com\/user-attachments\/assets\/[\w-]+$/;

/** Where the pictures go in the comment. Shows nothing until the pictures job fills it. */
export const placeFor = (runId) => `<a name="kane-pictures-${/^\d+$/.test(String(runId ?? "")) ? runId : 0}"></a>`;

/** A test's screens in an evidence pack, in order: {step, file}. A step's folder is <order>-<step>-<action>. */
function screens(testDir) {
  const steps = join(testDir, "steps");
  if (!existsSync(steps)) return [];
  return readdirSync(steps).map((d) => /^(\d+)-(\d+)-\d+$/.exec(d)).filter(Boolean)
    .map((m) => ({ order: Number(m[1]), step: Number(m[2]), file: join(steps, m[0], "screenshot.jpg") }))
    .filter((s) => existsSync(s.file)).sort((a, b) => a.order - b.order);
}

/** The last screen with the PR, and the last one of the same step without it; null when either is missing. */
export function pair(beforeDir, afterDir) {
  if (!beforeDir || !afterDir) return null;
  const after = screens(afterDir).at(-1);
  const before = after && screens(beforeDir).filter((s) => s.step === after.step).at(-1);
  return before ? { before: before.file, after: after.file } : null;
}

// Runs in Chrome: cuts both screens to the part that differs, with room around it, so text stays readable
// in a comment. Prints two data URLs, or "same" when nothing differs. All of it inside the load event, with
// nothing awaited: --dump-dom prints the page once that event is over.
const CUT = `const cut = () => {
  const [a, b] = ["before", "after"].map((id) => document.getElementById(id));
  if (!a.naturalWidth || !b.naturalWidth) throw new Error("a screenshot did not load");
  const draw = (i, x, y, w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.drawImage(i, -x, -y); return c; };
  const W = Math.max(a.naturalWidth, b.naturalWidth), H = Math.max(a.naturalHeight, b.naturalHeight);
  const [p, q] = [a, b].map((i) => draw(i, 0, 0, W, H).getContext("2d").getImageData(0, 0, W, H).data);
  let l = W, t = H, r = -1, d = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = (y * W + x) * 4; if (Math.abs(p[k] - q[k]) + Math.abs(p[k + 1] - q[k + 1]) + Math.abs(p[k + 2] - q[k + 2]) > 90) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); d = Math.max(d, y); } }
  if (r < 0) return "same";
  const span = (from, to, least, all) => { const n = Math.min(all, Math.max(least, to - from + 81)); return [Math.max(0, Math.min(all - n, Math.round((from + to - n) / 2))), n]; };
  const [x, w] = span(l, r, 800, W), [y, h] = span(t, d, 450, H);
  return [a, b].map((i) => draw(i, x, y, w, h).toDataURL("image/png")).join(" ");
};
addEventListener("load", () => {
  let s;
  try { s = cut(); } catch (e) { s = "error " + e.message; }
  document.body.textContent = "cut:" + s + ":cut";
});`;

/** Cuts the pair with the Chrome the tests ran in; the whole screens when that fails, null when they look the same. */
export async function cut(files, dir, { chrome, log = () => {} }) {
  const page = join(dir, "cut.html");
  const img = (side) => `<img id="${side}" src="data:image/jpeg;base64,${readFileSync(files[side]).toString("base64")}">`;
  try {
    writeFileSync(page, `<!doctype html><body>${SIDES.map(img).join("")}<script>${CUT}</script></body>`);
    const out = await new Promise((res, rej) => execFile(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--user-data-dir=${join(dir, "chrome")}`, "--dump-dom", `file://${page}`], { timeout: 60_000, killSignal: "SIGKILL", maxBuffer: 64 * 1024 * 1024 }, (e, stdout) => (e ? rej(e) : res(stdout))));
    const said = /cut:([\s\S]*?):cut/.exec(out.replace(/<script>[\s\S]*?<\/script>/g, ""))?.[1] ?? "no answer";
    if (said === "same") return null;
    const urls = said.split(" ");
    if (urls.length !== 2 || !urls.every((u) => u.startsWith("data:image/png;base64,"))) throw new Error(said.slice(0, 120));
    return Object.fromEntries(SIDES.map((s, i) => [s, { ext: "png", bytes: Buffer.from(urls[i].split(",")[1], "base64") }]));
  } catch (e) {
    log(`kane: couldn't cut the screenshots (${String(e.message).slice(0, 160)}); using them whole`);
    return Object.fromEntries(SIDES.map((s) => [s, { ext: "jpg", bytes: readFileSync(files[s]) }]));
  }
}

/** Saves a broken test's two screens in `dir`. False, with the reason in the log, when there is nothing to show. */
export async function savePictures({ beforeDir, afterDir, dir, chrome, log = () => {} }) {
  const work = `${dir}-work`;
  try {
    const files = pair(beforeDir, afterDir);
    if (!files) return log("kane: no screenshots of the same step on both versions, so the comment has no pictures"), false;
    mkdirSync(work, { recursive: true });
    const pictures = await cut(files, work, { chrome, log });
    if (!pictures) return log("kane: the page looks the same on both versions, so the comment has no pictures"), false;
    mkdirSync(dir, { recursive: true });
    for (const s of SIDES) writeFileSync(join(dir, `${s}.${pictures[s].ext}`), pictures[s].bytes);
    return true;
  } catch (e) {
    log(`kane: couldn't prepare the screenshots: ${String(e.message).slice(0, 200)}`);
    return false;
  } finally {
    rmSync(work, { recursive: true, force: true, maxRetries: 3 });
  }
}

/** Uploads one picture to the PR and returns its address, readable by whoever can read the repository. */
async function upload(github, { repoId, number, name, type, bytes, fetchImpl }) {
  const { data } = await github.request("POST", `/repositories/${repoId}/pulls/${number}/artifacts/attachment-uploads`, { body: { name, size: bytes.length, content_type: type } });
  if (!data?.upload_token) throw new Error("GitHub gave no upload token");
  const q = new URLSearchParams({ name, content_type: type, repository_id: String(repoId), upload_token: data.upload_token });
  const res = await fetchImpl(`https://uploads.github.com/user-attachments/assets?${q}`, { method: "POST", headers: { authorization: `Bearer ${github.token}`, accept: "application/vnd.github+json", "content-type": "application/octet-stream" }, body: bytes });
  if (!res.ok) throw new Error(`GitHub answered ${res.status} to the upload`);
  const url = (await res.json())?.url;
  if (!ASSET.test(url ?? "")) throw new Error("GitHub gave no address for the upload");
  return url;
}

const table = (urls) => [`| ${icon("passed")} Without this PR | ${icon("failed")} With this PR |`, "|---|---|", `| ${SIDES.map((s) => `<img src="${urls[s]}" width="400" alt="the page ${s === "before" ? "without" : "with"} this PR">`).join(" | ")} |`].join("\n");

/**
 * The "pictures" phase. Its files come from the job that ran the PR's code, so nothing in them is
 * trusted: the PR and the run come from GitHub, only two image files are read, and only kane's own
 * comment for this run changes, at the place left for them. A failure leaves the comment as it is.
 */
export async function addPictures(event, env, { github, log = () => {}, fetchImpl = fetch }) {
  const number = event?.issue?.number ?? event?.pull_request?.number;
  const place = placeFor(env.GITHUB_RUN_ID);
  try {
    const files = SIDES.map((s) => ["png", "jpg"].map((ext) => ({ s, ext, path: join(env.KANE_PICTURES_PATH || "", `${s}.${ext}`) })).find((f) => existsSync(f.path)));
    if (!files.every(Boolean)) return log("kane: no pictures to add");
    const comment = (await github.listComments(number)).filter((c) => c.user?.type === "Bot" && c.body?.includes(place)).at(-1);
    if (!comment) return log("kane: no comment of this run to add pictures to");
    const urls = {};
    for (const f of files) {
      if (statSync(f.path).size > MAX_BYTES) throw new Error(`the ${f.s} picture is too big`);
      const bytes = readFileSync(f.path);
      const real = f.ext === "png" ? bytes.subarray(1, 4).toString("latin1") === "PNG" : bytes[0] === 0xff && bytes[1] === 0xd8;
      if (!real) throw new Error(`the ${f.s} picture isn't an image`);
      urls[f.s] = await upload(github, { repoId: env.GITHUB_REPOSITORY_ID, number, name: `kane-${f.s}.${f.ext}`, type: f.ext === "png" ? "image/png" : "image/jpeg", bytes, fetchImpl });
    }
    await github.updateComment(comment.id, comment.body.replace(place, () => table(urls)));
    log(`kane: #${number} pictures added to the comment`);
  } catch (e) {
    log(`::warning::kane couldn't add the screenshots to its comment (${String(e.message).slice(0, 300)}). They are in the evidence pack.`);
  }
}
