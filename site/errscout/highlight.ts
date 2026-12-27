/** Just enough syntax colour for scripts of twenty lines: comments, strings, numbers and keywords, one line at a time. */
export type Token = [kind: "" | "c" | "s" | "n" | "k", text: string];

const words = (s: string): Set<string> => new Set(s.split(" "));
const JS = words("import from export default const let var function return if else for of in new await async class extends try catch finally throw typeof null undefined true false this super");
const LANGUAGES: Record<string, { comment: string; keywords: Set<string> }> = {
  js: { comment: "//", keywords: JS }, mjs: { comment: "//", keywords: JS }, cjs: { comment: "//", keywords: JS },
  jsx: { comment: "//", keywords: JS }, ts: { comment: "//", keywords: JS }, tsx: { comment: "//", keywords: JS },
  py: { comment: "#", keywords: words("import from as def return if elif else for in with try except finally raise class None True False not and or is lambda print pass while yield async await") },
  java: { comment: "//", keywords: words("import package public private protected static final void class interface record new return if else for try catch finally throw throws var int long boolean null true false this super extends implements") },
  php: { comment: "//", keywords: words("use namespace function return if else foreach as new class public private static echo try catch throw null true false fn require") },
  sh: { comment: "#", keywords: words("if then else fi for do done cd export set exit echo") },
};

export function highlight(line: string, file = ""): Token[] {
  const lang = LANGUAGES[file.split(".").pop() ?? ""];
  if (!lang) return [["", line]];
  const comment = lang.comment === "//" ? "(?<!:)\\/\\/.*" : "(?<=^|\\s)#.*";
  const re = new RegExp(`(${comment})|("(?:[^"\\\\]|\\\\.)*"|'(?:[^'\\\\]|\\\\.)*'|\`[^\`]*\`)|(?<![\\w.$-])(\\d[\\d_.]*)\\b|([A-Za-z_$][\\w$]*)`, "g");
  const out: Token[] = [];
  const push = (kind: Token[0], text: string): void => {
    const last = out.at(-1);
    if (last && last[0] === kind) last[1] += text;
    else if (text) out.push([kind, text]);
  };
  let at = 0;
  for (const m of line.matchAll(re)) {
    push("", line.slice(at, m.index));
    push(m[1] ? "c" : m[2] ? "s" : m[3] ? "n" : lang.keywords.has(m[4]!) ? "k" : "", m[0]);
    at = m.index + m[0].length;
  }
  push("", line.slice(at));
  return out;
}
