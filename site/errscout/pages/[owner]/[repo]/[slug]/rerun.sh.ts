import { getPages, isRun, type RunPage } from "../../../../launch.js";
import { rerunScript } from "../../../../kit.js";
import { pagePaths } from "../../../../paths.js";
export const getStaticPaths = () => pagePaths(getPages().filter(isRun));
export const GET = ({ props }: { props: { page: RunPage } }): Response => new Response(rerunScript(props.page));
