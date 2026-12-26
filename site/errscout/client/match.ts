export interface IndexedPage { id: string; path: string; repo: string; title: string; message: string }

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
