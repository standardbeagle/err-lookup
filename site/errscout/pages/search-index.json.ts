import { getPages, isRun } from "../launch.js";
import type { IndexedPage } from "../client/match.js";
export const GET = (): Response =>
  Response.json(
    getPages().map((p): IndexedPage => ({
      id: p.recordId, path: p.path, repo: p.repo, project: p.article.project, title: p.article.title,
      message: p.article.observedMessage, key: p.article.match ?? p.article.observedMessage, description: p.article.description, ran: isRun(p),
    }))
  );
