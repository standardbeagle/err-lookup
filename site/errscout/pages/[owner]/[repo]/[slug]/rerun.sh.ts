import { getPages, type LaunchPage } from "../../../../launch.js";
import { rerunScript } from "../../../../kit.js";
import { pagePaths } from "../../../../paths.js";
export const getStaticPaths = () => pagePaths(getPages());
export const GET = ({ props }: { props: { page: LaunchPage } }): Response => new Response(rerunScript(props.page));
