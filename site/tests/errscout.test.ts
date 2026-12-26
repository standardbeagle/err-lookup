import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { auditDist } from "../errscout/audit.js";
import { matchPages } from "../errscout/client/match.js";
import { contentHash, manifestProblems, type ManifestEntry } from "../errscout/launch.js";
import { launchSlug } from "../errscout/site.js";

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
    const m: ManifestEntry = {
      slug, recordId, oldPath: `/${slug}-old/`, status, reproduction: null,
      verifiedAt: null, verifiedVersions: [], updatedAt: null, contentHash: null,
    };
    write(join(dir, "records", `${recordId}.json`), {
      id: recordId, repo: slug.split("/").slice(0, 2).join("/"), filePath: "src/a.ts", lineNumber: 3,
      githubUrl: "https://github.com/acme/kit/blob/abc/src/a.ts#L3",
    });
    if (status === "candidate") return m;
    Object.assign(m, { reproduction: `repro/${slug}`, verifiedAt: "2026-12-26", verifiedVersions: ["1.2.3"], updatedAt: "2026-12-26T10:00:00.000Z" });
    write(join(dir, "articles", `${slug}.json`), {
      title: `Fix ${slug}`, description: "What to do.", observedMessage: `boom </script><b> ${slug}`,
      answer: "Pass `--flag`.", cause: "It was missing.", fix: ["Add `--flag`."], reproductionNote: "Runs it twice.",
    });
    write(join(dir, m.reproduction!, "run.sh"), "tool\n");
    write(join(dir, m.reproduction!, "before.txt"), `Error: boom </script><b> ${slug}\n`);
    write(join(dir, m.reproduction!, "after.txt"), "ok\n");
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
    expect(JSON.parse(ld)["@graph"][1].publisher.name).toBe("ErrScout");
  });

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
    expect(manifestProblems(dir).join()).toMatch(/verifiedAt is missing.*verifiedVersions is empty.*reproduction is missing/);
  });
  it("refuses runs that do not prove the fix", () => {
    const { dir, m } = fresh();
    write(join(dir, m[0]!.reproduction!, "after.txt"), readFileSync(join(dir, m[0]!.reproduction!, "before.txt"), "utf8"));
    write(join(dir, m[1]!.reproduction!, "before.txt"), "something else");
    const all = manifestProblems(dir).join("\n");
    expect(all).toMatch(/one: after.txt still contains/);
    expect(all).toMatch(/two: before.txt does not contain/);
  });
  it("refuses content edited without a stamp", () => {
    const { dir, m } = fresh();
    write(join(dir, m[0]!.reproduction!, "run.sh"), "tool --new\n");
    expect(manifestProblems(dir).join()).toMatch(/run: pnpm errscout stamp acme\/kit\/one/);
  });
  it("says how to restore a lost record", () => {
    const { dir, m } = fresh();
    rmSync(join(dir, "records", `${m[0]!.recordId}.json`));
    expect(manifestProblems(dir).join()).toMatch(/restore launch\/records/);
  });
  it("the committed manifest is valid", () => expect(manifestProblems(resolve(siteRoot, "errscout/launch"))).toEqual([]));
});

describe("helpers", () => {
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
