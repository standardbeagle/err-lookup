import type { LaunchPage } from "./launch.js";
/** One route per published page, for the page itself and the files beside it. */
export const pagePaths = (pages: LaunchPage[]) =>
  pages.map((page) => {
    const [owner, repo, slug] = page.slug.split("/") as [string, string, string];
    return { params: { owner, repo, slug }, props: { page } };
  });
