/**
 * What a page offers besides itself: the same content as Markdown, for an AI
 * agent or a ticket, and one script that reproduces the error in a container.
 */
import { isRun, type CodePage, type Language, type LaunchPage, type RunPage } from "./launch.js";
import { SITE } from "./site.js";

/** For a page with a run, the language is the program the run asks for its version. */
export function language(p: LaunchPage): Language {
  if (!isRun(p)) return p.read.language;
  const by: [RegExp, Language][] = [[/^python/, "Python"], [/^node/, "JavaScript"], [/java|mvn|gradle/, "Java"], [/php/, "PHP"]];
  return by.find(([re]) => re.test(p.repro.versions))?.[1] ?? "Other";
}

/** Whether a result is this page's error. Another exception with the same words is another error. */
export function isSame(result: string, page: LaunchPage): boolean {
  const kind = (s: string): string | undefined => /^(?:[\w$]+\.)*(\w+(?:Exception|Error)):/.exec(s)?.[1];
  const own = kind(page.article.title), other = kind(result);
  return result.includes(page.article.match ?? page.article.observedMessage) && (!own || !other || own === other);
}

/** Whether a result names an exception: "TypeError: …", "HTTP 404, Error: …", "requests.exceptions.MissingSchema: …". */
export const isException = (result: string): boolean => /^(?:HTTP \d+, )?(?:[\w$]+\.)*(?:[A-Z]\w*: |\w*(?:Error|Exception)\b)/.test(result);

/** Node prints the throwing source line first; the error itself is the last line that has the message. */
export const errorLine = (p: RunPage): string =>
  p.run.fails.output.split("\n").filter((l) => l.includes(p.article.observedMessage.split("\n")[0]!)).at(-1)!.trim();

/** What the reader sees in the terminal: the error line and the lines around it. The page has the whole output further down. */
export function excerpt(p: LaunchPage): { text: string; hit: boolean }[] {
  const first = p.article.observedMessage.split("\n")[0]!;
  const lines = (isRun(p) ? p.run.fails.output : p.article.shown!.text).trimEnd().split("\n").filter((l, i, all) => l !== all[i - 1]);
  const at = lines.findLastIndex((l) => l.includes(first));
  // Python's first lines show the reader's own code, which is worth keeping.
  const keep = (i: number): boolean => !isRun(p) || Math.abs(i - at) <= 3 || (i < 3 && lines[0]!.startsWith("Traceback"));
  const clip = (l: string): string => (l.length > 220 ? `${l.slice(0, 220)}…` : l);
  const out: { text: string; hit: boolean }[] = [];
  lines.forEach((l, i) => {
    if (keep(i)) { if (out.length > 0 || l.trim()) out.push({ text: i === at ? l : clip(l), hit: i === at }); }
    else if (out.length > 0 && out.at(-1)!.text !== "…") out.push({ text: "…", hit: false });
  });
  return out;
}

export const fileOf = (p: RunPage, name: string): string => p.files.find((f) => f.name === name)!.code;

/** What to type in the container's shell, in order. We ran each in a shell of its own, so one that changes folder must not move the next. */
export const steps = (p: RunPage): string[] =>
  [p.repro.install, p.repro.fails.command, p.repro.works.command, p.repro.cases?.command]
    .filter((c): c is string => Boolean(c)).map((c) => (/\bcd /.test(c) ? `(${c})` : c));

const fence = (code: string, file = ""): string => {
  const ticks = "`".repeat(Math.max(3, ...[...code.matchAll(/`+/g)].map((m) => m[0].length + 1)));
  return `${ticks}${/\.(\w+)$/.exec(file)?.[1] ?? ""}\n${code.trimEnd()}\n${ticks}`;
};

export const ways = (p: CodePage): string => `${["Two", "Three", "Four"][p.causes.length - 2]} ways`;

/** A page's causes, each linked to the lines that show it. */
export const sourceLinks = (p: CodePage) => p.causes.map((c) => ({ ...c, href: c.source.url, link: "See it in the source" }));

/** What a page rests on, in the words shown to readers. */
export const basis = (p: LaunchPage): string => (isRun(p) ? `Tested on ${p.run.versions.join(", ")}` : `Worked out from the source code of ${p.read.version}, not from running it`);

const blocks = (p: LaunchPage): string[] => p.body.map((b) => (b.type === "h2" ? `## ${b.text}` : b.type === "pre" ? fence(b.text) : b.text));
const seenIn = ({ article: a }: LaunchPage): string[] => (a.seen?.length ? ["## People who hit it", a.seen.map((s) => `- [${s.title}](${s.url})`).join("\n")] : []);

export const markdown = (p: LaunchPage): string => (isRun(p) ? runMarkdown(p) : codeMarkdown(p));

function codeMarkdown(p: CodePage): string {
  const [answer, ...text] = blocks(p);
  return [
    `# ${p.article.title}`,
    `${p.article.project} (${p.repo}). ${basis(p)}, commit ${p.read.commit}, ${p.read.at}. Source: ${SITE}${p.path}`,
    "What you see:", fence(p.article.shown!.text), `What it means: ${p.article.means}`,
    answer!,
    ...p.causes.flatMap((c, i) => [`## Cause ${i + 1}: ${c.title}`, c.why, "Fails:", fence(c.fails), "Works:", fence(c.works), `Shown by [${c.source.text}](${c.source.url}).`]),
    ...text, ...seenIn(p),
    "Written by AI, going by the source code. We haven't run any of this, so try the fix in your own project before you count on it.",
  ].join("\n\n") + "\n";
}

function runMarkdown(p: RunPage): string {
  const { article: a, repro, run } = p;
  const cell = (s: string): string => s.replace(/\s*\n\s*/g, " ").replace(/\|/g, "\\|");
  const text = blocks(p);
  return [
    `# ${a.title}`,
    `${a.project} (${p.repo}). ${basis(p)}, ${run.ranAt.slice(0, 10)}. Source: ${SITE}${p.path}`,
    "What you see:", fence(excerpt(p).map((l) => l.text).join("\n")), `What it means: ${a.means}`,
    text[0]!, ...(a.fixes ?? []).flatMap((f) => [`### ${f.title}`, fence(f.code, repro.works.file)]),
    `## The run that fails: ${repro.fails.file}`, fence(fileOf(p, repro.fails.file), repro.fails.file), "Printed:", fence(errorLine(p)),
    `## The run that works: ${repro.works.file}`, fence(fileOf(p, repro.works.file), repro.works.file), "Printed:", fence(run.works.output),
    ...(repro.show ?? []).flatMap((f) => [`Both scripts use ${f}:`, fence(fileOf(p, f), f)]),
    ...(repro.note ? [repro.note] : []),
    ...text.slice(1),
    ...(run.cases.length > 0
      ? [`## ${a.casesTitle ?? "What else we tried"}`, ["| On | Call | Result |", "|---|---|---|", ...run.cases.map((c) => `| ${cell(c.on)} | ${cell(c.call)} | ${cell(c.result)} |`)].join("\n")]
      : []),
    ...(repro.notTested ? [`What we haven't tried: ${repro.notTested}.`] : []),
    ...seenIn(p),
    "Written by AI, going by these runs. Check your versions against ours before you use the fix.",
  ].join("\n\n") + "\n";
}

const quote = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`;

/** One readable file that writes the page's files into a new folder and runs them in the image we used. */
export function rerunScript(p: RunPage): string {
  const { repro } = p;
  const slug = p.slug.split("/").pop()!;
  const end = "ERRSCOUT_END";
  const file = (name: string, code: string): string => {
    if (code.split("\n").includes(end)) throw new Error(`${p.slug}: ${name} contains the line ${end}`);
    return `cat > ${quote(name)} <<'${end}'\n${code.replace(/\n$/, "")}\n${end}`;
  };
  const built = repro.image === "Dockerfile";
  const say = (s: string): string => `printf '\\n== %s\\n' ${quote(s)}`;
  const inside = [
    "exec 2>&1", say("installing"), `(${repro.install}\n) > install.log || { cat install.log; exit 1; }`,
    say("versions"), `(${repro.versions}\n)`,
    say(`${repro.fails.file} (this one should fail)`), `sh -c ${quote(repro.fails.command)} || true`,
    say(`${repro.works.file} (this one should work)`), `sh -c ${quote(repro.works.command)}`,
  ].join("\n");
  return [
    "#!/bin/sh",
    `# ${p.article.title.replace(/\s+/g, " ")}`,
    `# ${SITE}${p.path}`,
    "#",
    "# Makes a new folder here, writes the page's files into it and runs them in a container. Needs Docker.",
    `# The only things it adds to your machine are that folder and the ${repro.service ? "images" : "image"} Docker pulls.`,
    "set -eu",
    "command -v docker >/dev/null || { echo 'This needs Docker.' >&2; exit 1; }",
    `mkdir ${quote(`errscout-${slug}`)}   # stops here if the folder exists`,
    `cd ${quote(`errscout-${slug}`)}`,
    "",
    ...p.files.map((f) => file(f.name, f.code)),
    file("errscout-steps.sh", inside),
    "",
    ...(built ? [`docker build -q -t errscout-${slug} . >/dev/null`] : []),
    ...(repro.service ? [`service=$(docker run -d --rm ${repro.service})`, `trap 'docker stop "$service" >/dev/null' EXIT`, "sleep 3"] : []),
    `docker run --rm --init ${repro.service ? '--network "container:$service" ' : ""}--user "$(id -u):$(id -g)" -e HOME=/work -v "$PWD":/work -w /work --entrypoint sh ${built ? `errscout-${slug}` : repro.image} errscout-steps.sh`,
    `printf '\\nThe files are in %s\\n' "$PWD"`,
    "",
  ].join("\n");
}
