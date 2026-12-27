/** The four things a page's text may contain. Anything richer comes from the run. */
export interface Block { type: "p" | "h2" | "pre"; text: string }

export function parseBody(md: string): Block[] {
  const out: Block[] = [];
  for (const [i, part] of md.split(/^```.*$/m).entries()) {
    if (i % 2 === 1) out.push({ type: "pre", text: part.replace(/^\n|\n$/g, "") });
    else {
      for (const chunk of part.split(/\n{2,}|(?<=^## .*)\n|\n(?=## )/m).map((c) => c.trim()).filter(Boolean)) {
        out.push(chunk.startsWith("## ") ? { type: "h2", text: chunk.slice(3) } : { type: "p", text: chunk.replace(/\n/g, " ") });
      }
    }
  }
  return out;
}
