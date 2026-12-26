import { getPages } from "../launch.js";
import { SITE, SITE_NAME } from "../site.js";
import { xml } from "../xml.js";
export const GET = (): Response => {
  const items = [...getPages()].sort((a, b) => b.updatedAt!.localeCompare(a.updatedAt!)).slice(0, 50);
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>${SITE_NAME}</title><link>${SITE}/</link><description>Open-source errors, reproduced and fixed</description>\n${items
      .map((p) => `<item><title>${xml(p.article.title)}</title><link>${xml(SITE + p.path)}</link><guid>${xml(SITE + p.path)}</guid><pubDate>${new Date(p.updatedAt!).toUTCString()}</pubDate><description>${xml(p.article.description)}</description></item>\n`)
      .join("")}</channel></rss>\n`,
    { headers: { "content-type": "application/rss+xml" } }
  );
};
