/**
 * Measure search quality on real pasted errors against a full published
 * dataset — the number the unit tests cannot give, because ranking against
 * 3,000 records is not ranking against 500,000.
 *
 *   pnpm --filter @errlookup/schema exec tsx scripts/search-eval.ts [dataset]
 *
 * `dataset` is a `/data` base URL (default: the live site) or a local export
 * directory. Downloads the index parts once (about 30 MB) — do not loop it
 * against production.
 *
 * Prints two rows. "as published" searches the dataset's own search shards,
 * which is what the site and the MCP do today. "re-exported" rebuilds the
 * shards from the same records with the current exporter, which is what they
 * will do after the next export. A gap between the rows is index-side work
 * waiting on an export, not a regression.
 *
 * Reference, dataset 2026-09-23T08:17:48.524Z (504,328 records), 99 queries:
 *
 *                           first   top five   no result
 *   before 2026-11 ranking   63.6%    81.8%        4
 *   as published             84.8%    93.9%        0
 *   re-exported              96.0%   100.0%        0
 */
import { readFileSync, existsSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { resolve } from "node:path";
import { buildSearchIndex, shardedSearch, type IndexError, type ShardJsonFetcher } from "../src/search-core.js";

interface Query {
  q: string;
  repo: string;
  gold: string;
}

const base = process.argv[2] ?? "https://errors.standardbeagle.com/data";
const remote = /^https?:\/\//.test(base);

async function readRaw(relPath: string): Promise<Buffer | null> {
  if (remote) {
    const res = await fetch(`${base.replace(/\/$/, "")}/${relPath}`);
    return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
  }
  const p = resolve(base, relPath);
  return existsSync(p) ? readFileSync(p) : null;
}

async function readJson<T>(relPath: string): Promise<T | null> {
  const raw = await readRaw(relPath);
  if (!raw) return null;
  // A local export keeps the parts gzipped; a CDN may already have inflated them.
  const text = raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw).toString("utf8") : raw.toString("utf8");
  return JSON.parse(text) as T;
}

function memo(read: (relPath: string) => Promise<unknown>): ShardJsonFetcher {
  const cache = new Map<string, Promise<unknown>>();
  return (<T,>(relPath: string) => {
    if (!cache.has(relPath)) cache.set(relPath, read(relPath));
    return cache.get(relPath) as Promise<T | null>;
  }) as ShardJsonFetcher;
}

async function measure(label: string, queries: Query[], fetchJson: ShardJsonFetcher): Promise<void> {
  let first = 0;
  let five = 0;
  let none = 0;
  const tiers: Record<string, number> = {};
  const misses: string[] = [];
  for (const q of queries) {
    const hits = await shardedSearch(q.q, fetchJson, { limit: 5 });
    const gold = new RegExp(q.gold, "is");
    const pos = hits.findIndex((h) => h.entry.repo === q.repo && gold.test(h.entry.msg));
    if (hits.length === 0) none++;
    if (pos === 0) first++;
    if (pos >= 0) five++;
    else misses.push(`    ${q.repo}: ${q.q.slice(0, 70).replace(/\s+/g, " ")}`);
    const tier = pos >= 0 ? hits[pos]!.matchType : "miss";
    tiers[tier] = (tiers[tier] ?? 0) + 1;
  }
  const pct = (n: number): string => `${((100 * n) / queries.length).toFixed(1)}%`;
  console.log(`${label.padEnd(14)} first ${pct(first).padStart(6)}   top five ${pct(five).padStart(6)}   no result ${none}   ${JSON.stringify(tiers)}`);
  if (misses.length > 0) console.log(`  not in the top five:\n${misses.join("\n")}`);
}

const queries = JSON.parse(
  readFileSync(new URL("../tests/fixtures/real-world-queries.json", import.meta.url), "utf8")
) as Query[];

const manifest = await readJson<{ datasetVersion: string; counts: { errors: number }; files: Record<string, { path: string }> }>(
  "manifest.json"
);
if (!manifest) throw new Error(`no manifest.json under ${base}`);
console.log(`dataset ${manifest.datasetVersion} (${manifest.counts.errors.toLocaleString("en-US")} records), ${queries.length} queries`);

await measure("as published", queries, memo((p) => readJson(p)));

const parts = Object.entries(manifest.files)
  .filter(([key]) => /^index(-\d+)?$/.test(key))
  .sort(([a], [b]) => a.localeCompare(b, "en", { numeric: true }));
const entries: IndexError[] = [];
for (const [, file] of parts) {
  const part = await readJson<{ errors: IndexError[] }>(file.path.replace(/^\/data\//, ""));
  if (!part) throw new Error(`could not read ${file.path}`);
  // Not push(...part.errors): a quarter of a million arguments overflows the stack.
  for (const e of part.errors) entries.push(e);
}
const repos = (await readJson<{ repo: string; stars: number }[]>("repos.json")) ?? [];
const built = new Map(buildSearchIndex(entries, Object.fromEntries(repos.map((r) => [r.repo, r.stars]))).map((f) => [f.relPath, f.content]));
await measure("re-exported", queries, memo(async (p) => (built.has(p) ? JSON.parse(built.get(p)!) : null)));
