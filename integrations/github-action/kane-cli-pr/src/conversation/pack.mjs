// The action's tool pack as it is sent: the exact bytes of pack.json (built by npm run pack:register) and
// their sha256.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const body = readFileSync(new URL("./pack.json", import.meta.url), "utf8");

export const PACK = { body, hash: `sha256:${createHash("sha256").update(body, "utf8").digest("hex")}` };
