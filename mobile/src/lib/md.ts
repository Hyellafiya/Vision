/** A small Markdown parser for model answers. Raw HTML is shown as text, never run. */
export type Span = { text: string; bold?: boolean; code?: boolean; link?: string; cite?: number };
export type Block =
  | { type: "p" | "h"; spans: Span[] }
  | { type: "li"; marker: string; spans: Span[] }
  | { type: "code"; lang: string; text: string };

export function spans(line: string): Span[] {
  const out: Span[] = [];
  const re = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\[(\d{1,3})\]|(https?:\/\/[^\s)]+)/g;
  let at = 0;
  for (let m = re.exec(line); m; m = re.exec(line)) {
    if (m.index > at) out.push({ text: line.slice(at, m.index) });
    if (m[1]) out.push({ text: m[1], bold: true });
    else if (m[2]) out.push({ text: m[2], code: true });
    else if (m[3]) out.push({ text: m[3], link: m[4] });
    else if (m[5]) out.push({ text: m[5], cite: Number(m[5]) });
    else out.push({ text: m[6], link: m[6] });
    at = re.lastIndex;
  }
  if (at < line.length) out.push({ text: line.slice(at) });
  return out;
}

export function parse(source: string): Block[] {
  const blocks: Block[] = [];
  const lines = source.split("\n");
  let para: string[] = [];
  const flush = () => { if (para.length) blocks.push({ type: "p", spans: spans(para.join(" ")) }); para = []; };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = line.match(/^\s*```(\w*)/);
    const heading = line.match(/^#{1,6}\s+(.*)/);
    const item = line.match(/^\s*(?:([-*])|(\d+)\.)\s+(.*)/);
    if (fence) {
      flush();
      const code: string[] = [];
      while (++i < lines.length && !/^\s*```\s*$/.test(lines[i])) code.push(lines[i]);
      blocks.push({ type: "code", lang: fence[1], text: code.join("\n") });
    } else if (line.trim().startsWith("|")) { // tables are kept aligned in a scrollable block
      flush();
      const rows = [line];
      while (lines[i + 1]?.trim().startsWith("|")) rows.push(lines[++i]);
      blocks.push({ type: "code", lang: "table", text: rows.join("\n") });
    } else if (heading) { flush(); blocks.push({ type: "h", spans: spans(heading[1]) }); }
    else if (item) { flush(); blocks.push({ type: "li", marker: item[2] ? `${item[2]}.` : "•", spans: spans(item[3]) }); }
    else if (!line.trim()) flush();
    else para.push(line.trim());
  }
  flush();
  return blocks;
}
