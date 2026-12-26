/**
 * The launch manifest: the only source of truth for which pages exist.
 *
 *   launch/manifest.json              one entry per page, slug = permanent URL
 *   launch/records/<recordId>.json    the dataset record, as last seen
 *   launch/articles/<slug>.json       the text written from a real run
 *   launch/repro/<slug>/              run.sh, before.txt, after.txt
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

export type Status = "candidate" | "verified" | "published";

export interface ManifestEntry {
  /** owner/repo/slug. Permanent once published. */
  slug: string;
  recordId: string;
  /** Path on the original site, redirected here once the page is live. */
  oldPath: string;
  status: Status;
  verifiedAt: string | null;
  verifiedVersions: string[];
  /** Directory under launch/ holding run.sh, before.txt and after.txt. */
  reproduction: string | null;
  /** When the page's content last changed, and the hash that proves it. */
  updatedAt: string | null;
  contentHash: string | null;
}

/** Reader-facing text. `backticks` render as code. */
export interface Article {
  title: string;
  description: string;
  /** The message exactly as the reproduction printed it. */
  observedMessage: string;
  answer: string;
  cause: string;
  fix: string[];
  /** Code a reader can copy; optional because some fixes are one command. */
  example?: { before: string; after: string };
  /** What the reproduction does, in a sentence or two. */
  reproductionNote: string;
  introducedIn?: string;
  removedIn?: string;
}

export interface LaunchPage extends ManifestEntry {
  path: string;
  repo: string;
  record: ErrorEntry;
  article: Article;
  script: string;
  before: string;
  after: string;
}

export const launchDir = (): string => resolve(process.env.ERRSCOUT_LAUNCH_DIR || "errscout/launch");
/** Preview builds also show verified pages, all of them marked noindex. */
export const isPreview = (): boolean => process.env.ERRSCOUT_PREVIEW === "1";

const SLUG = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/[a-z0-9]+(-[a-z0-9]+)*$/;

export function readManifest(dir = launchDir()): ManifestEntry[] {
  return JSON.parse(readFileSync(resolve(dir, "manifest.json"), "utf8")) as ManifestEntry[];
}

/** The files whose content the page shows, in hash order. */
function contentFiles(dir: string, m: ManifestEntry): string[] {
  const repro = resolve(dir, m.reproduction ?? `repro/${m.slug}`);
  return [
    resolve(dir, "articles", `${m.slug}.json`),
    ...["run.sh", "before.txt", "after.txt"].map((f) => resolve(repro, f)),
  ];
}

export function contentHash(dir: string, m: ManifestEntry): string {
  const h = createHash("sha256");
  for (const f of contentFiles(dir, m)) h.update(readFileSync(f)).update("\0");
  h.update(JSON.stringify(m.verifiedVersions));
  return h.digest("hex").slice(0, 16);
}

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

    if (!isDate(m.verifiedAt)) bad("verifiedAt is missing");
    if (m.verifiedVersions.length === 0) bad("verifiedVersions is empty");
    if (!m.reproduction) bad("reproduction is missing");
    const absent = contentFiles(dir, m).filter((f) => !existsSync(f));
    if (absent.length > 0) {
      for (const f of absent) bad(`missing ${f.slice(dir.length + 1)}`);
      continue;
    }
    const p = loadPage(dir, m);
    for (const k of ["title", "description", "observedMessage", "answer", "cause", "reproductionNote"] as const) {
      if (!filled(p.article[k])) bad(`article has no ${k}`);
    }
    if (!Array.isArray(p.article.fix) || p.article.fix.length === 0) bad("article has no fix");
    // The claim "tested" rests on these two lines.
    if (filled(p.article.observedMessage)) {
      if (!p.before.includes(p.article.observedMessage)) bad("before.txt does not contain the error message");
      if (p.after.includes(p.article.observedMessage)) bad("after.txt still contains the error message");
    }
    if (!isDate(m.updatedAt) || m.contentHash !== contentHash(dir, m)) {
      bad(`content changed since it was stamped; run: pnpm errscout stamp ${m.slug}`);
    }
  }
  return out;
}

function loadPage(dir: string, m: ManifestEntry): LaunchPage {
  const [article, script, before, after] = contentFiles(dir, m).map((f) => readFileSync(f, "utf8"));
  return {
    ...m,
    path: `/${m.slug}/`,
    repo: m.slug.split("/").slice(0, 2).join("/"),
    record: JSON.parse(readFileSync(resolve(dir, "records", `${m.recordId}.json`), "utf8")) as ErrorEntry,
    article: JSON.parse(article!) as Article,
    script: script!,
    before: before!,
    after: after!,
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
