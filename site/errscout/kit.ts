/**
 * What a page offers besides itself: the same content as Markdown, for an AI
 * agent or a ticket, and one script that reproduces the error in a container.
 */
import type { LaunchPage } from "./launch.js";
import { SITE } from "./site.js";

export const LANGUAGES = ["JavaScript", "Python", "Java", "PHP", "Other"] as const;
export type Language = (typeof LANGUAGES)[number];

/** The language is the program the run asks for its version. */
export function language(p: LaunchPage): Language {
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
export const errorLine = (p: LaunchPage): string =>
  p.run.fails.output.split("\n").filter((l) => l.includes(p.article.observedMessage.split("\n")[0]!)).at(-1)!.trim();

export const fileOf = (p: LaunchPage, name: string): string => p.files.find((f) => f.name === name)!.code;

/** What to type in the container's shell, in order. We ran each in a shell of its own, so one that changes folder must not move the next. */
export const steps = (p: LaunchPage): string[] =>
  [p.repro.install, p.repro.fails.command, p.repro.works.command, p.repro.cases?.command]
    .filter((c): c is string => Boolean(c)).map((c) => (/\bcd /.test(c) ? `(${c})` : c));

const fence = (code: string, file = ""): string => {
  const ticks = "`".repeat(Math.max(3, ...[...code.matchAll(/`+/g)].map((m) => m[0].length + 1)));
  return `${ticks}${/\.(\w+)$/.exec(file)?.[1] ?? ""}\n${code.trimEnd()}\n${ticks}`;
};

export function markdown(p: LaunchPage): string {
  const { article: a, repro, run } = p;
  const cell = (s: string): string => s.replace(/\s*\n\s*/g, " ").replace(/\|/g, "\\|");
  const text = p.body.map((b) => (b.type === "h2" ? `## ${b.text}` : b.type === "pre" ? fence(b.text) : b.text));
  return [
    `# ${a.title}`,
    `${a.project} (${p.repo}). Tested on ${run.versions.join(", ")}, ${run.ranAt.slice(0, 10)}. Source: ${SITE}${p.path}`,
    text[0]!,
    `## The run that fails: ${repro.fails.file}`, fence(fileOf(p, repro.fails.file), repro.fails.file), "Printed:", fence(errorLine(p)),
    `## The run that works: ${repro.works.file}`, fence(fileOf(p, repro.works.file), repro.works.file), "Printed:", fence(run.works.output),
    ...(repro.show ?? []).flatMap((f) => [`Both use ${f}:`, fence(fileOf(p, f), f)]),
    ...(repro.note ? [repro.note] : []),
    ...text.slice(1),
    ...(run.cases.length > 0
      ? [`## ${a.casesTitle ?? "Other calls from the same run"}`, ["| On | Call | Result |", "|---|---|---|", ...run.cases.map((c) => `| ${cell(c.on)} | ${cell(c.call)} | ${cell(c.result)} |`)].join("\n")]
      : []),
    ...(repro.notTested ? [`Not tested: ${repro.notTested}.`] : []),
    ...(a.seen?.length ? ["## Seen in", a.seen.map((s) => `- [${s.title}](${s.url})`).join("\n")] : []),
    "Written by AI from these runs. Compare the versions with your own before you apply the fix.",
  ].join("\n\n") + "\n";
}

const quote = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`;

/** One readable file that writes the page's files into a new folder and runs them in the image we used. */
export function rerunScript(p: LaunchPage): string {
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
