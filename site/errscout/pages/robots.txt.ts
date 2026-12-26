import { SITE } from "../site.js";
export const GET = (): Response => new Response(`User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
