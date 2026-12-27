/**
 * The error explained on the home page: a message that says little, and the
 * separate mistakes that all give it. Each cause names the runs it rests on,
 * and the build stops if a run no longer shows what is said here.
 */
import type { LaunchPage } from "./launch.js";
import { isException, isSame } from "./kit.js";

/** A run is a call from the page's table, or null for the page's own two scripts. */
interface Example { cause: string; why: string; fails: string; works: string; failsRun: string | null; worksRun: string | null }

export const EXAMPLE = {
  slug: "babel/babel/super-expression-must-either-be-null-or-a-function",
  says: "In plain words: whatever you wrote after `extends` isn't a class. The message doesn't say which class is broken, or what it got instead. Three different mistakes gave us these exact words.",
  causes: [
    {
      cause: "A typo", why: "`React.component` doesn't exist, so the class extends `undefined`.",
      fails: "class App extends React.component {", works: "class App extends React.Component {", failsRun: null, worksRun: null,
    },
    {
      cause: "Missing braces", why: "The file exports `Base` by name. Without braces you get an object that holds the class, not the class.",
      fails: "const Base = require('./base.cjs');", works: "const { Base } = require('./base.cjs');",
      failsRun: "exports.Base read without braces", worksRun: "exports.Base read with braces",
    },
    {
      cause: "Files that load each other", why: "`base` loads `child` before it has exported `Base`, so `child` extends `undefined`. Here, loading `child` first fixed it.",
      fails: "require('./base.cjs');", works: "require('./child.cjs');",
      failsRun: "two files that require each other", worksRun: "the same two files, child loaded first",
    },
  ] satisfies Example[],
};

/** The causes with links to their rows on the page. Throws if the runs don't back them. */
export function exampleCauses(page: LaunchPage, causes: Example[] = EXAMPLE.causes): (Example & { href: string })[] {
  const calls = [...new Set(page.run.cases.map((c) => c.call))];
  const results = (call: string): string[] => {
    const found = page.run.cases.filter((c) => c.call === call).map((c) => c.result);
    if (found.length === 0) throw new Error(`home example: ${page.slug} has no call "${call}"`);
    return found;
  };
  return causes.map((c) => {
    if (c.failsRun !== null && !results(c.failsRun).some((r) => isSame(r, page))) throw new Error(`home example: "${c.failsRun}" does not give this error`);
    if (c.worksRun !== null && results(c.worksRun).some((r) => isSame(r, page) || isException(r))) throw new Error(`home example: "${c.worksRun}" does not work`);
    const script = (name: string): string => page.files.find((f) => f.name === name)!.code;
    if (c.failsRun === null && !script(page.repro.fails.file).includes(c.fails)) throw new Error(`home example: ${page.repro.fails.file} has no "${c.fails}"`);
    if (c.worksRun === null && !script(page.repro.works.file).includes(c.works)) throw new Error(`home example: ${page.repro.works.file} has no "${c.works}"`);
    return { ...c, href: c.failsRun === null ? page.path : `${page.path}#call-${calls.indexOf(c.failsRun) + 1}` };
  });
}
