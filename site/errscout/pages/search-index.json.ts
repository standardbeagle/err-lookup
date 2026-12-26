import { getPages } from "../launch.js";
import type { IndexedPage } from "../client/match.js";
export const GET = (): Response =>
  Response.json(
    getPages().map((p): IndexedPage => ({ id: p.recordId, path: p.path, repo: p.repo, title: p.article.title, message: p.article.observedMessage }))
  );
