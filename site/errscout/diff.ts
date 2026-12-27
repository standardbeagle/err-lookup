/** Line diff of the failing and the working script: the fix, as the page shows it. */
export interface DiffLine { op: " " | "-" | "+"; line: string }

/** A trailing comment is not part of the fix. */
const bare = (l: string): string => l.replace(/\s+(\/\/|#) .*$/, "").trimEnd();

export function diffLines(before: string, after: string): DiffLine[] {
  const a = before.split("\n"), b = after.split("\n");
  // common[i][j]: most lines a[i..] and b[j..] can share.
  const common = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  const same = (i: number, j: number): boolean => bare(a[i]!) === bare(b[j]!);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      common[i]![j] = same(i, j) ? common[i + 1]![j + 1]! + 1 : Math.max(common[i + 1]![j]!, common[i]![j + 1]!);
    }
  }
  const out: DiffLine[] = [];
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && same(i, j)) { out.push({ op: " ", line: b[j]! }); i++; j++; }
    else if (i < a.length && (j === b.length || common[i + 1]![j]! >= common[i]![j + 1]!)) out.push({ op: "-", line: a[i++]! });
    else out.push({ op: "+", line: b[j++]! });
  }
  return out;
}
