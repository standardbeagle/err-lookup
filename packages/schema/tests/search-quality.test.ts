import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import {
  buildSearchIndex,
  shardedSearch,
  normalizeForFuzzy,
  tokenShard,
  idShard,
  TOKEN_SHARDS,
  META_CHUNK,
  WEIGHT_SCALE,
  type IndexError,
  type ShardJsonFetcher,
  type ShardedHit,
} from "../src/search-core.js";

/**
 * Search quality on real pasted errors.
 *
 * `real-world-queries.json` is 99 error strings as people paste them — with
 * the exception class in front, their own paths and names filled in, sometimes
 * a trace underneath — for libraries the dataset covers, each with the record
 * it should find (`repo` plus a regex over the record's message).
 *
 * `search-corpus-sample.json.gz` is a 3,151-record subset of the dataset
 * published 2026-09-23: every gold record, the fifteen hardest distractors the
 * full 504,328-record index returned for each query under both the old and the
 * new ranking, and a random sample. Thresholds here are for THIS subset; the
 * full-corpus numbers, and how to re-measure them, are in
 * scripts/search-eval.ts.
 */
interface Query {
  q: string;
  repo: string;
  gold: string;
}

const fixture = JSON.parse(
  gunzipSync(readFileSync(new URL("./fixtures/search-corpus-sample.json.gz", import.meta.url))).toString("utf8")
) as { stars: Record<string, number>; entries: Pick<IndexError, "id" | "repo" | "slug" | "code" | "msg">[] };
const queries = JSON.parse(
  readFileSync(new URL("./fixtures/real-world-queries.json", import.meta.url), "utf8")
) as Query[];

const entries: IndexError[] = fixture.entries.map((e) => ({
  ...e,
  pattern: e.msg,
  type: "exception",
  cls: null,
  tags: [],
  sev: "error",
}));

function fetcherOver(files: { relPath: string; content: string }[]): ShardJsonFetcher & { fetches: string[] } {
  const byPath = new Map(files.map((f) => [f.relPath, f.content]));
  const parsed = new Map<string, unknown>();
  const fn = (async (relPath: string) => {
    fn.fetches.push(relPath);
    if (!parsed.has(relPath)) {
      const c = byPath.get(relPath);
      parsed.set(relPath, c === undefined ? null : JSON.parse(c));
    }
    return parsed.get(relPath);
  }) as ShardJsonFetcher & { fetches: string[] };
  fn.fetches = [];
  return fn;
}

/**
 * The index as every dataset published before 2026-11 has it: entries cut by
 * `normalizeForFuzzy` over the whole raw template, no repo range table. The
 * live site serves exactly this until the next export, and MCP clients keep
 * old versions cached, so the reader has to stay good against it.
 */
function buildLegacyIndex(all: IndexError[]): { relPath: string; content: string }[] {
  const df = new Map<string, number>();
  const tokens = all.map((e) => {
    const t = new Set(normalizeForFuzzy(e.msg).split(" ").filter(Boolean));
    for (const x of t) df.set(x, (df.get(x) ?? 0) + 1);
    return t;
  });
  const idf = (t: string): number => Math.log((all.length + 1) / ((df.get(t) ?? 0) + 1)) + 1;
  const shards: Record<string, [number, number[]]>[] = Array.from({ length: TOKEN_SHARDS }, () => Object.create(null));
  const norms: number[] = [];
  tokens.forEach((set, idx) => {
    let sq = 0;
    for (const t of set) {
      const w = idf(t);
      sq += w * w;
      (shards[tokenShard(t)]![t] ??= [Math.round(w * WEIGHT_SCALE), []])[1].push(idx);
    }
    norms[idx] = Math.round(Math.sqrt(sq) * WEIGHT_SCALE);
  });
  const codes: Record<string, number[]> = {};
  const ids: Record<string, number>[] = Array.from({ length: TOKEN_SHARDS }, () => ({}));
  all.forEach((e, idx) => {
    if (e.code) (codes[e.code] ??= []).push(idx);
    ids[idShard(e.id)]![e.id] = idx;
  });
  const hex = (i: number): string => i.toString(16).padStart(2, "0");
  const files = [
    {
      relPath: "search/summary.json",
      content: JSON.stringify({ entryCount: all.length, tokenShards: TOKEN_SHARDS, metaChunk: META_CHUNK, weightScale: WEIGHT_SCALE }),
    },
    { relPath: "search/codes.json", content: JSON.stringify(codes) },
    { relPath: "search/norms.json", content: JSON.stringify(norms) },
    ...shards.map((s, i) => ({ relPath: `search/tokens/${hex(i)}.json`, content: JSON.stringify(s) })),
    ...ids.map((s, i) => ({ relPath: `search/ids/${hex(i)}.json`, content: JSON.stringify(s) })),
  ];
  for (let k = 0; k * META_CHUNK < all.length; k++) {
    files.push({ relPath: `search/meta/${k}.json`, content: JSON.stringify(all.slice(k * META_CHUNK, (k + 1) * META_CHUNK)) });
  }
  return files;
}

async function measure(fetchJson: ShardJsonFetcher): Promise<{ top1: number; top5: number; none: number; misses: string[] }> {
  let top1 = 0;
  let top5 = 0;
  let none = 0;
  const misses: string[] = [];
  for (const q of queries) {
    const hits = await shardedSearch(q.q, fetchJson, { limit: 5 });
    const gold = new RegExp(q.gold, "is");
    const pos = hits.findIndex((h) => h.entry.repo === q.repo && gold.test(h.entry.msg));
    if (hits.length === 0) none++;
    if (pos === 0) top1++;
    if (pos >= 0) top5++;
    else misses.push(`${q.repo}: ${q.q.slice(0, 60)}`);
  }
  return { top1, top5, none, misses };
}

let current: ShardJsonFetcher & { fetches: string[] };
let legacy: ShardJsonFetcher & { fetches: string[] };
const find = (q: string, f: ShardJsonFetcher = current, limit = 5): Promise<ShardedHit[]> => shardedSearch(q, f, { limit });

beforeAll(() => {
  current = fetcherOver(buildSearchIndex(entries, fixture.stars));
  legacy = fetcherOver(buildLegacyIndex(entries));
});

describe("search quality on real pasted errors", () => {
  it("has a gold record in the sample for every query", () => {
    for (const q of queries) {
      const gold = new RegExp(q.gold, "is");
      expect(entries.some((e) => e.repo === q.repo && gold.test(e.msg)), q.q.slice(0, 60)).toBe(true);
    }
  });

  it("puts the right record first for at least 92 of 99 and in the top five for 97", async () => {
    const r = await measure(current);
    // Measured on this sample 2026-11-09: 95 of 99 first, 99 of 99 in five.
    expect(r.none).toBe(0);
    expect(r.top1, `first: ${r.top1}/${queries.length}`).toBeGreaterThanOrEqual(92);
    expect(r.top5, `top five misses: ${r.misses.join(" | ")}`).toBeGreaterThanOrEqual(97);
  });

  it("stays good against an index exported before the tokenizer changed", async () => {
    const r = await measure(legacy);
    // Measured on this sample 2026-11-09: 84 of 99 first, 93 in five. On the
    // full published index the ranking this replaced scored 63 and 81.
    expect(r.none).toBe(0);
    expect(r.top1, `first: ${r.top1}/${queries.length}`).toBeGreaterThanOrEqual(80);
    expect(r.top5, `top five misses: ${r.misses.join(" | ")}`).toBeGreaterThanOrEqual(90);
  });
});

describe("the failures the test set found", () => {
  it("does not answer a log line that starts ERROR: with the records whose code is ERROR", async () => {
    // Live on 2026-11-09 this returned five records with errorCode "ERROR" at
    // score 1 — for every pasted line carrying a log level.
    for (const f of [current, legacy]) {
      const hits = await find("ERROR: No matching distribution found for tensorflow==2.99.0", f);
      expect(hits[0]!.entry.repo).toBe("pypa/pip");
      expect(hits.every((h) => h.entry.code !== "ERROR")).toBe(true);
    }
  });

  it("still finds the code ERROR when that is the whole query", async () => {
    const hits = await find("ERROR");
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((h) => h.matchType === "exact-code" && h.entry.code === "ERROR")).toBe(true);
  });

  it("reports a template filled in with the user's values as a pattern match", async () => {
    const hits = await find("requests.exceptions.TooManyRedirects: Exceeded 30 redirects.");
    expect(hits[0]!.entry.repo).toBe("psf/requests");
    expect(hits[0]!.matchType).toBe("pattern");
    expect(hits[0]!.score).toBeGreaterThanOrEqual(0.9);
    expect(hits[0]!.score).toBeLessThan(1);
  });

  it("reads a message that arrives inside quotes", async () => {
    const hits = await find("KeyError: 'Spider not found: quotes'");
    expect(hits[0]!.entry.repo).toBe("scrapy/scrapy");
  });

  it("is not thrown by a stack trace under the message", async () => {
    const hits = await find(
      "Error: No default engine was specified and no extension was provided.\n" +
        "    at new View (/srv/app/node_modules/express/lib/view.js:61:11)\n" +
        "    at Function.render (/srv/app/node_modules/express/lib/application.js:587:12)"
    );
    expect(hits[0]!.entry.repo).toBe("expressjs/express");
    expect(hits[0]!.matchType).toBe("pattern");
  });

  it("matches the first sentence of a message that runs on into advice", async () => {
    const hits = await find("Can't bind to 'ngModel' since it isn't a known property of 'input'.");
    expect(hits[0]!.entry.repo).toBe("angular/angular");
  });

  it("does not let a path in the paste pull in entries about its words", async () => {
    const hits = await find("ERROR: file or directory not found: tests/unit/test_api.py");
    expect(hits[0]!.entry.msg.toLowerCase()).toContain("file or directory not found");
  });

  it("orders records that share an error code by how well their message fits", async () => {
    const hits = await find("UND_ERR_INVALID_ARG: Argument opts.agent must implement Agent");
    expect(hits[0]!.matchType).toBe("exact-code");
    expect(hits[0]!.entry.msg).toBe("Argument opts.agent must implement Agent");
  });

  it("prefers the library the input names when the same message is in several", async () => {
    const hits = await find("com.google.gson.JsonSyntaxException: duplicate key: userId");
    expect(hits[0]!.entry.repo).toBe("google/gson");
  });

  it("survives a word that is also a property of every object", async () => {
    // "x is not a constructor": on a shard with no such token, a plain property
    // lookup found Object.prototype.constructor and iterated a function.
    const tiny = fetcherOver(buildSearchIndex(entries.slice(0, 5), {}));
    await expect(shardedSearch("TypeError: Foo is not a constructor", tiny)).resolves.toBeDefined();
  });

  it("returns nothing for text that is not an error", async () => {
    for (const q of [
      "the quick brown fox jumps over the lazy dog",
      "how do I center a div",
      "please summarise the attached quarterly sales report for the board",
      "12345",
    ]) {
      const hits = await find(q);
      expect(hits.filter((h) => h.matchType !== "fuzzy"), q).toEqual([]);
      expect(hits.every((h) => h.score < 0.9), q).toBe(true);
    }
  });
});

describe("what a query costs", () => {
  it("reads the repo of a filtered search from the range table, not from meta chunks", async () => {
    const f = fetcherOver(buildSearchIndex(entries, fixture.stars));
    const hits = await shardedSearch("file or directory not found", f, { repo: "pytest-dev/pytest", limit: 5 });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((h) => h.entry.repo === "pytest-dev/pytest")).toBe(true);
    // Dozens of repos carry this message. Without the table every candidate's
    // chunk was fetched just to learn it was the wrong repo.
    expect(f.fetches.filter((p) => p.startsWith("search/meta/")).length).toBeLessThanOrEqual(2);
  });

  it("does not ask an older dataset for the range table it does not have", async () => {
    const f = fetcherOver(buildLegacyIndex(entries));
    await shardedSearch("Exceeded 30 redirects.", f);
    expect(f.fetches).not.toContain("search/repos.json");
  });

  it("bounds the shards a pasted trace can pull, however long it is", async () => {
    const f = fetcherOver(buildSearchIndex(entries, fixture.stars));
    const trace = Array.from({ length: 200 }, (_, i) => `    at frame${i} handler${i} (module${i}) reason${i}`).join("\n");
    await shardedSearch(`Error: Exceeded 30 redirects.\n${trace}`, f);
    expect(f.fetches.filter((p) => p.startsWith("search/tokens/")).length).toBeLessThanOrEqual(32);
  });
});
