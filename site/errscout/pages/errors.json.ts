import { getPages } from "../launch.js";
import { language } from "../kit.js";
import { SITE } from "../site.js";
/** Every tested error, for programs. */
export const GET = (): Response =>
  Response.json({
    errors: getPages().map((p) => ({
      project: p.article.project, repo: p.repo, language: language(p), title: p.article.title, message: p.article.observedMessage,
      summary: p.article.description, testedOn: p.run.versions, testedAt: p.run.ranAt,
      url: SITE + p.path, markdown: `${SITE}${p.path}index.md`, rerun: `${SITE}${p.path}rerun.sh`,
    })),
  });
