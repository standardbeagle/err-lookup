import { getPages, isRun } from "../launch.js";
import { language } from "../kit.js";
import { SITE } from "../site.js";
/** Every error, for programs. basis says whether the page rests on a run or on reading the source. */
export const GET = (): Response =>
  Response.json({
    errors: getPages().map((p) => ({
      project: p.article.project, repo: p.repo, language: language(p), title: p.article.title, message: p.article.observedMessage,
      means: p.article.means, summary: p.article.description, ...(isRun(p) ? { basis: "run", testedOn: p.run.versions, testedAt: p.run.ranAt, rerun: `${SITE}${p.path}rerun.sh` }
        : { basis: "source", readFrom: p.read.version, commit: p.read.commit, readAt: p.read.at, causes: p.causes.map((c) => c.title) }),
      url: SITE + p.path, markdown: `${SITE}${p.path}index.md`,
    })),
  });
