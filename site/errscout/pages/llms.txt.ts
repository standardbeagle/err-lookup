import { getPages } from "../launch.js";
import { DATA_ORIGIN, SITE, SITE_NAME } from "../site.js";
export const GET = (): Response =>
  new Response(
    [
      `# ${SITE_NAME}`, "",
      "> Open-source error messages, each reproduced on a named version, fixed and run again.", "",
      "## Tested errors", "",
      ...getPages().map((p) => `- [${p.article.title}](${SITE}${p.path}): ${p.article.description}`), "",
      "## Wider dataset (AI-assisted, not tested)", "",
      `- [Search API](${DATA_ORIGIN}/api/search?q=): \`GET /api/search?q=<error message>\``,
      `- [Dataset guide](${DATA_ORIGIN}/llms.txt)`, "",
    ].join("\n")
  );
