import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { auditDist } from "../errscout/audit.js";
import { errorLine, matchPages, searchTerms } from "../errscout/client/match.js";
import { diffLines, sides } from "../errscout/diff.js";
import { highlight } from "../errscout/highlight.js";
import { contentHash, manifestAdvice, manifestProblems, type ManifestEntry } from "../errscout/launch.js";
import { parseBody } from "../errscout/markdown.js";
import { inputsHash, type Run } from "../errscout/reproduce.js";
import { announce, changedUrls } from "../errscout/indexnow.js";
import { INDEXNOW_KEY, launchSlug, SITE } from "../errscout/site.js";

const siteRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = mkdtempSync(join(tmpdir(), "errscout-"));
const launch = join(tmp, "launch");
const dist = join(tmp, "dist");
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const write = (path: string, body: unknown): void => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, typeof body === "string" ? body : JSON.stringify(body));
};

/** Three published pages in one repo, one alone, one verified, one candidate. */
function seed(dir: string): ManifestEntry[] {
  const plan: [string, ManifestEntry["status"]][] = [
    ["acme/kit/one", "published"], ["acme/kit/two", "published"], ["acme/kit/three", "published"],
    ["solo/lib/four", "published"], ["solo/lib/five", "verified"], ["solo/lib/six", "candidate"],
  ];
  const manifest = plan.map(([slug, status], i): ManifestEntry => {
    const recordId = String(i).padStart(16, "0");
    const m: ManifestEntry = { slug, recordId, oldPath: `/${slug}-old/`, status, publishedAt: null, updatedAt: null, contentHash: null };
    write(join(dir, "records", `${recordId}.json`), {
      id: recordId, repo: slug.split("/").slice(0, 2).join("/"), filePath: "src/a.ts", lineNumber: 3,
      githubUrl: "https://github.com/acme/kit/blob/abc/src/a.ts#L3",
    });
    if (status === "candidate") return m;
    m.updatedAt = "2026-12-26T10:00:00.000Z";
    if (status === "published") m.publishedAt = m.updatedAt;
    write(join(dir, "articles", `${slug}.json`), {
      project: "Kit", title: slug === "solo/lib/four" ? `ToolError: fix ${slug}` : `Fix ${slug}`, description: "What to do.", observedMessage: `boom </script><b> ${slug}`, means: "It means the flag is missing.",
      seen: [{ url: "https://github.com/acme/kit/issues/7", title: `Someone hit ${slug}` }],
      lead: (["code", "diff", "table"] as const)[i % 3],
      ...(slug === "solo/lib/four" && { fixes: [{ title: "Pass the flag", code: "tool --flag", shownBy: "works.sh" }, { title: "Use <y>", code: "tool -y \\\n  > out", shownBy: "tool -y" }] }),
    });
    write(join(dir, "articles", `${slug}.md`), `Pass \`--flag\`.\n\n## Only ${slug} does this\n\nIt was missing.\n`);
    const repro = join(dir, "repro", slug);
    write(join(repro, "files", "fails.sh"), "tool\n");
    write(join(repro, "files", "works.sh"), "tool --flag\n");
    write(join(repro, "files", "input.txt"), "fixture\n");
    write(join(repro, "repro.json"), {
      image: "tool:1", show: ["input.txt"], install: "install tool", versions: "tool -v",
      fails: { file: "fails.sh", command: "sh fails.sh" }, works: { file: "works.sh", command: "sh works.sh" },
    });
    write(join(repro, "run.json"), {
      ranAt: "2026-12-26T09:00:00.000Z", inputs: inputsHash(repro), versions: ["Tool 1.2.3"],
      fails: { output: `Error: boom </script><b> ${slug}\n`, exitCode: 1 }, works: { output: "ok\n", exitCode: 0 },
      cases: [{ on: "Tool 1.2.3", call: "tool -x", result: `Error: boom </script><b> ${slug}` }, { on: "Tool 1.2.3", call: "tool -y", result: "fine" },
        ...(slug === "solo/lib/four" ? [{ on: "Tool 1.2.3", call: "tool -z", result: `Error: boom </script><b> ${slug}: z is empty` }, { on: "Tool 1.2.3", call: "tool -w", result: `OtherError: boom </script><b> ${slug}` }] : [])],
    });
    m.contentHash = contentHash(dir, m);
    return m;
  });
  write(join(dir, "manifest.json"), manifest);
  return manifest;
}

function build(out: string, env: Record<string, string> = {}): void {
  execFileSync("pnpm", ["exec", "astro", "build", "--config", "errscout.config.mjs"], {
    cwd: siteRoot, stdio: "pipe",
    env: { ...process.env, ERRSCOUT_LAUNCH_DIR: launch, ERRSCOUT_OUT_DIR: out, ...env },
  });
}
const page = (path: string): string => readFileSync(join(dist, path, "index.html"), "utf8");

describe("built site", () => {
  beforeAll(() => { seed(launch); build(dist); });

  it("passes its own audit", () => expect(auditDist({ dist, launchDir: launch })).toEqual([]));

  it("builds published pages and nothing else", () => {
    expect(existsSync(join(dist, "solo/lib/four/index.html"))).toBe(true);
    expect(existsSync(join(dist, "solo/lib/five"))).toBe(false);
    expect(existsSync(join(dist, "solo/lib/six"))).toBe(false);
  });

  it("gives a repo a page only from three published errors", () => {
    expect(existsSync(join(dist, "acme/kit/index.html"))).toBe(true);
    expect(existsSync(join(dist, "solo/lib/index.html"))).toBe(false);
    expect(page("solo/lib/four")).not.toContain('href="/solo/lib/"');
  });

  it("escapes messages in HTML and JSON-LD", () => {
    const html = page("acme/kit/one");
    expect(html).not.toContain("</script><b>");
    const ld = /<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)![1]!;
    const article = JSON.parse(ld)["@graph"][1];
    expect(article.author.name).toBe("ErrScout");
    expect(article.publisher["@id"]).toBe(article.author["@id"]);
  });

  it("shows the code and output of the run as they are", () => {
    const text = page("solo/lib/four").replace(/<[^>]*>/g, "\n");
    for (const want of ["tool --flag", "fixture", "Tool 1.2.3", "This error", "docker run --rm -it", "install tool", "Someone hit solo/lib/four", "It means the flag is missing."]) expect(text).toContain(want);
  });

  it("says in the table what differs between two matches, and only then", () => {
    const detail = /<span class="detail"[^>]*>([^<]*)</g;
    expect([...page("solo/lib/four").matchAll(detail)].map((m) => m[1])).toEqual(["z is empty"]);
    expect(page("acme/kit/one")).not.toMatch(detail);
  });

  it("does not call another exception with the same words this error", () => expect(page("solo/lib/four")).toMatch(/<tr[^>]*data-raises="other"[^>]*>[\s\S]{0,300}?<td[^>]*>OtherError: boom/));

  it("shows both runs before the text, and the calls before it only where the page leads with them", () => {
    const at = (path: string, what: string): number => { const i = page(path).indexOf(what); expect(i, `${path} ${what}`).toBeGreaterThan(0); return i; };
    const [text, fix, table] = ["It was missing.", "<b>Works</b>", 'id="calls"'];
    for (const p of ["acme/kit/one", "acme/kit/two", "acme/kit/three"]) {
      expect(at(p, fix)).toBeLessThan(at(p, text));
      expect(page(p)).toContain("<del>tool</del>");
      expect(page(p)).toContain("<ins>tool --flag</ins>");
    }
    expect(at("acme/kit/one", text)).toBeLessThan(at("acme/kit/one", table));
    expect(at("acme/kit/three", table)).toBeLessThan(at("acme/kit/three", text));
  });

  it("offers each page as Markdown and as a script, with the files as they were run", () => {
    const md = readFileSync(join(dist, "solo/lib/four/index.md"), "utf8");
    for (const want of ["# ToolError: fix solo/lib/four", "Pass `--flag`.", "```sh\ntool --flag\n```", "| Tool 1.2.3 | tool -y | fine |", "Written by AI"]) expect(md).toContain(want);
    const sh = join(dist, "solo/lib/four/rerun.sh");
    execFileSync("sh", ["-n", sh]);
    const script = readFileSync(sh, "utf8");
    for (const want of ["cat > 'works.sh' <<'ERRSCOUT_END'\ntool --flag\nERRSCOUT_END", "install tool", "mkdir 'errscout-four'"]) expect(script).toContain(want);
  });

  it("lists several fixes, each with its own copy button, on the page and as Markdown", () => {
    const html = page("solo/lib/four");
    const text = (id: string): string => new RegExp(`<pre id="${id}"[^>]*>([\\s\\S]*?)</pre>`).exec(html)![1]!.replace(/<[^>]*>/g, "").replace(/&gt;/g, ">");
    expect(text("fix-1")).toBe("tool --flag");
    expect(text("fix-2")).toBe("tool -y \\\n  > out");
    for (const id of ["fix-1", "fix-2"]) expect(html.split(`data-copy="${id}"`)).toHaveLength(2);
    expect(page("acme/kit/one")).not.toContain('id="fix-1"');
    const md = readFileSync(join(dist, "solo/lib/four/index.md"), "utf8");
    expect(md).toContain("### Pass the flag\n\n```sh\ntool --flag\n```\n\n### Use <y>\n\n```sh\ntool -y \\\n  > out\n```");
  });

  it("lists every published page for programs", () => {
    const { errors } = JSON.parse(readFileSync(join(dist, "errors.json"), "utf8"));
    expect(errors.map((e: { url: string }) => e.url)).toHaveLength(4);
    for (const e of errors) for (const url of [e.url + "index.html", e.markdown, e.rerun]) expect(existsSync(join(dist, new URL(url).pathname)), url).toBe(true);
  });

  it("says on every page that AI wrote it", () => {
    for (const p of ["acme/kit/one", "solo/lib/four"]) expect(page(p)).toContain("Written by AI");
  });

  it("sends nothing to the older dataset except from the search page's button", () => {
    expect(readFileSync(join(dist, "llms.txt"), "utf8")).not.toContain("standardbeagle.com");
    expect(page("search")).toContain("Searching it sends your text to errors.standardbeagle.com");
  });

  it("serves the IndexNow key", () => expect(readFileSync(join(dist, `${INDEXNOW_KEY}.txt`), "utf8")).toBe(INDEXNOW_KEY));

  it("has no inline script, which the CSP would block", () => {
    const scripts = page("search").match(/<script\b[^>]*>/g)!;
    expect(scripts.length).toBeGreaterThan(0);
    for (const s of scripts) expect(s).toContain("src=");
  });

  const breakages: [string, string, (s: string) => string, RegExp][] = [
    ["a googlebot noindex", "acme/kit/one/index.html", (s) => s.replace("<head>", '<head><meta name="googlebot" content="noindex, follow">'), /contains noindex/],
    ["an old canonical", "acme/kit/one/index.html", (s) => s.replace('rel="canonical" href="https://errscout.com', 'rel="canonical" href="https://errors.standardbeagle.com'), /canonical is/],
    ["an old og:url", "acme/kit/one/index.html", (s) => s.replace('og:url" content="https://errscout.com', 'og:url" content="https://example.com'), /og:url is/],
    ["a dead link", "index.html", (s) => s.replace("</main>", '<a href="/nope/x/y/">x</a></main>'), /broken link/],
    ["a footer link home", "index.html", (s) => s.replace("</footer>", '<a href="https://standardbeagle.com/">x</a></footer>'), /links to/],
    ["a short sitemap", "sitemap.xml", (s) => s.replace(/ {2}<url>.*\n/, ""), /sitemap.xml: missing/],
    ["an extra sitemap URL", "sitemap.xml", (s) => s.replace("</urlset>", "<url><loc>https://errscout.com/a/b/c/</loc></url></urlset>"), /unexpected/],
    ["a noindex header", "_headers", (s) => `${s}\n/acme/*\n  X-Robots-Tag: noindex\n`, /X-Robots-Tag on \/acme/],
  ];
  it.each(breakages)("audit catches %s", (_name, file, change, want) => {
    const copy = mkdtempSync(join(tmp, "broken-"));
    cpSync(dist, copy, { recursive: true });
    const was = readFileSync(join(copy, file), "utf8");
    const now = change(was);
    expect(now).not.toBe(was);
    writeFileSync(join(copy, file), now);
    expect(auditDist({ dist: copy, launchDir: launch }).join("\n")).toMatch(want);
  });

  it("audit catches a URL the last release had", () => {
    const previousSitemap = "<url><loc>https://errscout.com/acme/kit/retired/</loc></url>";
    expect(auditDist({ dist, launchDir: launch, previousSitemap }).join()).toMatch(/retired.*missing from this release/);
  });

  it("previews verified pages, all noindex", () => {
    const out = join(tmp, "preview");
    build(out, { ERRSCOUT_PREVIEW: "1" });
    expect(existsSync(join(out, "solo/lib/five/index.html"))).toBe(true);
    expect(auditDist({ dist: out, launchDir: launch, preview: true })).toEqual([]);
  });
});

describe("manifest rules", () => {
  const fresh = (): { dir: string; m: ManifestEntry[]; save: () => void } => {
    const dir = mkdtempSync(join(tmp, "manifest-"));
    const m = seed(dir);
    return { dir, m, save: () => write(join(dir, "manifest.json"), m) };
  };
  it("accepts a complete set", () => expect(manifestProblems(fresh().dir)).toEqual([]));
  it("refuses a published page with no verification", () => {
    const { dir, m, save } = fresh();
    m[5]!.status = "published"; save();
    expect(manifestProblems(dir).join()).toMatch(/missing articles.*missing repro\/solo\/lib\/six\/run.json/);
  });
  it("holds a page read from the source to its own rules", () => {
    const { dir, m, save } = fresh();
    const slug = m[5]!.slug, commit = "a".repeat(40);
    const cause = { title: "No flag", why: "It was missing.", fails: "tool", works: "tool --flag", source: { url: `https://github.com/solo/lib/blob/${commit}/src/a.ts#L3`, text: "a.ts, line 3" } };
    const article = { project: "Kit", title: "Fix six", description: "What to do.", observedMessage: "boom", means: "No flag.", shown: { text: "Error: boom", url: "https://github.com/solo/lib/issues/1", from: "issue 1" }, read: { version: "Kit 1", commit, at: "2026-12-27", language: "Other" }, causes: [cause, cause] };
    const problems = (change: object, text = "Pass `--flag`.\n"): string => {
      write(join(dir, "articles", `${slug}.json`), { ...article, ...change });
      write(join(dir, "articles", `${slug}.md`), text);
      Object.assign(m[5]!, { status: "verified", updatedAt: "2026-12-27T10:00:00.000Z", contentHash: contentHash(dir, m[5]!) }); save();
      return manifestProblems(dir).join("\n");
    };
    expect(problems({})).toBe("");
    expect(problems({ causes: [cause] })).toMatch(/two to four causes/);
    expect(problems({ causes: [cause, { ...cause, source: { ...cause.source, url: "https://github.com/solo/lib/blob/main/src/a.ts#L3" } }] })).toMatch(/at the commit that was read/);
    expect(problems({ shown: undefined })).toMatch(/shown needs the error/);
    expect(problems({ means: "" })).toMatch(/no means/);
    expect(problems({ fixes: [] })).toMatch(/fixes are for pages with a run/);
    expect(problems({}, "We ran it with `--flag`.\n")).toMatch(/says "We ran", but nothing/);
  });
  const editRun = (dir: string, m: ManifestEntry, change: (r: Run) => void): void => {
    const file = join(dir, "repro", m.slug, "run.json");
    const run = JSON.parse(readFileSync(file, "utf8")) as Run;
    change(run);
    write(file, run);
  };
  it("refuses runs that do not prove the fix", () => {
    const { dir, m } = fresh();
    editRun(dir, m[0]!, (r) => { r.works.output = r.fails.output; });
    editRun(dir, m[1]!, (r) => { r.fails.output = "something else"; });
    editRun(dir, m[2]!, (r) => { r.works.exitCode = 1; });
    const all = manifestProblems(dir).join("\n");
    expect(all).toMatch(/one: the working run still prints/);
    expect(all).toMatch(/two: the failing run did not print/);
    expect(all).toMatch(/three: the working run exited with 1/);
  });
  it("refuses a fix the run does not show", () => {
    const { dir, m } = fresh();
    const file = join(dir, "articles", `${m[0]!.slug}.json`);
    const good = { title: "Pass the flag", code: "tool --flag", shownBy: "works.sh" }, other = { title: "Use y", code: "tool -y", shownBy: "tool -y" };
    const problems = (...fixes: object[]): string => {
      write(file, { ...JSON.parse(readFileSync(file, "utf8")), fixes });
      return manifestProblems(dir).join("\n");
    };
    expect(problems(good, other)).not.toMatch(/fix/);
    expect(problems(good)).toMatch(/at least two/);
    expect(problems(good, { ...other, code: "tool -y\n" })).toMatch(/fix 2 needs a title, and code with no blank space/);
    expect(problems(good, { ...other, title: "" })).toMatch(/fix 2 needs a title/);
    expect(problems(good, { ...good, title: "Again" })).toMatch(/"Again" repeats/);
    expect(problems(good, { ...other, shownBy: "tool -q" })).toMatch(/shown by "tool -q", which is not in the run/);
    expect(problems(good, { ...other, shownBy: "tool -x" })).toMatch(/"Use y" still gives the error/);
  });
  it("refuses code edited after it was run", () => {
    const { dir, m } = fresh();
    write(join(dir, "repro", m[0]!.slug, "files/works.sh"), "tool --better\n");
    expect(manifestProblems(dir).join()).toMatch(/the code changed since it was run; run: pnpm errscout run acme\/kit\/one/);
  });
  it("refuses text edited without a stamp", () => {
    const { dir, m } = fresh();
    write(join(dir, "articles", `${m[0]!.slug}.md`), "Pass nothing.\n");
    expect(manifestProblems(dir).join()).toMatch(/run: pnpm errscout stamp acme\/kit\/one/);
  });
  it("advises on shared headings and backticks in a title, and does not refuse them", () => {
    const { dir, m, save } = fresh();
    for (const i of [0, 1]) write(join(dir, "articles", `${m[i]!.slug}.md`), "Do this.\n\n## Why it happens\n\nBecause.\n");
    write(join(dir, "articles", `${m[2]!.slug}.json`), { project: "Kit", title: "Fix `x`", description: "d", means: "m", observedMessage: `boom </script><b> ${m[2]!.slug}`, seen: [{ url: "https://stackoverflow.com/questions/1", title: "q" }] });
    for (const x of m.slice(0, 3)) x.contentHash = contentHash(dir, x);
    save();
    expect(manifestProblems(dir)).toEqual([]);
    const all = manifestAdvice(dir).join("\n");
    expect(all).toMatch(/two: heading "Why it happens" is also on acme\/kit\/one/);
    expect(all).toMatch(/three: title has a backtick/);
  });
  it("advises on an error nobody is shown to have hit, and refuses links that prove nothing", () => {
    const { dir, m } = fresh();
    const edit = (i: number, seen: unknown): void => write(join(dir, "articles", `${m[i]!.slug}.json`), { ...JSON.parse(readFileSync(join(dir, "articles", `${m[i]!.slug}.json`), "utf8")), seen });
    edit(0, []);
    edit(1, [{ url: "https://example.com/", title: "x" }]);
    expect(manifestAdvice(dir).join("\n")).toMatch(/one: nobody is shown to have hit/);
    const all = manifestProblems(dir).join("\n");
    expect(all).not.toMatch(/nobody is shown/);
    expect(all).toMatch(/two: seen needs a GitHub issue/);
  });
  it("refuses a source that is not a line in a file", () => {
    const { dir, m } = fresh();
    const file = join(dir, "articles", `${m[0]!.slug}.json`);
    const problems = (url: string): string => {
      write(file, { ...JSON.parse(readFileSync(file, "utf8")), source: { url, text: "a file" } });
      return manifestProblems(dir).join("\n");
    };
    expect(problems("https://github.com/acme/kit")).toMatch(/source needs a line/);
    expect(problems("https://github.com/acme/kit/blob/v1/src/a.c#L3")).not.toMatch(/source needs a line/);
  });
  it("refuses a lead it can't build", () => {
    const { dir, m } = fresh();
    write(join(dir, "articles", `${m[0]!.slug}.json`), { project: "Kit", title: "t", description: "d", observedMessage: `boom </script><b> ${m[0]!.slug}`, lead: "video" });
    expect(manifestProblems(dir).join()).toMatch(/unknown lead "video"/);
  });
  it("says how to restore a lost record", () => {
    const { dir, m } = fresh();
    rmSync(join(dir, "records", `${m[0]!.recordId}.json`));
    expect(manifestProblems(dir).join()).toMatch(/restore launch\/records/);
  });
  it("the committed manifest is valid", () => expect(manifestProblems(resolve(siteRoot, "errscout/launch"))).toEqual([]));
});

describe("IndexNow", () => {
  const map = (...rows: [string, string][]): string => rows.map(([p, d]) => `<url><loc>${SITE}${p}</loc><lastmod>${d}</lastmod></url>`).join("\n");
  it("sends new and changed pages with the home page, and nothing when nothing changed", () => {
    const now = map(["/a/", "1"], ["/b/", "2"], ["/c/", "1"]);
    expect(changedUrls(now, map(["/a/", "1"], ["/b/", "1"]))).toEqual([`${SITE}/`, `${SITE}/b/`, `${SITE}/c/`]);
    expect(changedUrls(now, now)).toEqual([]);
    expect(changedUrls(now)).toHaveLength(4);
  });
  it("waits for the live key, then sends, and reports a refusal", async () => {
    const calls: [string, RequestInit | undefined][] = [];
    let live = 0;
    const server = (status: number) => (async (url: string, init?: RequestInit) => {
      calls.push([url, init]);
      if (init?.method === "POST") return new Response("", { status });
      return live++ === 0 ? new Response("", { status: 404 }) : new Response(INDEXNOW_KEY);
    }) as typeof fetch;
    await announce([`${SITE}/a/`], { fetch: server(202), wait: 0 });
    expect(calls).toHaveLength(3);
    expect(JSON.parse(String(calls[2]![1]!.body))).toEqual({ host: "errscout.com", key: INDEXNOW_KEY, keyLocation: `${SITE}/${INDEXNOW_KEY}.txt`, urlList: [`${SITE}/a/`] });
    await expect(announce([`${SITE}/a/`], { fetch: server(403), wait: 0 })).rejects.toThrow(/HTTP 403/);
    const dead = (async () => new Response("", { status: 404 })) as typeof fetch;
    await expect(announce([`${SITE}/a/`], { fetch: dead, wait: 0, tries: 2 })).rejects.toThrow(/does not serve the key/);
  });
});

describe("helpers", () => {
  it("diffs two scripts line by line, ignoring a comment added or dropped at the end of a line", () =>
    expect(diffLines("a\nb // why\nc", "a\nb\nd\ne")).toEqual([
      { op: " ", line: "a" }, { op: " ", line: "b" }, { op: "-", line: "c" }, { op: "+", line: "d" }, { op: "+", line: "e" },
    ]));

  it("splits a diff into two scripts, each exactly as it was run", () => {
    const before = "a\nb // why\nc", after = "a\nb\n\nd";
    const { fails, works } = sides(before, after);
    expect(fails.map((l) => l.line).join("\n")).toBe(before);
    expect(works.map((l) => l.line).join("\n")).toBe(after);
    expect(works.filter((l) => l.changed).map((l) => l.line)).toEqual(["d"]);
  });

  it("colours code without changing a character", () => {
    const line = 'const x = await get("http://a//b", 24); // why';
    expect(highlight(line, "a.mjs").map((t) => t[1]).join("")).toBe(line);
    expect(highlight(line, "a.mjs").at(-1)).toEqual(["c", "// why"]);
    expect(highlight("x = {'a#b': 1}  # note", "a.py").filter((t) => t[0] === "c")).toEqual([["c", "# note"]]);
    expect(highlight(line, "a.txt")).toEqual([["", line]]);
  });

  it.each([
    ['Traceback (most recent call last):\n  File "/home/me/app.py", line 22, in <module>\n    int(x)\nValueError: cannot convert float NaN to integer', "ValueError: cannot convert float NaN to integer"],
    ["org.a.BeanCreationException: Error creating bean\n\tat a.b(C.java:1)\nCaused by: org.a.NoSuchBeanException: No bean\n\tat q", "Caused by: org.a.NoSuchBeanException: No bean"],
    ["/srv/cast.js:22\n    throw e;\n    ^\n\nCastError: Cast failed: x\n    at Query.exec (/srv/q.js:4:18)", "CastError: Cast failed: x"],
    ["docker stdin tty", "docker stdin tty"],
  ])("finds the error in a pasted trace %#", (trace, want) => expect(errorLine(trace)).toBe(want));

  it("takes a reader's own paths, ids and values out of a search", () => {
    expect(searchTerms('CastError: Cast to ObjectId failed for value "abc 123" (type string) at path "_id" for model "Order"'))
      .toBe('CastError: Cast to ObjectId failed for value (type string) at path "_id" for model "Order"');
    expect(searchTerms("Error: ENOENT, open '/home/me/secret/app.json' https://x.test/a?token=1")).toBe("Error: ENOENT, open");
  });

  it("reads paragraphs, headings and code from a page's text", () =>
    expect(parseBody("One\nline.\n\n## Head\nTwo.\n\n```js\na\n\nb\n```\nThree.")).toEqual([
      { type: "p", text: "One line." }, { type: "h2", text: "Head" }, { type: "p", text: "Two." },
      { type: "pre", text: "a\n\nb" }, { type: "p", text: "Three." },
    ]));

  it.each([
    [null, "cannot attach stdin to a TTY-enabled container because stdin is not a terminal", "cannot-attach-stdin-to-a-tty-enabled-container"],
    [null, "Port ${port} is already in use", "port-is-already-in-use"],
    [null, "Can't connect", "cant-connect"],
    ["FUNCTION_BAD", "whatever", "function-bad"],
  ])("slug for %s %s", (code, message, want) => expect(launchSlug(code, message)).toBe(want));

  it("finds a page from a stack trace and from a few words", () => {
    const pages = [
      { id: "1", path: "/a/", repo: "vitejs/vite", title: "Port in use", message: "Error: Port 5173 is already in use" },
      { id: "2", path: "/b/", repo: "docker/cli", title: "TTY", message: "cannot attach stdin to a TTY-enabled container" },
    ];
    expect(matchPages("$ vite\nerror when starting dev server:\nError: Port 5173 is already in use\n at Server.onError (x.js:1)", pages)[0]!.id).toBe("1");
    expect(matchPages("docker stdin tty", pages).map((p) => p.id)).toEqual(["2"]);
    expect(matchPages("segmentation fault", pages)).toEqual([]);
  });
});
