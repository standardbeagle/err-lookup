/** Tells Bing and the other IndexNow search engines which pages changed. Google does not use it. */
import { INDEXNOW_KEY, SITE } from "./site.js";

const dated = (xml: string): Map<string, string> =>
  new Map([...xml.matchAll(/<loc>([^<]*)<\/loc><lastmod>([^<]*)<\/lastmod>/g)].map((m) => [m[1]!, m[2]!]));

/** Pages that are new or have a new date, with the home page that lists them. Without an earlier sitemap, every page. */
export function changedUrls(sitemap: string, previous = ""): string[] {
  const before = dated(previous);
  const changed = [...dated(sitemap)].filter(([url, date]) => before.get(url) !== date).map(([url]) => url);
  return changed.length > 0 ? [`${SITE}/`, ...changed] : [];
}

/** Sends them once the live site serves the key: right after a deploy the old release can still answer. */
export async function announce(urls: string[], { fetch: get = fetch, tries = 12, wait = 5000 } = {}): Promise<void> {
  const keyLocation = `${SITE}/${INDEXNOW_KEY}.txt`;
  for (let left = tries; ; left--) {
    const res = await get(keyLocation, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
    if (res?.ok && (await res.text()).trim() === INDEXNOW_KEY) break;
    if (left <= 1) throw new Error(`${keyLocation} does not serve the key`);
    await new Promise((r) => setTimeout(r, wait));
  }
  const res = await get("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: new URL(SITE).host, key: INDEXNOW_KEY, keyLocation, urlList: urls }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`IndexNow answered HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
}
