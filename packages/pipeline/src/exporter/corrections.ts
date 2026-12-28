import type { ErrorEntry } from "@errlookup/schema";

/** The parts of an entry a correction may replace: what the page tells a reader. */
type CorrectableField =
  | "documentation"
  | "triggerScenarios"
  | "commonSituations"
  | "solutions"
  | "exampleFix"
  | "validationCode"
  | "typeGuard"
  | "tryCatchPattern"
  | "preventionTips";

export interface Correction {
  /** Error id. Stable across rescans while the message and file stay the same. */
  id: string;
  /** Must match the entry's too, so a mistyped id can't rewrite another project's page. */
  repo: string;
  /** When the correction was made. Becomes the page's change date. */
  correctedAt: string;
  /** What was run, with versions, and what it disproved. */
  evidence: string;
  fields: Partial<Pick<ErrorEntry, CorrectableField>>;
}

/**
 * Entries found wrong by running them. Applied on every export, over whatever
 * the database holds, so a rescan can't bring the wrong text back. Replace only
 * what a run disproved, and say in `evidence` what was run.
 */
export const CORRECTIONS: readonly Correction[] = [
  {
    id: "4f65b072257b6cfa",
    repo: "evanw/esbuild",
    correctedAt: "2026-12-28T00:00:00.000Z",
    evidence:
      "esbuild 0.28.2: transform('app.ts') returns the code `app.ts;` with no error, and a Buffer is accepted. " +
      "fs.readFile('app.ts') with no callback throws in Node, before esbuild is called.",
    fields: {
      triggerScenarios:
        "Calling `transform(null)`, `transform(undefined)`, `transform(123)` or `transform({ code: '...' })`, or passing a promise that was never awaited, such as the result of `fs.promises.readFile()`. A Node `Buffer` is accepted, because it is a Uint8Array.",
      commonSituations:
        "Passing an options object as the first argument by mistake; forgetting to await a file read; async code that resolved to undefined; receiving data from an API that returned JSON instead of text. Passing a file path does not raise this error: a path is a string, so `transform('app.ts')` compiles the text `app.ts` as JavaScript and returns `app.ts;`.",
      exampleFix:
        "// before\nconst code = fs.promises.readFile('app.ts', 'utf8') // a promise: forgot await\nawait esbuild.transform(code, { loader: 'ts' })\n\n// after\nconst code = await fs.promises.readFile('app.ts', 'utf8')\nawait esbuild.transform(code, { loader: 'ts' })",
      preventionTips: [
        "Read the file and await the result before passing it to transform().",
        "For path-based input, use build({ entryPoints: [path] }). transform() compiles the path itself as code and raises no error.",
        "Add a type guard so a clearer error surfaces from your own code before reaching esbuild.",
      ],
    },
  },
  {
    id: "e079cce1487169b8",
    repo: "expressjs/express",
    correctedAt: "2026-12-28T00:00:00.000Z",
    evidence:
      "Express 5.3.0 and 4.22.3: app.use(express.json) and app.use(class A {}) are accepted. On 5.3.0 a POST through " +
      "app.use(express.json) got no answer in 3 s, and app.use('/p', {}) throws 'argument handler must be a function'.",
    fields: {
      triggerScenarios:
        "app.use() called with no arguments; app.use('/path') with no handler; the middleware variable is undefined because an import failed or was mistyped; app.use(require('./mw')) when that file never sets module.exports, so it exports {}; passing an object, a string or an empty array instead of a function. Forgetting to call a middleware factory does not raise this error: app.use(express.json) is accepted because express.json is a function, and then requests hang because next() is never called.",
      solutions: [
        "Check every app.use() call site and ensure at least one function argument is passed (path + one or more middleware functions).",
        "Log typeof mw for each middleware before app.use to find the one that isn't a function.",
        "Fix the import: the module may export { middleware } rather than the function itself.",
        "If mounting a router, ensure the router is created (express.Router()) before use.",
        "If the app starts but requests hang, look for a factory that was never called, such as express.json instead of express.json().",
      ],
      preventionTips: [
        "console.log(typeof mw) each middleware at boot so undefined ones surface immediately.",
        "Prefer named imports and let a bundler/linter flag missing exports.",
        "Call middleware factories: express.json(), express.urlencoded({extended:true}). Leaving the parentheses off raises no error, but requests hang.",
        "Run a smoke test that loads the app module and sends one request.",
      ],
    },
  },
  {
    id: "8b7d06f4fad34a22",
    repo: "psf/requests",
    correctedAt: "2026-12-28T00:00:00.000Z",
    evidence:
      "Requests 2.34.2: 'example.com/path' raises MissingSchema and 'http:/example.com' raises InvalidURL. " +
      "'example.com:8080/x', 'localhost:8080/health', 'htp://example.com', 'ftp://example.com/x' and a quoted URL raise this error.",
    fields: {
      triggerScenarios:
        "Calling session.request()/get()/send() with a URL whose scheme has no adapter: 'ftp://...', 'file://...', a misspelled scheme such as 'htp://example.com', a host and port with no scheme ('localhost:8080/health'), or a URL with quote marks left around it. Also after removing all adapters (session.adapters.clear()). A URL with no scheme and no colon, such as 'example.com/path', raises MissingSchema instead.",
      commonSituations:
        "Passing host:port addresses from config or env without http://; quote marks left on a URL read from a config file; misspelled schemes; using custom schemes without mounting an adapter; building a Session and calling get_adapter directly for custom routing.",
      exampleFix:
        "# before\nsession.get('localhost:8080/health')  # InvalidSchema: No connection adapters were found\n\n# after\nsession.get('http://localhost:8080/health')",
    },
  },
  {
    id: "168b5634da54477b",
    repo: "colinhacks/zod",
    correctedAt: "2026-12-28T00:00:00.000Z",
    evidence:
      "Zod 4.6.7: z.iso.datetime().pipe(z.date()) throws this same error and rejected an ISO string when parsing. An override " +
      "without unrepresentable also throws. A function passed as unrepresentable works, and so does z.coerce.date() with io: 'input'. " +
      "The old schemaHasDate() returned false for z.object({ createdAt: z.date() }).",
    fields: {
      solutions: [
        "Pass a function as unrepresentable that returns { type: \"string\", format: \"date-time\" } for date schemas and undefined for the rest, so other unsupported types still throw",
        "Use z.iso.datetime() or z.iso.date() if the value can stay a string in your code",
        "To accept a string and get a Date, use z.iso.datetime().pipe(z.coerce.date()) and pass { io: \"input\" }. Piping into z.date() throws the same error and can't parse a string",
        "Pass { unrepresentable: \"any\" } only if {} (accepts anything) is good enough for the date. An override() needs this option too, because it doesn't stop the error by itself",
      ],
      exampleFix:
        "// before\nz.toJSONSchema(z.object({ createdAt: z.date() })); // throws\n\n// after\nz.toJSONSchema(z.object({ createdAt: z.date() }), {\n  unrepresentable: ({ zodSchema }) =>\n    zodSchema._zod.def.type === \"date\"\n      ? { type: \"string\", format: \"date-time\" }\n      : undefined,\n});",
      validationCode:
        "function canConvert(schema) {\n  try {\n    z.toJSONSchema(schema);\n    return true;\n  } catch {\n    return false;\n  }\n}",
      preventionTips: [
        "Use z.iso.datetime() (string) as the wire type, and z.coerce.date() when the code needs a Date",
        "Reserve z.date() for runtime-only validation boundaries",
        "Run toJSONSchema over all documented schemas in CI",
        "Keep a documented convention: wire schemas contain no Date nodes",
      ],
    },
  },
];

/**
 * Replace the corrected fields of one entry. The change date moves to the
 * correction's, unless the entry changed later. Returns the entry untouched when
 * nothing applies.
 */
export function correctEntry(entry: ErrorEntry, corrections: readonly Correction[] = CORRECTIONS): ErrorEntry {
  const c = corrections.find((x) => x.id === entry.id && x.repo === entry.repo);
  if (!c) return entry;
  const changed = entry.contentChangedAt ?? entry.analyzedAt;
  return {
    ...entry,
    ...c.fields,
    contentChangedAt: changed > c.correctedAt ? changed : c.correctedAt,
  };
}

/** Corrections with no entry, for example because upstream changed the message or the file moved. */
export function unusedCorrections(
  entries: readonly ErrorEntry[],
  corrections: readonly Correction[] = CORRECTIONS
): Correction[] {
  const exported = new Set(entries.map((e) => `${e.repo} ${e.id}`));
  return corrections.filter((c) => !exported.has(`${c.repo} ${c.id}`));
}
