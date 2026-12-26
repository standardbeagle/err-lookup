import { getPages } from "../launch.js";
import { SITE } from "../site.js";
import { xml } from "../xml.js";
/** Published error pages only; lastmod moves only when a page's content does. */
export const GET = (): Response =>
  new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${getPages()
      .map((p) => `  <url><loc>${xml(SITE + p.path)}</loc><lastmod>${p.updatedAt}</lastmod></url>\n`)
      .join("")}</urlset>\n`,
    { headers: { "content-type": "application/xml" } }
  );
