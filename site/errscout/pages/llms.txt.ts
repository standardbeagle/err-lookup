import { getPages } from "../launch.js";
import { SITE, SITE_NAME } from "../site.js";
export const GET = (): Response =>
  new Response(
    [
      `# ${SITE_NAME}`, "",
      "> Open-source error messages, each reproduced on a named version, fixed and run again.", "",
      "## Tested errors", "",
      ...getPages().map((p) => `- [${p.article.title}](${SITE}${p.path}): ${p.article.description}`), "",
    ].join("\n")
  );
