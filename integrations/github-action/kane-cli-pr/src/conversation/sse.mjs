// Reads a text/event-stream body into {id, event, data} objects. Comment lines (":") are keep-alives and are
// skipped; an event whose data is not a JSON object is skipped too.

/** Yields each event of `body` (a web ReadableStream of bytes) as it arrives. */
export async function* readSse(body) {
  const decoder = new TextDecoder();
  let buf = "";
  let ev = { id: "", event: "message", data: [] };
  const take = (line) => {
    if (line === "") {
      const done = ev;
      ev = { id: "", event: "message", data: [] };
      if (done.data.length === 0) return null;
      try {
        const data = JSON.parse(done.data.join("\n"));
        if (data === null || typeof data !== "object" || Array.isArray(data)) return null;
        return { id: done.id, event: done.event, data };
      } catch {
        return null;
      }
    }
    if (line.startsWith(":")) return null;
    const i = line.indexOf(":");
    const field = i < 0 ? line : line.slice(0, i);
    let value = i < 0 ? "" : line.slice(i + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "id") ev.id = value;
    else if (field === "event") ev.event = value;
    else if (field === "data") ev.data.push(value);
    return null;
  };
  for await (const chunk of body) {
    buf += decoder.decode(chunk, { stream: true });
    let i;
    while ((i = buf.search(/\r\n|\r|\n/)) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + (buf.startsWith("\r\n", i) ? 2 : 1));
      const out = take(line);
      if (out) yield out;
    }
  }
  buf += decoder.decode();
  if (buf) take(buf);
  const last = take("");
  if (last) yield last;
}
