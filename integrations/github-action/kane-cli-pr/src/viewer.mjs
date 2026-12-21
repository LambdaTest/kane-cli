// The evidence pack as a GitHub PR artifact: the public Evidence Viewer (fetched from its site at run
// time, never kept in this repo) inlined with the pack into one page that runs inside the artifact.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { EVIDENCE_VIEWER } from "./final.mjs";

/** GitHub accepted 10 MB and hung at 26 MB; the viewer itself is about 2.4 MB. */
export const MAX_VIEWER_BYTES = 9.5 * 1024 * 1024;
export const VIEWER_ARTIFACT = "kane-evidence-viewer";

/** One artifact per workflow run: kane-evidence-viewer-<run id>-<attempt>. */
export function viewerArtifactName({ runId, attempt } = {}) {
  return /^\d+$/.test(String(runId ?? "")) ? `${VIEWER_ARTIFACT}-${runId}-${/^\d+$/.test(String(attempt ?? "")) ? attempt : 1}` : VIEWER_ARTIFACT;
}

// The artifact runs the page in a sandboxed srcdoc frame with a null origin: storage throws, blob:
// URLs don't load and history calls throw. Each gets a working stand-in before the viewer starts.
const SHIM = `(()=>{
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),clear:()=>m.clear(),key:i=>[...m.keys()][i]??null,get length(){return m.size}}};
for(const k of["localStorage","sessionStorage"]){try{window[k].getItem("x")}catch{Object.defineProperty(window,k,{configurable:true,value:mem()})}}
for(const k of["pushState","replaceState"])history[k]=()=>{};
const parts=new WeakMap(),B=window.Blob;
function Blob(p,o){const b=new B(p,o);parts.set(b,p||[]);return b}
Blob.prototype=B.prototype;Object.setPrototypeOf(Blob,B);window.Blob=Blob;
const bytesOf=(p)=>typeof p==="string"?new TextEncoder().encode(p):p instanceof ArrayBuffer?new Uint8Array(p):ArrayBuffer.isView(p)?new Uint8Array(p.buffer,p.byteOffset,p.byteLength):parts.has(p)?flat(parts.get(p)):null;
const flat=(ps)=>{const bs=ps.map(bytesOf);if(bs.some(b=>!b))return null;const n=bs.reduce((a,b)=>a+b.length,0),u=new Uint8Array(n);let o=0;for(const b of bs){u.set(b,o);o+=b.length}return u};
const b64=(u)=>{let s="";for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s)};
const cou=URL.createObjectURL.bind(URL);
URL.createObjectURL=(b)=>{const u=parts.has(b)?flat(parts.get(b)):null;return u?"data:"+(b.type||"application/octet-stream")+";base64,"+b64(u):cou(b)};
URL.revokeObjectURL=()=>{};
})();`;

// Opens the embedded pack through the landing page's own file picker, as if the user had chosen it.
const loader = (name) => `(()=>{
const bin=atob(document.getElementById("kane-pack").textContent.trim()),u=new Uint8Array(bin.length);
for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
const file=new File([u],${inlineSafe(JSON.stringify(name))},{type:"application/zip"});
let tries=0;const t=setInterval(()=>{
const input=document.querySelector('input[type="file"]');
if(!input&&tries++<150)return;clearInterval(t);if(!input)return;
const dt=new DataTransfer();dt.items.add(file);input.files=dt.files;
input.dispatchEvent(new Event("change",{bubbles:true}));
},100);
})();`;

const SCRIPT = /<script defer="defer" src="([^"]+)"><\/script>/g;
const STYLE = /<link href="([^"]+\.css)" rel="stylesheet">/g;
// A closing tag or a comment opener inside inlined code would end or change the element around it.
const inlineSafe = (text) => text.replace(/<\/(script|style)/gi, "<\\/$1").replace(/<!--/g, "<\\!--");
const assetOf = (assets, href) => {
  const text = assets.get(href);
  if (typeof text !== "string") throw new Error(`the evidence viewer's ${href} wasn't fetched`);
  return inlineSafe(text);
};

/** The viewer's index page, scripts and stylesheets from its site: {index, assets: Map(href → text)}. */
export async function fetchViewer({ base = EVIDENCE_VIEWER, fetchImpl = fetch } = {}) {
  const get = async (url) => {
    const res = await fetchImpl(url);
    if (!res.ok) throw new Error(`the evidence viewer answered ${res.status} for ${new URL(url).pathname}`);
    return res.text();
  };
  const index = await get(base);
  const hrefs = [...index.matchAll(SCRIPT), ...index.matchAll(STYLE)].map((m) => m[1]);
  if (!hrefs.some((h) => h.endsWith(".js"))) throw new Error("the evidence viewer page has no script to inline");
  const assets = new Map();
  for (const href of hrefs) assets.set(href, await get(new URL(href, base).href));
  return { index, assets };
}

/** One self-contained page: an outer page with no script and the viewer plus pack in a srcdoc frame. */
export function viewerPage({ index, assets }, pack, packName) {
  const scripts = [...index.matchAll(SCRIPT)].map((m) => `<script>${assetOf(assets, m[1])}</script>`).join("");
  const inner = index
    .replace(/<link[^>]+rel="(icon|apple-touch-icon|manifest)"[^>]*>/g, "")
    .replace(SCRIPT, "")
    .replace(STYLE, (_, href) => `<style>${assetOf(assets, href)}</style>`)
    .replace("<head>", () => `<head><script>${SHIM}</script>`)
    .replace("</body>", () => `<script type="text/plain" id="kane-pack">${pack.toString("base64")}</script>${scripts}<script>${loader(packName)}</script></body>`);
  // the frame can't load anything from the viewer's site: a stylesheet left as a link would be missing
  if (/<link\b[^>]*\brel=["']?stylesheet/i.test(inner)) throw new Error("the evidence viewer page has a stylesheet that wasn't inlined");
  const attr = inner.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  return `<!doctype html><html><head><meta charset="utf-8"><title>Kane CLI evidence</title><style>html,body{margin:0;height:100%}iframe{display:block;width:100%;height:100vh;min-height:900px;border:0}</style></head><body><iframe title="Kane CLI evidence" srcdoc="${attr}"></iframe></body></html>`;
}

/**
 * Publishes the pack as the PR's evidence viewer artifact and returns its page URL, or null when the
 * page would be too big. Any failure throws; the caller keeps the result without the viewer link.
 */
export async function publishViewer({ github, number, headSha, packPath, runId, runAttempt, server = "https://github.com", fetchViewerImpl = fetchViewer, log = () => {} }) {
  const page = viewerPage(await fetchViewerImpl(), readFileSync(packPath), basename(packPath));
  const body = { type: "embedded_html", body: page, ...(/^[0-9a-f]{40}([0-9a-f]{24})?$/.test(headSha ?? "") ? { commit_oid: headSha } : {}) };
  // the limit is on the request GitHub receives: the page JSON-escaped inside the body
  const bytes = Buffer.byteLength(JSON.stringify(body));
  if (bytes > MAX_VIEWER_BYTES) {
    log(`kane: #${number} evidence viewer skipped: ${(bytes / 1048576).toFixed(1)} MB is over the artifact limit`);
    return null;
  }
  const name = viewerArtifactName({ runId, attempt: runAttempt });
  const { data } = await github.request("PUT", `/repos/${github.repo}/pulls/${number}/artifacts/${name}`, { body });
  if (data?.number == null) throw new Error("GitHub returned no artifact number");
  return `${server.replace(/\/$/, "")}/${github.repo}/pull/${number}/artifacts/${data.number}`;
}
