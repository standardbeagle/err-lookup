/**
 * Search primitives shared by the exporter (build side), the MCP server
 * (offline full-index search), and the site's Pages Function (sharded static
 * search). One tokenizer everywhere: an index built with a different
 * normalization than the query silently returns nothing.
 */

/** Compact per-error search entry (index.json and search/meta/*.json rows). */
export interface IndexError {
  id: string;
  repo: string;
  slug: string;
  code: string | null;
  msg: string;
  pattern: string;
  type: string;
  cls: string | null;
  tags: string[];
  sev: string;
}

/** Extract SCREAMING_SNAKE and E[A-Z]+ tokens (error-code candidates). */
export function extractCodeTokens(input: string): Set<string> {
  const tokens = new Set<string>();
  for (const m of input.matchAll(/\b[A-Z][A-Z0-9_]{2,}\b/g)) tokens.add(m[0]);
  for (const m of input.matchAll(/\bE[A-Z]+\b/g)) tokens.add(m[0]);
  return tokens;
}

/** Normalize text for fuzzy matching: lowercase, strip digits/paths/hex/quotes. */
export function normalizeForFuzzy(s: string): string {
  return s
    .toLowerCase()
    .replace(/\/[\w./-]+/g, " ") // paths
    .replace(/0x[0-9a-f]+/g, " ") // hex
    .replace(/\b\d+\b/g, " ") // numbers
    .replace(/'[^']*'|"[^"]*"/g, " ") // quoted strings
    .replace(/[^a-z ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ---------------------------------------------------------------------------
// Sharded static index (§5.4) — layout constants and the query engine.
// ---------------------------------------------------------------------------

export const TOKEN_SHARDS = 256;
/**
 * Entries per `search/meta/<k>.json`. This is the granularity of a random
 * metadata read: a query that returns five hits pays for five whole chunks,
 * so an oversized chunk is pure amplification (at 2000 it was ~790 KB per
 * chunk to deliver five ~400-byte rows). Readers take the value from
 * `summary.metaChunk`, so changing it here re-chunks on the next publish
 * without breaking a client pinned to an older dataset.
 */
export const META_CHUNK = 250;
/** idf weights and norms ship as integers: round(value * WEIGHT_SCALE). */
export const WEIGHT_SCALE = 100;
export const FUZZY_THRESHOLD = 0.4;

/** FNV-1a 32-bit — tiny, stable across JS runtimes, good enough spread. */
export function tokenShard(token: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < token.length; i++) {
    h ^= token.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) % TOKEN_SHARDS;
}

export function tokenShardPath(token: string): string {
  return `search/tokens/${tokenShard(token).toString(16).padStart(2, "0")}.json`;
}

/** Error ids are 16 hex chars; their first two spread uniformly. */
export function idShard(id: string): number {
  return Number.parseInt(id.slice(0, 2), 16) % TOKEN_SHARDS;
}

export function idShardPath(id: string): string {
  return `search/ids/${idShard(id).toString(16).padStart(2, "0")}.json`;
}

/** Resolve one error id to its compact entry via the id shards. */
export async function lookupById(id: string, fetchJson: ShardJsonFetcher): Promise<IndexError | null> {
  const [summary, ids] = await Promise.all([
    fetchJson<SearchSummary>("search/summary.json"),
    fetchJson<Record<string, number>>(idShardPath(id)),
  ]);
  const idx = ids?.[id];
  if (summary == null || idx == null) return null;
  const chunk = await fetchJson<IndexError[]>(`search/meta/${Math.floor(idx / summary.metaChunk)}.json`);
  return chunk?.[idx % summary.metaChunk] ?? null;
}

export interface SearchSummary {
  entryCount: number;
  tokenShards: number;
  metaChunk: number;
  weightScale: number;
  /**
   * The dataset ships `search/repos.json`. Declared here rather than probed
   * for: a reader that asked every older dataset for a file it does not have
   * would turn each search into a guaranteed miss against the origin — the
   * MCP's promise of answering from disk inside the poll interval included.
   */
  repoRanges?: boolean;
}

/** token -> [scaledIdf, [entryIdx, ...]] */
export type TokenShardFile = Record<string, [number, number[]]>;

export interface ShardedHit {
  entry: IndexError;
  score: number;
  matchType: "exact-code" | "pattern" | "fuzzy";
}

/** Read-side interface: fetch a dataset-relative JSON file, null on miss. */
export type ShardJsonFetcher = <T>(relPath: string) => Promise<T | null>;

export interface SearchIndexFile {
  relPath: string;
  content: string;
}

const SLOT = "\u0001";

/**
 * Mark the placeholders of a source-level message template with SLOT.
 *
 * The dataset's stored `messagePattern` covers `${x}`, `{x}`, `%s` and `%d`,
 * and leaves the rest literal — Go's `%q`/`%w`/`%v`, Ruby's `#{x}`, PHP's
 * `$x`, and string concatenation (`"... ' + name + '"`) — so a large share of
 * the corpus's templates can never match the text they produce.
 */
function markTemplateSlots(msg: string): string {
  let s = msg;
  // Ruby interpolation first: its braces would otherwise be read as a bare
  // {name} slot and leave the '#' behind as a literal.
  s = s.replace(/#\{[^}]*\}/g, SLOT);
  s = s.replace(/\$\{[^}]*\}/g, SLOT); // JS template literal
  s = s.replace(/\{\$[^}]*\}/g, SLOT); // PHP {$var}
  s = s.replace(/%\([^)]*\)[sdifgerx]/g, SLOT); // Python %(name)s
  s = s.replace(/%(?:\[\d+\])?[-+# 0]*\d*(?:\.\d+)?[sdifjvqwxXTrucgeEt]/g, SLOT); // printf family
  s = s.replace(/\{[^{}]*\}/g, SLOT); // {0} {name} {} {x!r} {:?}
  s = s.replace(/\$[A-Za-z_][\w>-]*(?:\[[^\]]*\])*/g, SLOT); // PHP / shell $var
  // String concatenation captured mid-expression: ' + expr + ' or " . $expr . "
  s = s.replace(/["'`]\s*[+.]\s*[^"'`+]{1,80}?\s*[+.]\s*["'`]/g, SLOT);
  s = s.replace(/["'`]\s*\+\s*[\w.$()[\]]{1,80}\s*$/g, SLOT); // trailing: ' + expr
  return s;
}

/**
 * File paths and URLs: rooted, or with two separators, or ending in a file
 * extension. In a pasted message they are the user's own —
 * `tests/unit/test_api.py` matched every entry about "tests" — and in a
 * template they are a docs link no one searches by. A single slash between
 * words ("class/function", "module/action") is message text and stays.
 */
const FILE_PATH_RE =
  /(?:[a-z][a-z0-9+.-]*:\/\/\S+)|(?:(?:~|\.{1,2}|[A-Za-z]:)?[\\/][\w.@~+-]+(?:[\\/][\w.@~+-]*)+(?::\d+)*)|(?:[\w.@~+-]+(?:[\\/][\w.@~+-]+){2,}(?::\d+)*)|(?:[\w.@~+-]+[\\/][\w.@~+-]+\.[A-Za-z]{1,5}(?::\d+)*\b)/g;

/**
 * Letters of a message that are its own — what is left once the placeholders
 * are taken out. `{e}`, `${err}` and `%w: %q` have none: the record documents
 * whatever some other error said, and has no text of its own to be found by.
 */
export function literalLetters(msg: string): number {
  let n = 0;
  for (const ch of markTemplateSlots(msg).split(SLOT).join(" ")) {
    if (ch.toLowerCase() !== ch.toUpperCase()) n++;
    else if (ch > "\u2e7f") n++; // CJK and other caseless scripts are text too
  }
  return n;
}

/**
 * Words of a message, for both sides of the index: lowercase runs of letters.
 * Nothing else is stripped. `normalizeForFuzzy` also dropped quoted strings
 * and anything that looked like a path, which threw away real message text —
 * "Can't bind to 'x' since it isn't a known property" pairs its apostrophes
 * into two "quoted strings" and keeps four words of twelve, and
 * "class/function" loses "function" as a path.
 */
export function wordTokens(text: string): string[] {
  return text
    .replace(FILE_PATH_RE, " ")
    .toLowerCase()
    .replace(/0x[0-9a-f]+/g, " ")
    .replace(/[^a-z]+/g, " ")
    .split(" ")
    .filter(Boolean);
}

/** Distinct words an entry is indexed under — the head of its template. */
export const INDEX_HEAD_TOKENS = 24;
/** A first sentence shorter than this is a label ("Error."), not the message. */
const MIN_HEAD_LITERAL = 24;

/**
 * The part of a (slot-marked) template that a pasted message reproduces: its
 * first sentence or line, when that is long enough to stand alone.
 *
 * People paste the first line. A third of the corpus's messages run on into
 * advice — "... of 'input'. 1. If 'x' is an Angular component and it has ..."
 * — and an entry scored on all of it looked half-matched by the one sentence
 * anyone copies, while a template tested in full never matched at all.
 */
function templateHead(marked: string): string {
  const text = marked.replace(/\\n/g, "\n");
  const end = /[.!?](?=\s+\S)|\n/g;
  for (let m = end.exec(text); m; m = end.exec(text)) {
    const head = text.slice(0, m.index + (m[0] === "\n" ? 0 : 1));
    if (head.split(SLOT).join("").replace(/[^A-Za-z]/g, "").length >= MIN_HEAD_LITERAL) return head;
  }
  return text;
}

/**
 * The words an entry is indexed under: the start of its message, with the
 * placeholders removed.
 *
 * Placeholders, because indexing the raw template made `{self.max_redirects}`
 * contribute "self", "max" and "redirects" as message text — rare words,
 * heavily weighted, that no real message contains — so a perfect match of
 * "Exceeded 30 redirects." covered barely half of its own entry.
 *
 * The start, for the reason `templateHead` gives.
 *
 * A reader built against the previous index still reads this one: the words
 * are cut the same way, there are only fewer of them per entry.
 */
export function indexTokens(msg: string): Set<string> {
  const out = new Set<string>();
  for (const t of wordTokens(templateHead(markTemplateSlots(msg)).split(SLOT).join(" "))) {
    out.add(t);
    if (out.size >= INDEX_HEAD_TOKENS) break;
  }
  return out;
}

/** `search/repos.json` — where each repo's entries sit in the index. */
export interface SearchRepoRanges {
  /** [repo, firstEntryIdx, entryCount], ascending by firstEntryIdx. */
  runs: [string, number, number][];
  /** GitHub stars per repo, when the exporter knows them. */
  stars: Record<string, number>;
}

/**
 * Build the sharded static index from the compact entry list. Emits ~260
 * fixed-count files regardless of dataset size:
 *
 *   search/summary.json      SearchSummary
 *   search/codes.json        errorCode -> [entryIdx]
 *   search/ids/<hh>.json     errorId -> entryIdx (sharded by id prefix)
 *   search/tokens/<hh>.json  token -> [scaledIdf, [entryIdx, ...]]
 *   search/norms.json        entryIdx -> scaled vector norm (dense array)
 *   search/meta/<k>.json     entries [k*META_CHUNK, (k+1)*META_CHUNK)
 *   search/repos.json        SearchRepoRanges (readers treat it as optional)
 */
export function buildSearchIndex(entries: IndexError[], repoStars: Record<string, number> = {}): SearchIndexFile[] {
  const df = new Map<string, number>();
  const tokensByEntry: Set<string>[] = entries.map((e) => {
    const tokens = indexTokens(e.msg);
    for (const t of tokens) df.set(t, (df.get(t) ?? 0) + 1);
    return tokens;
  });
  const N = entries.length || 1;
  const idfOf = (t: string): number => Math.log((N + 1) / ((df.get(t) ?? 0) + 1)) + 1;

  const shards: Map<string, [number, number[]]>[] = Array.from({ length: TOKEN_SHARDS }, () => new Map());
  const norms = new Array<number>(entries.length).fill(0);
  tokensByEntry.forEach((tokens, idx) => {
    let sq = 0;
    for (const t of tokens) {
      const w = idfOf(t);
      sq += w * w;
      const shard = shards[tokenShard(t)]!;
      const posting = shard.get(t) ?? [Math.round(w * WEIGHT_SCALE), []];
      posting[1].push(idx);
      shard.set(t, posting);
    }
    norms[idx] = Math.round(Math.sqrt(sq) * WEIGHT_SCALE);
  });

  const codes = new Map<string, number[]>();
  entries.forEach((e, idx) => {
    if (!e.code) return;
    const list = codes.get(e.code) ?? [];
    list.push(idx);
    codes.set(e.code, list);
  });

  const idShards: Record<string, number>[] = Array.from({ length: TOKEN_SHARDS }, () => ({}));
  entries.forEach((e, idx) => {
    idShards[idShard(e.id)]![e.id] = idx;
  });

  const runs: [string, number, number][] = [];
  entries.forEach((e, idx) => {
    const last = runs[runs.length - 1];
    if (last && last[0] === e.repo) last[2]++;
    else runs.push([e.repo, idx, 1]);
  });
  const stars: Record<string, number> = {};
  for (const [repo] of runs) {
    if (repoStars[repo] !== undefined) stars[repo] = repoStars[repo]!;
  }

  const files: SearchIndexFile[] = [
    { relPath: "search/repos.json", content: JSON.stringify({ runs, stars } satisfies SearchRepoRanges) },
    {
      relPath: "search/summary.json",
      content: JSON.stringify({
        entryCount: entries.length,
        tokenShards: TOKEN_SHARDS,
        metaChunk: META_CHUNK,
        weightScale: WEIGHT_SCALE,
        repoRanges: true,
      } satisfies SearchSummary),
    },
    { relPath: "search/codes.json", content: JSON.stringify(Object.fromEntries(codes)) },
    { relPath: "search/norms.json", content: JSON.stringify(norms) },
  ];
  shards.forEach((shard, i) => {
    files.push({
      relPath: `search/tokens/${i.toString(16).padStart(2, "0")}.json`,
      content: JSON.stringify(Object.fromEntries(shard)),
    });
  });
  idShards.forEach((m, i) => {
    files.push({ relPath: `search/ids/${i.toString(16).padStart(2, "0")}.json`, content: JSON.stringify(m) });
  });
  for (let k = 0; k * META_CHUNK < entries.length || k === 0; k++) {
    files.push({
      relPath: `search/meta/${k}.json`,
      content: JSON.stringify(entries.slice(k * META_CHUNK, (k + 1) * META_CHUNK)),
    });
  }
  return files;
}

/**
 * Log-level and status words that match `extractCodeTokens` but are not error
 * codes. Five records carry the literal errorCode "ERROR"; before this list
 * existed, every pasted line that began `ERROR:` returned those five at score 1
 * and nothing else.
 */
const GENERIC_CODE_WORDS = new Set([
  "ERROR", "ERR", "ERRORS", "WARN", "WARNING", "INFO", "DEBUG", "TRACE", "FATAL", "PANIC", "NOTICE",
  "FAIL", "FAILED", "FAILURE", "EXCEPTION", "CRITICAL", "SEVERE", "HTTP", "HTTPS", "JSON", "API",
  "URL", "GET", "POST", "PUT", "DELETE", "NULL", "TODO", "SQL", "UTF", "EOF",
]);

/** A pasted trace is mostly frames; the message is at its head. */
const MAX_QUERY_CHARS = 800;
const MAX_QUERY_TOKENS = 32;
/** Candidates read in full (meta chunk fetch each) to verify templates and repo. */
const VERIFY_WINDOW = 12;
/** A template must keep this many literal characters to count as a pattern match. */
const MIN_TEMPLATE_LITERAL = 10;

/**
 * Tokens of a pasted message: the same words the index is cut into, from the
 * head of the input. Words inside quotes are kept — in
 * `KeyError: 'Spider not found: quotes'` or a Rust `panicked at '...'` line
 * the quoted part IS the message — and extra tokens cost nothing under the
 * scoring below, where missing ones lose the match.
 */
export function queryTokens(input: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const t of wordTokens(input.slice(0, MAX_QUERY_CHARS))) {
    if (seen.has(t)) continue;
    seen.add(t);
    out.push(t);
    if (out.length >= MAX_QUERY_TOKENS) break;
  }
  return out;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Literal characters of a template that a pasted message must reproduce. */
const TEMPLATE_HEAD_LITERAL = 90;

/**
 * Turn a source-level message template into a regex over the runtime message,
 * derived at query time from the message itself so that it fixes every dataset
 * already published rather than only the ones exported from now on.
 *
 * Only the head of a long template is required (see `templateHead`): the
 * pasted text is usually its first sentence. `literal` is how many
 * literal characters the regex demands — a measure of how much a match means.
 * Returns null when too little literal text survives to mean anything.
 */
export function messageTemplateRegex(msg: string): { re: RegExp; literal: number } | null {
  if (!msg) return null;
  const parts = templateHead(markTemplateSlots(msg.slice(0, 1200))).split(SLOT);
  const kept: string[] = [];
  let literal = 0;
  for (const raw of parts) {
    let part = raw.trim();
    if (!part) continue;
    const room = TEMPLATE_HEAD_LITERAL - literal;
    if (part.replace(/\s+/g, "").length > room) {
      // Cut on a word boundary so the last word demanded is a whole one.
      const cut = part.slice(0, Math.max(room, 12)).replace(/\s+\S*$/, "");
      part = cut || part.slice(0, room);
    }
    kept.push(part);
    literal += part.replace(/\s+/g, "").length;
    if (literal >= TEMPLATE_HEAD_LITERAL) break;
  }
  if (literal < MIN_TEMPLATE_LITERAL) return null;
  const body = kept.map((part) => escapeRegex(part).replace(/\s+/g, "\\s+")).join("[^\\n]{0,160}?");
  try {
    return { re: new RegExp(body, "i"), literal };
  } catch {
    return null;
  }
}

/** Lowercased repo owner/name words long enough to be a real hint. */
function repoWords(repo: string): string[] {
  return repo
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !["core", "framework", "client", "server", "node", "python", "java", "main"].includes(w));
}

/** The `k` first items under `cmp`, in order, without sorting the rest. */
function topK<T>(items: T[], k: number, cmp: (a: T, b: T) => number): T[] {
  const out: T[] = [];
  for (const item of items) {
    if (out.length === k && cmp(item, out[k - 1]!) >= 0) continue;
    let i = out.length;
    while (i > 0 && cmp(item, out[i - 1]!) < 0) i--;
    out.splice(i, 0, item);
    if (out.length > k) out.pop();
  }
  return out;
}

/**
 * Tiered search over the sharded static index. Fetch cost is O(query): one
 * token shard per distinct query token (capped), codes.json only when the
 * query carries code-shaped tokens, meta chunks only for the candidates that
 * are verified. The dense norms.json is the single index-sized file — callers
 * should cache it (and summary/codes) across queries.
 *
 * Tiers, reported as `matchType`:
 *
 *  - `exact-code`: a code-shaped token of the input equals an entry's
 *    errorCode. Entries sharing a code are ordered by how well their message
 *    matches the rest of the input.
 *  - `pattern`: the entry's message template, with its placeholders turned
 *    into wildcards, matches the input text. A static shard cannot run half a
 *    million regexes, so token scoring proposes candidates and the template
 *    is tested on the best of them.
 *  - `fuzzy`: token overlap. Scored on how much of the ENTRY the input
 *    covers, then on how much of the input the entry explains: a pasted
 *    message is its template plus values, a prefix and often a trace, so the
 *    symmetric cosine this replaced marked the right entry down for every
 *    word the user's own paths and names added.
 */
export async function shardedSearch(
  input: string,
  fetchJson: ShardJsonFetcher,
  opts: { repo?: string; limit?: number } = {}
): Promise<ShardedHit[]> {
  const limit = Math.max(1, Math.min(opts.limit ?? 5, 25));
  const summary = await fetchJson<SearchSummary>("search/summary.json");
  if (!summary || summary.entryCount === 0) return [];

  const metaCache = new Map<number, IndexError[]>();
  const loadChunk = async (k: number): Promise<void> => {
    if (!metaCache.has(k)) {
      metaCache.set(k, (await fetchJson<IndexError[]>(`search/meta/${k}.json`)) ?? []);
    }
  };
  const metaFor = async (idx: number): Promise<IndexError | null> => {
    const k = Math.floor(idx / summary.metaChunk);
    await loadChunk(k);
    return metaCache.get(k)![idx % summary.metaChunk] ?? null;
  };
  const warm = (idxs: number[]): Promise<void[]> =>
    Promise.all([...new Set(idxs.map((i) => Math.floor(i / summary.metaChunk)))].map(loadChunk));

  const qTokens = queryTokens(input);
  const codeTokens = [...extractCodeTokens(input)];
  const meaningful = codeTokens.filter((t) => !GENERIC_CODE_WORDS.has(t));
  // A bare "ERROR" is still a query for that code when it is all there is.
  const wantedCodes = meaningful.length > 0 ? meaningful : qTokens.length <= 1 ? codeTokens : [];

  const shardPaths = [...new Set(qTokens.map(tokenShardPath))];
  const shardByPath = new Map<string, TokenShardFile | null>();
  const [ranges, codes] = await Promise.all([
    // Absent from datasets exported before 2026-11: every use below degrades
    // to reading the repo off the entry once its meta chunk is loaded.
    summary.repoRanges ? fetchJson<SearchRepoRanges>("search/repos.json") : null,
    wantedCodes.length > 0 ? fetchJson<Record<string, number[]>>("search/codes.json") : null,
    ...shardPaths.map(async (p) => shardByPath.set(p, await fetchJson<TokenShardFile>(p))),
  ]);

  /** Repo of an entry from the range table alone — no meta chunk needed. */
  const repoOf = (idx: number): string | null => {
    const runs = ranges?.runs;
    if (!runs) return null;
    let lo = 0;
    let hi = runs.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const [repo, start, count] = runs[mid]!;
      if (idx < start) hi = mid - 1;
      else if (idx >= start + count) lo = mid + 1;
      else return repo;
    }
    return null;
  };
  const inWantedRepo = (idx: number): boolean => !opts.repo || !ranges || repoOf(idx) === opts.repo;

  // Token scores for every entry sharing a token with the input. Dense arrays,
  // not maps: a common word's posting list is a fifth of the corpus, and the
  // three or four of them in any message made map inserts the whole cost.
  const maxIdf = Math.log(summary.entryCount + 1) + 1;
  const dot = new Float32Array(summary.entryCount);
  const matched = new Uint8Array(summary.entryCount);
  const touched: number[] = [];
  for (const t of qTokens) {
    // A token no entry has is one of the user's own values (a file name, an
    // identifier). It cannot tell entries apart, so it carries no weight.
    // Own properties only: "constructor" is a word errors use, and on a shard
    // without it a plain lookup returns Object's — a function, not a posting.
    const shard = shardByPath.get(tokenShardPath(t));
    const posting = shard && Object.hasOwn(shard, t) ? shard[t] : undefined;
    if (!posting) continue;
    const idf = posting[0] / summary.weightScale;
    const w = idf * idf;
    for (const idx of posting[1]) {
      if (idx >= dot.length) continue;
      if (matched[idx] === 0) touched.push(idx);
      dot[idx]! += w;
      matched[idx]!++;
    }
  }
  const norms = touched.length > 0 ? await fetchJson<number[]>("search/norms.json") : null;
  /** Share of the entry's own (idf-weighted) words that the input contains. */
  const covered = (idx: number): number => {
    const eNorm = (norms?.[idx] ?? 0) / summary.weightScale;
    return eNorm > 0 ? Math.min(1, dot[idx]! / (eNorm * eNorm)) : 0;
  };
  // The input's explainable mass is what its best-covered entry accounts for,
  // not everything pasted: a trace under the message adds forty words no
  // template will ever contain, and measuring against all of them pushed the
  // right entry under the threshold for having a stack trace attached.
  const minWords = Math.min(2, qTokens.length);
  let bestMass = 0;
  for (const idx of touched) {
    if (dot[idx]! > bestMass && matched[idx]! >= minWords && covered(idx) >= 0.6) bestMass = dot[idx]!;
  }
  const explained = (idx: number): number => (bestMass > 0 ? Math.min(1, dot[idx]! / bestMass) : 0);
  const fuzzyScore = (idx: number, c = covered(idx)): number => {
    if (matched[idx]! < minWords) {
      // One shared word is a coincidence — unless it is the entire entry and
      // a rare word at that ("ImagePullBackOff"), and even then it is a weak
      // answer to a longer input: capped, so any real match outranks it.
      const rare = dot[idx]! >= 0.7 * maxIdf * maxIdf;
      return c >= 0.99 && rare ? 0.5 : 0;
    }
    return c * Math.sqrt(explained(idx));
  };

  // The input names the library ("requests.exceptions.…", "AxiosError",
  // "[vite]"): among entries that match equally, prefer that library's, and
  // after that the more widely used one — the same message is often vendored
  // or copied into a dozen repos, and the upstream is the page people want.
  const lowerInput = input.toLowerCase();
  const affinityCache = new Map<string, number>();
  const affinity = (repo: string | null): number => {
    if (!repo) return 0;
    let a = affinityCache.get(repo);
    if (a === undefined) {
      const named = repoWords(repo).some((w) => lowerInput.includes(w)) ? 0.04 : 0;
      const stars = ranges?.stars?.[repo] ?? 0;
      a = named + Math.min(0.01, Math.log10(stars + 1) / 600);
      affinityCache.set(repo, a);
    }
    return a;
  };

  interface Candidate {
    idx: number;
    score: number;
    matchType: ShardedHit["matchType"];
    /** Orders candidates whose score is equal (every exact-code hit scores 1). */
    fit?: number;
  }
  const candidates = new Map<number, Candidate>();

  // Tier 1 — exact code, best message match first.
  if (wantedCodes.length > 0) {
    const codeIdxs = [...new Set(wantedCodes.flatMap((t) => codes?.[t] ?? []))]
      .filter(inWantedRepo)
      .map((idx) => ({ idx, f: fuzzyScore(idx) + affinity(repoOf(idx)) }))
      .sort((a, b) => b.f - a.f || a.idx - b.idx);
    // With a repo filter and no range table the wanted repo may sit anywhere
    // in the list, so read further; otherwise the first `limit` are the answer.
    const take = opts.repo && !ranges ? Math.min(codeIdxs.length, 200) : limit;
    for (const c of codeIdxs.slice(0, take)) {
      candidates.set(c.idx, { idx: c.idx, score: 1, matchType: "exact-code", fit: c.f });
    }
  }

  // Tiers 2 and 3 — token candidates, the best of them verified in full.
  interface Ranked {
    idx: number;
    score: number;
    mass: number;
    words: number;
    whole: boolean;
  }
  const ranked: Ranked[] = [];
  for (const idx of touched) {
    // Cheap rejections first: this loop sees every entry sharing any word.
    const c = covered(idx);
    if (c < FUZZY_THRESHOLD || candidates.has(idx) || !inWantedRepo(idx)) continue;
    const base = fuzzyScore(idx, c);
    if (base < FUZZY_THRESHOLD) continue;
    ranked.push({ idx, score: base + affinity(repoOf(idx)), mass: dot[idx]!, words: matched[idx]!, whole: c >= 0.95 });
  }
  const byScore = (a: Ranked, b: Ranked): number => b.score - a.score || a.idx - b.idx;
  // Three ways into the window, because hundreds of entries can tie on any
  // one: the best scores; the entries that explain the most of the input
  // outright (a long template the input quotes the start of); and the fully
  // covered entries with the most words matched (the real message when the
  // paste opens with a banner line that is somebody else's whole entry).
  const windowSize = Math.max(VERIFY_WINDOW, limit);
  const lists = [
    topK(ranked, windowSize, byScore),
    topK(ranked, windowSize, (a, b) => b.mass - a.mass || byScore(a, b)),
    topK(
      ranked.filter((c) => c.whole),
      windowSize,
      (a, b) => b.words - a.words || byScore(a, b)
    ),
  ];
  const windowIdx = new Set<number>();
  for (let i = 0; windowIdx.size < windowSize && i < windowSize; i++) {
    for (const list of lists) {
      if (windowIdx.size < windowSize && list[i]) windowIdx.add(list[i]!.idx);
    }
  }
  const window = ranked.filter((c) => windowIdx.has(c.idx)).sort(byScore);
  await warm([...candidates.keys(), ...window.map((c) => c.idx)]);

  for (const c of window) {
    const entry = await metaFor(c.idx);
    if (!entry) continue;
    let score = c.score + (ranges ? 0 : affinity(entry.repo));
    let matchType: ShardedHit["matchType"] = "fuzzy";
    const template = messageTemplateRegex(entry.msg);
    // A two-word template matches inside almost any long message. It is a
    // pattern match only when it is specific — most of what the input can be
    // explained by, or a long template, or three words of a medium one —
    // otherwise it competes as the partial match it is.
    const specific =
      template !== null &&
      (explained(c.idx) >= 0.6 || template.literal >= 40 || (matched[c.idx]! >= 3 && template.literal >= 15));
    if (template && specific && template.re.test(input)) {
      matchType = "pattern";
      score = 0.9 + 0.03 * explained(c.idx) + 0.02 * Math.min(1, template.literal / TEMPLATE_HEAD_LITERAL) + affinity(entry.repo);
    }
    candidates.set(c.idx, {
      idx: c.idx,
      score: matchType === "pattern" ? Math.min(0.99, score) : Math.min(0.89, score),
      matchType,
    });
  }

  const order = (t: ShardedHit["matchType"]): number => (t === "exact-code" ? 0 : t === "pattern" ? 1 : 2);
  const sorted = [...candidates.values()].sort(
    (a, b) =>
      order(a.matchType) - order(b.matchType) || b.score - a.score || (b.fit ?? 0) - (a.fit ?? 0) || a.idx - b.idx
  );
  const hits: ShardedHit[] = [];
  let read = 0;
  const take = async (c: Candidate): Promise<void> => {
    const entry = await metaFor(c.idx);
    if (!entry) return;
    if (opts.repo && entry.repo !== opts.repo) return;
    hits.push({ entry, score: Math.round(c.score * 1000) / 1000, matchType: c.matchType });
  };
  for (const c of sorted) {
    if (hits.length >= limit) break;
    await take(c);
  }
  // Past the verified window, the rest of the token ranking fills any slots
  // left (without a range table, a repo filter can reject the whole window).
  // Sorted only if it is needed: it is usually tens of thousands of entries.
  if (hits.length < limit && ranked.length > window.length) {
    const tail = ranked.filter((c) => !windowIdx.has(c.idx)).sort(byScore);
    for (const c of tail) {
      if (hits.length >= limit || read++ > 400) break;
      await take({ idx: c.idx, score: Math.min(0.89, c.score), matchType: "fuzzy" });
    }
  }
  return hits;
}
