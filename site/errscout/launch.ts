/**
 * The launch manifest: the only source of truth for which pages exist.
 *
 *   launch/manifest.json              one entry per page, slug = permanent URL
 *   launch/records/<recordId>.json    the dataset record, as last seen
 *   launch/articles/<slug>.json       names and messages (Article)
 *   launch/articles/<slug>.md         the text, written from the run
 *   launch/repro/<slug>/              the code, how to run it, what it printed
 *                                     (see reproduce.ts)
 *
 * A page rests on one of two things. Most have a run in launch/repro. A page
 * whose article has "read" was worked out from the project's source instead:
 * it lists the conditions that give the message, each with the line that shows
 * it, and may never claim to be tested.
 *
 * Records are committed copies, so a re-analysis that drops or rewrites a
 * record upstream cannot remove a page here.
 *
 * Build-time and script use only (reads the disk).
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ErrorEntry } from "@errlookup/schema";
import { parseBody, type Block } from "./markdown.js";
import { inputsHash, reproFiles, type Repro, type Run } from "./reproduce.js";

export type Status = "candidate" | "verified" | "published";

export interface ManifestEntry {
  /** owner/repo/slug. Permanent once published. */
  slug: string;
  recordId: string;
  /** Path on the original site, redirected here once the page is live. */
  oldPath: string;
  status: Status;
  /** Day the page went live; set by the first stamp after status becomes published. */
  publishedAt: string | null;
  /** When the page's content last changed, and the hash that proves it. */
  updatedAt: string | null;
  contentHash: string | null;
}

/** What follows the fix: both scripts, their diff, or the diff and then the table. Picked by what this error needs, see the writing skill. */
export type Lead = "code" | "diff" | "table";

/** Plain text: these reach titles, search results and feeds, where backticks would show. */
export interface Article {
  /** The project as people say it: "Express", not "expressjs/express". */
  project: string;
  title: string;
  description: string;
  /** The message exactly as the failing run printed it. */
  observedMessage: string;
  /** What those words mean, in plain ones, and what they leave out. */
  means: string;
  /** What people see, for a page without a run: copied from a public report. */
  shown?: { text: string; url: string; from: string };
  /** The part of the message every variant shares, when values in it differ. */
  match?: string;
  /** Heading of the table of calls: what this page's table answers. */
  casesTitle?: string;
  /** Public issues and questions from people who hit this error. errscout check says when a page has none. */
  seen?: { url: string; title: string }[];
  /** Where the message we saw comes from, when that is not the place in the dataset record. */
  source?: { url: string; text: string };
  /** Default "code". */
  lead?: Lead;
  /** Two or more ways out, each to copy on its own. Only on a page with a run; one without has causes. */
  fixes?: Fix[];
  /** Set on a page that rests on reading the source, not on a run. */
  read?: Read;
  /** What gives this message. Only with read. */
  causes?: Cause[];
}

/** One way out: when it is the right one, and the command or code. */
export interface Fix {
  title: string;
  code: string;
  /** What shows that it works: the file name of the working script, or a call from the run, word for word. */
  shownBy: string;
}

/** The source a page was worked out from. */
export interface Read {
  /** As people say it: "node-redis 6.4.0". */
  version: string;
  commit: string;
  /** Day it was read, YYYY-MM-DD. */
  at: string;
  language: Language;
}

/** One condition that gives the message, and what to write instead. */
export interface Cause {
  title: string;
  why: string;
  fails: string;
  works: string;
  /** The lines that show it, at the commit that was read. */
  source: { url: string; text: string };
}

export const LANGUAGES = ["JavaScript", "Python", "Java", "PHP", "Other"] as const;
export type Language = (typeof LANGUAGES)[number];

interface Page extends ManifestEntry {
  path: string;
  repo: string;
  record: ErrorEntry;
  article: Article;
  body: Block[];
}
export interface RunPage extends Page {
  basis: "run";
  repro: Repro;
  files: { name: string; code: string }[];
  run: Run;
}
export interface CodePage extends Page {
  basis: "code";
  read: Read;
  causes: Cause[];
}
export type LaunchPage = RunPage | CodePage;
export const isRun = (p: LaunchPage): p is RunPage => p.basis === "run";

export const launchDir = (): string => resolve(process.env.ERRSCOUT_LAUNCH_DIR || "errscout/launch");
/** Preview builds also show verified pages, all of them marked noindex. */
export const isPreview = (): boolean => process.env.ERRSCOUT_PREVIEW === "1";

const SLUG = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/[a-z0-9]+(-[a-z0-9]+)*$/;

export function readManifest(dir = launchDir()): ManifestEntry[] {
  return JSON.parse(readFileSync(resolve(dir, "manifest.json"), "utf8")) as ManifestEntry[];
}

const reproDir = (dir: string, m: ManifestEntry): string => resolve(dir, "repro", m.slug);
/** The files whose content the page shows, in hash order. */
function contentFiles(dir: string, m: ManifestEntry): string[] {
  const article = resolve(dir, "articles", `${m.slug}.json`);
  const text = [article, resolve(dir, "articles", `${m.slug}.md`)];
  if (existsSync(article) && (JSON.parse(readFileSync(article, "utf8")) as Article).read) return text;
  return [...text, resolve(reproDir(dir, m), "repro.json"), resolve(reproDir(dir, m), "run.json")];
}

/** run.json holds the hash of the code it ran, so hashing it covers the code too. */
export function contentHash(dir: string, m: ManifestEntry): string {
  const h = createHash("sha256");
  for (const f of contentFiles(dir, m)) h.update(readFileSync(f)).update("\0");
  return h.digest("hex").slice(0, 16);
}

const SEEN = /^https:\/\/(github\.com\/[^/]+\/[^/]+\/(issues|discussions)|stackoverflow\.com\/questions)\/\d+$/;
const SOURCE = /^https:\/\/github\.com\/[^/]+\/[^/]+\/blob\/[^/]+\/.+#L\d+(-L\d+)?$/;
/** What a page that was never run may not say about itself. */
const CLAIMS_RUN = /\b(?:we|I) (?:ran|tested|reproduced|tried)\b|\b(?:tested|reproduced) (?:on|with|against)\b/i;
const isDate = (v: unknown): boolean => typeof v === "string" && !Number.isNaN(Date.parse(v));
const filled = (v: unknown): boolean => typeof v === "string" && v.trim() !== "";

/** Everything wrong with the launch set. Empty means it may be built. */
export function manifestProblems(dir = launchDir()): string[] {
  const out: string[] = [];
  const seen = new Map<string, string>();
  for (const m of readManifest(dir)) {
    const bad = (why: string): void => void out.push(`${m.slug}: ${why}`);
    if (!SLUG.test(m.slug)) bad("slug must be owner/repo/lowercase-words");
    if (!["candidate", "verified", "published"].includes(m.status)) bad(`unknown status "${m.status}"`);
    for (const key of [m.slug.toLowerCase(), m.recordId, m.oldPath]) {
      if (seen.has(key)) bad(`shares "${key}" with ${seen.get(key)}`);
      seen.set(key, m.slug);
    }
    const recordFile = resolve(dir, "records", `${m.recordId}.json`);
    if (!existsSync(recordFile)) {
      bad(`no saved record ${m.recordId}; restore launch/records/${m.recordId}.json from git`);
      continue;
    }
    const record = JSON.parse(readFileSync(recordFile, "utf8")) as ErrorEntry;
    if (!m.slug.startsWith(`${record.repo}/`)) bad(`record belongs to ${record.repo}`);
    if (m.status === "candidate") continue;

    const absent = contentFiles(dir, m).filter((f) => !existsSync(f));
    if (absent.length > 0) {
      for (const f of absent) bad(`missing ${f.slice(dir.length + 1)}`);
      continue;
    }
    const page = loadPage(dir, m);
    const { article: a, body } = page;
    for (const k of ["project", "title", "description", "observedMessage", "means"] as const) {
      if (!filled(a[k])) bad(`article has no ${k}`);
    }
    if (body[0]?.type !== "p") bad("the text must open with a paragraph that gives the fix");
    for (const s of a.seen ?? []) if (!SEEN.test(s.url) || !filled(s.title)) bad(`seen needs a GitHub issue or Stack Overflow question with its title, not ${s.url}`);
    if (a.source && (!SOURCE.test(a.source.url) || !filled(a.source.text))) bad(`source needs a line in a file on GitHub, not ${a.source.url}`);
    if (isRun(page)) runProblems(dir, page, bad);
    else codeProblems(page, bad);
    if (a.match && !a.observedMessage.includes(a.match)) bad("match is not part of observedMessage");
    if (m.status === "published" && !isDate(m.publishedAt)) bad("publishedAt is missing; stamp the page");
    if (!isDate(m.updatedAt) || m.contentHash !== contentHash(dir, m)) {
      bad(`content changed since it was stamped; run: pnpm errscout stamp ${m.slug}`);
    }
  }
  return out;
}

function codeProblems({ article: a, read, causes, body, repo }: CodePage, bad: (why: string) => void): void {
  if (a.fixes) bad("fixes are for pages with a run; put the working code in causes");
  for (const k of ["version", "at"] as const) if (!filled(read[k])) bad(`read has no ${k}`);
  if (!/^[0-9a-f]{40}$/.test(read.commit)) bad("read.commit must be a full commit hash");
  if (!isDate(read.at)) bad("read.at must be a date");
  if (!LANGUAGES.includes(read.language)) bad(`unknown language "${read.language}"`);
  if (!a.shown?.text.includes(a.observedMessage) || !SEEN.test(a.shown.url) || !filled(a.shown.from)) bad("shown needs the error as someone reported it, with a link to the report");
  if (causes.length < 2 || causes.length > 4) bad(`a page read from the code lists two to four causes, not ${causes.length}`);
  for (const c of causes) {
    for (const k of ["title", "why", "fails", "works"] as const) if (!filled(c[k])) bad(`a cause has no ${k}`);
    if (!SOURCE.test(c.source?.url) || !c.source.url.startsWith(`https://github.com/${repo}/blob/${read.commit}/`) || !filled(c.source.text)) {
      bad(`cause "${c.title}" needs a line of ${repo} at the commit that was read`);
    }
  }
  const text = [a.title, a.description, a.means, ...causes.map((c) => c.why), ...body.map((b) => b.text)].join("\n");
  const claim = CLAIMS_RUN.exec(text)?.[0];
  if (claim) bad(`says "${claim}", but nothing on this page was run`);
}

function runProblems(dir: string, { article: a, run, repro, ...m }: RunPage, bad: (why: string) => void): void {
  if (a.causes) bad("causes are for pages read from the code");
  if (a.lead && !["code", "diff", "table"].includes(a.lead)) bad(`unknown lead "${a.lead}"`);
  if (a.lead === "table" && run.cases.length === 0) bad("lead is table, but the run made no other calls");
  if (a.fixes?.length === 1) bad("a list of fixes needs at least two; one fix is the working script");
  for (const [i, f] of (a.fixes ?? []).entries()) {
    if (!filled(f.title) || !filled(f.code) || f.code !== f.code.trim()) bad(`fix ${i + 1} needs a title, and code with no blank space around it`);
    if (a.fixes!.findIndex((x) => x.code === f.code || x.title === f.title) !== i) bad(`fix "${f.title}" repeats another one`);
    const calls = run.cases.filter((c) => c.call === f.shownBy);
    if (f.shownBy !== repro.works.file && calls.length === 0) bad(`fix "${f.title}" is shown by "${f.shownBy}", which is not in the run`);
    if (calls.some((c) => c.result.includes(a.match ?? a.observedMessage))) bad(`fix "${f.title}" still gives the error in the run`);
  }
  // The claim "tested" rests on these lines.
  if (run.inputs !== inputsHash(reproDir(dir, m))) bad(`the code changed since it was run; run: pnpm errscout run ${m.slug}`);
  if (filled(a.observedMessage)) {
    if (!run.fails.output.includes(a.observedMessage)) bad("the failing run did not print the error message");
    if (run.works.output.includes(a.observedMessage)) bad("the working run still prints the error message");
  }
  if (run.works.exitCode !== 0) bad(`the working run exited with ${run.works.exitCode}`);
}

/** Style, for whoever edits the page. Never stops a build. */
export function manifestAdvice(dir = launchDir()): string[] {
  const out: string[] = [];
  const headings = new Map<string, string>();
  for (const m of readManifest(dir)) {
    if (m.status === "candidate" || contentFiles(dir, m).some((f) => !existsSync(f))) continue;
    const { article: a, body } = loadPage(dir, m);
    if (!a.seen?.length) out.push(`${m.slug}: nobody is shown to have hit this error; add an issue or a question to seen`);
    for (const k of ["project", "title", "description"] as const) {
      if (a[k]?.includes("`")) out.push(`${m.slug}: ${k} has a backtick, which shows as is in search results`);
    }
    for (const b of body.filter((x) => x.type === "h2")) {
      const first = headings.get(b.text.toLowerCase());
      if (first) out.push(`${m.slug}: heading "${b.text}" is also on ${first}; one that fits only this error says more`);
      else headings.set(b.text.toLowerCase(), m.slug);
    }
  }
  return out;
}

function loadPage(dir: string, m: ManifestEntry): LaunchPage {
  const [article, body, repro, run] = contentFiles(dir, m).map((f) => readFileSync(f, "utf8"));
  const page = {
    ...m,
    path: `/${m.slug}/`,
    repo: m.slug.split("/").slice(0, 2).join("/"),
    record: JSON.parse(readFileSync(resolve(dir, "records", `${m.recordId}.json`), "utf8")) as ErrorEntry,
    article: JSON.parse(article!) as Article,
    body: parseBody(body!),
  };
  if (page.article.read) return { ...page, basis: "code", read: page.article.read, causes: page.article.causes ?? [] };
  const files = resolve(reproDir(dir, m), "files");
  return {
    ...page,
    basis: "run",
    repro: JSON.parse(repro!) as Repro,
    files: reproFiles(reproDir(dir, m)).map((name) => ({ name, code: readFileSync(resolve(files, name), "utf8") })),
    run: JSON.parse(run!) as Run,
  };
}

let cache: LaunchPage[] | null = null;

/** The pages this build publishes. Throws rather than building a partial site. */
export function getPages(): LaunchPage[] {
  if (cache) return cache;
  const dir = launchDir();
  const problems = manifestProblems(dir);
  if (problems.length > 0) throw new Error(`ErrScout launch manifest:\n  ${problems.join("\n  ")}`);
  const wanted: Status[] = isPreview() ? ["verified", "published"] : ["published"];
  cache = readManifest(dir)
    .filter((m) => wanted.includes(m.status))
    .map((m) => loadPage(dir, m));
  return cache;
}

export function pagesByRepo(pages: LaunchPage[]): Map<string, LaunchPage[]> {
  const out = new Map<string, LaunchPage[]>();
  for (const p of pages) out.set(p.repo, [...(out.get(p.repo) ?? []), p]);
  return out;
}
