import { getPages, isRun } from "../launch.js";
import { SITE, SITE_NAME } from "../site.js";
export const GET = (): Response =>
  new Response(
    [
      `# ${SITE_NAME}`, "",
      "> Open-source error messages explained: what causes each one, and how to fix it.", "",
      `Each link is the page as Markdown: the fix, the code that fails and the code that works. Pages marked "not run" were worked out from the source. ${SITE}/errors.json lists every page with its exact message.`, "",
      "## Errors", "",
      ...getPages().map((p) => `- [${p.article.title}](${SITE}${p.path}index.md): ${p.article.description}${isRun(p) ? "" : " (not run)"}`), "",
    ].join("\n")
  );
