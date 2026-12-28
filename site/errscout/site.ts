/** What makes ErrScout ErrScout. Safe to import from pages, scripts and the browser. */
export const SITE = "https://errscout.com";
export const SITE_NAME = "ErrScout";
/** The full dataset and search API stay on the original host. */
export const DATA_ORIGIN = "https://errors.standardbeagle.com";
const REPO_URL = "https://github.com/standardbeagle/err-lookup";
export const ISSUES_URL = `${REPO_URL}/issues/new`;
/** Where a page's scripts, saved output and their history can be read. */
export const reproUrl = (slug: string): string => `${REPO_URL}/tree/main/site/errscout/launch/repro/${slug}`;
export const articleUrl = (slug: string): string => `${REPO_URL}/blob/main/site/errscout/launch/articles/${slug}.md`;
/** Cloudflare Web Analytics token for errscout.com; null until the site has one. Setting it also needs
 *  static.cloudflareinsights.com (script-src) and cloudflareinsights.com (connect-src) in public/_headers. */
export const ANALYTICS_TOKEN: string | null = null;
/** Proves to IndexNow that a request comes from this site. Public by design: the site serves it at /<key>.txt. */
export const INDEXNOW_KEY = "5b4cb00f836c5550eaf930c144c0250a";
/** A repo gets its own page once it has this many published errors. */
export const REPO_PAGE_MIN = 3;

const SLUG_MAX = 50;
/** Words a shortened slug must not end on: they promise more text. */
const DANGLING = new Set(
  "a an and any are as at be because but by can for from if in into is it its must no not of on one only or please that the this to use was were when which whose with you your".split(" ")
);

/**
 * The permanent slug for a new launch page: the error code, else the message
 * without its placeholders, cut at a whole word. Only used when a page is added;
 * from then on the manifest's slug is the URL, whatever this returns.
 */
export function launchSlug(errorCode: string | null, message: string): string {
  const text = errorCode ?? message.replace(/\$?\{[^}]*\}|%[a-z]\b/gi, " ");
  const all = text.toLowerCase().replace(/['’`]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (all.length <= SLUG_MAX) return all;
  const cut = all.slice(0, SLUG_MAX + 1);
  const words = cut.slice(0, Math.max(cut.lastIndexOf("-"), 0)).split("-");
  while (words.length > 1 && DANGLING.has(words[words.length - 1]!)) words.pop();
  return words.join("-") || all.slice(0, SLUG_MAX);
}
