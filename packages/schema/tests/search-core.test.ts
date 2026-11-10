import { describe, it, expect } from "vitest";
import {
  buildSearchIndex,
  shardedSearch,
  indexTokens,
  queryTokens,
  messageTemplateRegex,
  lookupById,
  tokenShard,
  TOKEN_SHARDS,
  type IndexError,
  type ShardJsonFetcher,
} from "../src/search-core.js";

function entry(overrides: Partial<IndexError> & { id: string; msg: string }): IndexError {
  return {
    repo: "axios/axios",
    slug: overrides.id,
    code: null,
    pattern: overrides.msg,
    type: "exception",
    cls: null,
    tags: [],
    sev: "error",
    ...overrides,
  };
}

const ENTRIES: IndexError[] = [
  entry({ id: "aa00000000000001", msg: "Request failed with status code", code: "ERR_BAD_RESPONSE" }),
  entry({ id: "bb00000000000002", msg: "timeout of {n} ms exceeded", code: "ECONNABORTED" }),
  entry({ id: "cc00000000000003", msg: "connect ECONNREFUSED at address", repo: "nodejs/node" }),
  entry({ id: "dd00000000000004", msg: "self signed certificate in certificate chain" }),
  entry({ id: "ee00000000000005", msg: "unexpected token in JSON at position" }),
];

/** Serve the built files back like the CDN would. */
function fetcherOver(files: { relPath: string; content: string }[]): ShardJsonFetcher & { fetches: string[] } {
  const byPath = new Map(files.map((f) => [f.relPath, f.content]));
  const fn = (async (relPath: string) => {
    fn.fetches.push(relPath);
    const c = byPath.get(relPath);
    return c === undefined ? null : JSON.parse(c);
  }) as ShardJsonFetcher & { fetches: string[] };
  fn.fetches = [];
  return fn;
}

describe("sharded search index", () => {
  it("round-trips: exact code tier", async () => {
    const fetchJson = fetcherOver(buildSearchIndex(ENTRIES));
    const hits = await shardedSearch("got ERR_BAD_RESPONSE from server", fetchJson);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.entry.id).toBe("aa00000000000001");
    expect(hits[0]!.matchType).toBe("exact-code");
    expect(hits[0]!.score).toBe(1);
  });

  it("round-trips: fuzzy tier ranks the right message first", async () => {
    const fetchJson = fetcherOver(buildSearchIndex(ENTRIES));
    const hits = await shardedSearch("self signed certificate in chain", fetchJson);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0]!.entry.id).toBe("dd00000000000004");
    expect(hits[0]!.matchType).toBe("fuzzy");
    expect(hits[0]!.score).toBeGreaterThan(0.4);
  });

  it("repo filter restricts hits", async () => {
    const fetchJson = fetcherOver(buildSearchIndex(ENTRIES));
    const hits = await shardedSearch("connect ECONNREFUSED at address", fetchJson, { repo: "axios/axios" });
    expect(hits.every((h) => h.entry.repo === "axios/axios")).toBe(true);
    expect(hits.some((h) => h.entry.id === "cc00000000000003")).toBe(false);
  });

  it("query cost is O(query): only summary, hot files, query shards and hit chunks", async () => {
    const fetchJson = fetcherOver(buildSearchIndex(ENTRIES));
    await shardedSearch("timeout exceeded", fetchJson);
    // No fetch of every token shard — just the ones the query tokens hash to.
    const tokenFetches = fetchJson.fetches.filter((p) => p.startsWith("search/tokens/"));
    expect(tokenFetches.length).toBeLessThanOrEqual(2);
  });

  it("lookupById resolves through the id shards", async () => {
    const fetchJson = fetcherOver(buildSearchIndex(ENTRIES));
    const e = await lookupById("cc00000000000003", fetchJson);
    expect(e?.repo).toBe("nodejs/node");
    expect(await lookupById("0123456789abcdef", fetchJson)).toBeNull();
  });

  it("misses return empty, not errors", async () => {
    const fetchJson = fetcherOver(buildSearchIndex(ENTRIES));
    expect(await shardedSearch("völlig unrelated Zeichenkette", fetchJson)).toEqual([]);
    expect(await shardedSearch("", fetchJson)).toEqual([]);
  });

  it("empty dataset builds a servable index", async () => {
    const fetchJson = fetcherOver(buildSearchIndex([]));
    expect(await shardedSearch("anything", fetchJson)).toEqual([]);
  });

  it("token shards spread and stay in range", () => {
    const shards = new Set(["error", "timeout", "certificate", "connect", "token", "request"].map(tokenShard));
    expect([...shards].every((s) => s >= 0 && s < TOKEN_SHARDS)).toBe(true);
    expect(shards.size).toBeGreaterThan(1);
  });
});

describe("message templates", () => {
  const matches = (template: string, message: string): boolean => messageTemplateRegex(template)?.re.test(message) ?? false;

  it("turns every placeholder dialect the corpus uses into a wildcard", () => {
    // Each pair is a real corpus message and the text it produces at runtime.
    const cases: [string, string][] = [
      ["unknown command %q for %q", 'Error: unknown command "deploi" for "myctl"'], // Go
      ["failed to lock s3 state: %w", "failed to lock s3 state: ConditionalCheckFailedException"],
      ["%[1]s: unknown shorthand flag: %[2]q", "kubectl: unknown shorthand flag: 'z'"],
      ["No route matches #{constraints.inspect}, missing required keys: #{keys}", "No route matches {:id=>nil}, missing required keys: [:id]"], // Ruby
      ["Target class [$concrete] does not exist.", "Target class [App\\Http\\UserController] does not exist."], // PHP
      ["Auth guard [{$name}] is not defined.", "Auth guard [api] is not defined."],
      ["Exceeded {self.max_redirects} redirects.", "TooManyRedirects: Exceeded 30 redirects."], // Python
      ["Connection to %(host)s timed out", "Connection to db.internal timed out"],
      ["Unknown adapter '${id}'", "Error: Unknown adapter 'fetchh'"], // JS
      ["maxContentLength size of ' + maxContentLength + ' exceeded", "AxiosError: maxContentLength size of 2000 exceeded"],
      ["unknown value for etag function: ' + val", "TypeError: unknown value for etag function: 5"],
      ["Could not find type '{0}' in assembly '{1}'.", "Could not find type 'Acme.Order' in assembly 'Acme.Core'."], // .NET
      ["No qualifying bean of type '{}' available", "No qualifying bean of type 'com.acme.Repo' available"], // SLF4J
    ];
    for (const [template, message] of cases) expect(matches(template, message), template).toBe(true);
  });

  it("requires only the first sentence of a message that runs on", () => {
    const template =
      "Can't bind to '${propName}' since it isn't a known property of '${tagName}'${loc}. 1. If '${tagName}' is an Angular component, then verify that it is included in the '@Component.imports'.";
    expect(matches(template, "Can't bind to 'ngModel' since it isn't a known property of 'input'.")).toBe(true);
    expect(matches(template, "Can't bind to 'ngModel' since it is a property")).toBe(false);
  });

  it("does not cut a head so short that it would match anything", () => {
    // "Error." is a label, not the message: the head runs on to the next sentence.
    expect(matches("Error. The configuration file could not be parsed.", "Error. The network is down.")).toBe(false);
  });

  it("refuses a template with nothing literal in it", () => {
    for (const template of ["{e}", "${err}", "%s", "%w: %q", "{}, {}"]) {
      expect(messageTemplateRegex(template), template).toBeNull();
    }
  });

  it("treats regex metacharacters in a message as text", () => {
    expect(matches("app.use() requires a middleware function", "TypeError: app.use() requires a middleware function")).toBe(true);
    expect(matches("app.use() requires a middleware function", "appXuse() requires a middleware function")).toBe(false);
  });
});

describe("tokenization", () => {
  it("indexes a template's words and not its placeholder names", () => {
    expect([...indexTokens("Exceeded {self.max_redirects} redirects.")].sort()).toEqual(["exceeded", "redirects"]);
    expect([...indexTokens("Unknown adapter '${id}'")].sort()).toEqual(["adapter", "unknown"]);
  });

  it("keeps the words around apostrophes that the old normalizer paired into quotes", () => {
    const t = indexTokens("Can't bind to '${propName}' since it isn't a known property of '${tagName}'.");
    for (const word of ["bind", "since", "known", "property"]) expect(t.has(word), word).toBe(true);
  });

  it("indexes the first sentence only", () => {
    const t = indexTokens(
      "Requires Babel \"${range}\", but was loaded with \"${version}\". If you are sure you have a compatible version, check your build process."
    );
    expect(t.has("requires")).toBe(true);
    expect(t.has("compatible")).toBe(false);
  });

  it("drops the user's paths and URLs from a query but keeps a slash between words", () => {
    const t = queryTokens("ERROR: file or directory not found: tests/unit/test_api.py see https://example.com/docs/errors");
    expect(t).toEqual(["error", "file", "or", "directory", "not", "found", "see"]);
    expect(queryTokens("couldn't resolve module/action 'x'")).toContain("action");
    expect(queryTokens("at new View (/srv/app/node_modules/express/lib/view.js:61:11)")).toEqual(["at", "new", "view"]);
  });

  it("keeps a message that arrives quoted", () => {
    expect(queryTokens("KeyError: 'Spider not found: quotes'")).toEqual(["keyerror", "spider", "not", "found", "quotes"]);
  });
});

describe("index layout", () => {
  it("ships a repo range table and says so in the summary", () => {
    const files = buildSearchIndex(ENTRIES, { "axios/axios": 105000, "nodejs/node": 107000 });
    const byPath = new Map(files.map((f) => [f.relPath, JSON.parse(f.content)]));
    expect(byPath.get("search/summary.json").repoRanges).toBe(true);
    expect(byPath.get("search/repos.json")).toEqual({
      runs: [
        ["axios/axios", 0, 2],
        ["nodejs/node", 2, 1],
        ["axios/axios", 3, 2],
      ],
      stars: { "axios/axios": 105000, "nodejs/node": 107000 },
    });
  });
});
