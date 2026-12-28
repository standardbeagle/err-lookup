/**
 * ErrScout launch tools. Run from site/: pnpm errscout <command>
 *
 *   add               read "oldPath recordId" lines on stdin, add candidates
 *   refresh           update saved records from the dataset; never drops one
 *   run <slug>...     run a page's reproduction in containers, save run.json
 *   stamp <slug>...   record that a page's content changed now
 *   check             validate the manifest, and print advice on style
 *   audit [--previous-sitemap <file>]   check a finished build
 *   indexnow [--previous-sitemap <file>]   tell search engines what changed, or list every page
 *
 * add and refresh read ERRSCOUT_DATA (default: the public dataset), one
 * <data>/repos/<owner>/<repo>.json per repo.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ErrorEntry } from "@errlookup/schema";
import { auditDist } from "../errscout/audit.js";
import { announce, changedUrls } from "../errscout/indexnow.js";
import { contentHash, isPreview, launchDir, manifestAdvice, manifestProblems, readManifest, type ManifestEntry } from "../errscout/launch.js";
import { reproduce } from "../errscout/reproduce.js";
import { DATA_ORIGIN, launchSlug } from "../errscout/site.js";

const dir = launchDir();
const data = process.env.ERRSCOUT_DATA || `${DATA_ORIGIN}/data`;
const save = (m: ManifestEntry[]): void => writeFileSync(resolve(dir, "manifest.json"), `${JSON.stringify(m, null, 2)}\n`);
const recordFile = (id: string): string => resolve(dir, "records", `${id}.json`);
const saveRecord = (r: ErrorEntry): void => {
  mkdirSync(resolve(dir, "records"), { recursive: true });
  writeFileSync(recordFile(r.id), `${JSON.stringify(r, null, 2)}\n`);
};

const repoCache = new Map<string, ErrorEntry[]>();
async function repoRecords(repo: string): Promise<ErrorEntry[]> {
  let records = repoCache.get(repo);
  if (!records) {
    const from = `${data}/repos/${repo}.json`;
    if (/^https?:/.test(data)) {
      const res = await fetch(from, { signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`${from}: HTTP ${res.status}`);
      records = (await res.json()) as ErrorEntry[];
    } else records = JSON.parse(readFileSync(from, "utf8")) as ErrorEntry[];
    repoCache.set(repo, records);
  }
  return records;
}

function report(problems: string[], ok: string): void {
  if (problems.length === 0) return console.log(ok);
  console.error(`${problems.length} problem(s):\n  ${problems.join("\n  ")}`);
  process.exitCode = 1;
}

async function add(): Promise<void> {
  const manifest = readManifest(dir);
  const problems: string[] = [];
  let added = 0;
  for (const line of readFileSync(0, "utf8").split("\n").filter((l) => l.trim())) {
    const [oldPath, recordId] = line.trim().split(/\s+/);
    if (manifest.some((m) => m.recordId === recordId)) continue;
    const repo = oldPath!.split("/").slice(1, 3).join("/");
    const record = (await repoRecords(repo)).find((r) => r.id === recordId);
    if (!record) { problems.push(`${oldPath}: no record ${recordId} in ${repo}`); continue; }
    const slug = `${repo}/${launchSlug(record.errorCode, record.errorMessage)}`;
    if (manifest.some((m) => m.slug === slug)) { problems.push(`${oldPath}: ${slug} is already taken`); continue; }
    saveRecord(record);
    manifest.push({ slug, recordId: recordId!, oldPath: oldPath!, status: "candidate", publishedAt: null, updatedAt: null, contentHash: null });
    added++;
  }
  save(manifest);
  report(problems, `added ${added}`);
}

async function refresh(): Promise<void> {
  const problems: string[] = [];
  let changed = 0;
  for (const m of readManifest(dir)) {
    const repo = m.slug.split("/").slice(0, 2).join("/");
    const record = (await repoRecords(repo)).find((r) => r.id === m.recordId);
    if (!record) { problems.push(`${m.slug}: record ${m.recordId} is gone from the dataset; kept the saved copy`); continue; }
    if (existsSync(recordFile(m.recordId)) && readFileSync(recordFile(m.recordId), "utf8") === `${JSON.stringify(record, null, 2)}\n`) continue;
    saveRecord(record);
    changed++;
  }
  console.log(`${changed} record(s) updated`);
  report(problems, "every record is still in the dataset");
}

function stamp(slugs: string[]): void {
  const manifest = readManifest(dir);
  if (slugs.length === 0) throw new Error("stamp needs at least one slug");
  for (const slug of slugs) {
    const m = manifest.find((x) => x.slug === slug);
    if (!m) throw new Error(`${slug} is not in the manifest`);
    const hash = contentHash(dir, m);
    if (hash === m.contentHash && (m.status !== "published" || m.publishedAt)) { console.log(`${slug}: unchanged`); continue; }
    m.contentHash = hash;
    if (m.status === "published") m.publishedAt ??= new Date().toISOString();
    m.updatedAt = new Date().toISOString();
    console.log(`${slug}: stamped`);
  }
  save(manifest);
}

function run(slugs: string[]): void {
  if (slugs.length === 0) throw new Error("run needs at least one slug");
  for (const slug of slugs) {
    const r = reproduce(resolve(dir, "repro", slug));
    console.log(`${slug}: ${r.versions.join(", ")}; fails exit ${r.fails.exitCode}, works exit ${r.works.exitCode}, ${r.cases.length} more calls`);
  }
}

const [command, ...args] = process.argv.slice(2);
const dist = resolve(process.env.ERRSCOUT_OUT_DIR || "dist-errscout");
function previousSitemap(): string | undefined {
  const at = args.indexOf("--previous-sitemap");
  if (at !== -1 && !args[at + 1]) throw new Error("--previous-sitemap needs a file");
  return at === -1 ? undefined : readFileSync(args[at + 1]!, "utf8");
}
if (command === "add") await add();
else if (command === "refresh") await refresh();
else if (command === "run") run(args);
else if (command === "stamp") stamp(args);
else if (command === "check") {
  for (const a of manifestAdvice(dir)) console.log(`advice: ${a}`);
  report(manifestProblems(dir), `${readManifest(dir).length} manifest entries are valid`);
}
else if (command === "audit") {
  report(auditDist({ dist, launchDir: dir, preview: isPreview(), previousSitemap: previousSitemap() }), "errscout audit: all checks pass");
} else if (command === "indexnow") {
  const urls = changedUrls(readFileSync(resolve(dist, "sitemap.xml"), "utf8"), previousSitemap());
  if (urls.length > 0) await announce(urls);
  console.log(`IndexNow: sent ${urls.length} address(es)`);
} else {
  console.error("usage: errscout add | refresh | run <slug>... | stamp <slug>... | check | audit [--previous-sitemap <file>] | indexnow [--previous-sitemap <file>]");
  process.exitCode = 2;
}
