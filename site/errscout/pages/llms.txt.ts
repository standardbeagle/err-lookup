import { getPages } from "../launch.js";
import { SITE, SITE_NAME } from "../site.js";
export const GET = (): Response =>
  new Response(
    [
      `# ${SITE_NAME}`, "",
      "> Open-source error messages, each reproduced on a named version, fixed and run again.", "",
      `Each link is the page as Markdown: the fix, both scripts and what they printed. ${SITE}/errors.json lists every page with its exact message.`, "",
      "## Tested errors", "",
      ...getPages().map((p) => `- [${p.article.title}](${SITE}${p.path}index.md): ${p.article.description}`), "",
    ].join("\n")
  );
