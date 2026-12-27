export interface IndexedPage { id: string; path: string; repo: string; title: string; message: string; project?: string; key?: string; description?: string; ran?: boolean }

const words = (s: string): string[] => s.toLowerCase().match(/[a-z0-9]+/g) ?? [];

/**
 * Published pages for a pasted error, best first. Scores the share of the
 * page's own message found in the query, or of the query found in the page, so
 * a long stack trace and a three-word search both work.
 */
export function matchPages(query: string, pages: IndexedPage[], min = 0.6): IndexedPage[] {
  const q = new Set(words(query));
  if (q.size === 0) return [];
  return pages
    .map((page) => {
      const message = new Set(words(page.message));
      const all = new Set([...message, ...words(page.title), ...words(page.repo)]);
      const inQuery = [...message].filter((w) => q.has(w)).length / Math.max(message.size, 1);
      const inPage = [...q].filter((w) => all.has(w)).length / q.size;
      return { page, score: Math.max(inQuery, inPage) };
    })
    .filter((x) => x.score >= min)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10)
    .map((x) => x.page);
}

/** The line of a pasted trace that says what went wrong, or the only line there is. */
export function errorLine(trace: string): string {
  const lines = trace.split("\n").map((l) => l.trim()).filter(Boolean);
  const frame = /^(at\s|File "|\.\.\.|[\^~|]+$|npm (ERR!|error) (code|path|A complete log))/;
  const score = (l: string): number =>
    frame.test(l) ? -1
      : /^(?:Uncaught |Caused by: |\w+ )?[\w$.]*(?:Error|Exception)\b.*:/.test(l) ? 3
        : /\b(error|fatal|failed|exception|cannot|can't|unable)\b/i.test(l) ? 2 : 0;
  // Python puts the error last and Java puts the root cause last, so a later line wins a tie, except between plain lines.
  return lines.reduce((best, l) => (score(l) > 0 && score(l) >= score(best) ? l : best), lines[0] ?? "");
}

/** The part of an error other people's copies share: no paths, ids, addresses or quoted values. */
export function searchTerms(line: string): string {
  return line
    .replace(/^(?:Uncaught |Caused by: )/, "")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/(?:[A-Za-z]:)?(?:[\\/][\w.@~+-]+){2,}[\\/]?(?::\d+)*/g, " ")
    // A quoted plain word, like 'NoneType', is part of the message. Anything with a digit, dot, space or slash is a value.
    .replace(/(["'`])([^"'`]*)\1/g, (all, _q, inner: string) => (/^[A-Za-z_]+$/.test(inner) ? all : " "))
    .replace(/\b(?:0x)?[0-9a-f]{8,}\b|\b\d{2,}\b/gi, " ")
    .replace(/\s+/g, " ").trim().slice(0, 160);
}
