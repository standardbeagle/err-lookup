import { INDEXNOW_KEY } from "../site.js";
export const getStaticPaths = () => [{ params: { indexnow: INDEXNOW_KEY } }];
export const GET = (): Response => new Response(INDEXNOW_KEY, { headers: { "content-type": "text/plain" } });
