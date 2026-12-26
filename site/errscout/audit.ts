/**
 * Release checks over a built ErrScout site. Every rule here is one whose
 * silent failure would hide the site from search or publish an unproven page.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { readManifest } from "./launch.js";
import { SITE } from "./site.js";

export interface AuditOptions {
  dist: string;
  launchDir: string;
  preview?: boolean;
  /** sitemap.xml of the live release: none of its URLs may disappear. */
  previousSitemap?: string;
}

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]
  );
}

export const sitemapUrls = (xml: string): string[] => [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]!);
const attr = (tag: string, name: string): string | undefined => new RegExp(`\\b${name}="([^"]*)"`, "i").exec(tag)?.[1];
const tags = (html: string, name: string): string[] => html.match(new RegExp(`<${name}\\b[^>]*>`, "gi")) ?? [];

export function auditDist({ dist, launchDir, preview = false, previousSitemap }: AuditOptions): string[] {
  const out: string[] = [];
  const manifest = readManifest(launchDir);
  const expected = new Set(
    manifest.filter((m) => m.status === "published" || (preview && m.status === "verified")).map((m) => `/${m.slug}/`)
  );
  const pages = new Map<string, string>();
  for (const f of walk(dist).filter((x) => x.endsWith(".html"))) {
    const rel = `/${relative(dist, f)}`;
    pages.set(rel.replace(/index\.html$/, ""), readFileSync(f, "utf8"));
  }

  const unindexed = new Set(["/404.html", "/search/"]);
  for (const [path, html] of pages) {
    const metas = tags(html, "meta");
    const blocked = metas.some(
      (t) => /^(robots|googlebot|bingbot)$/i.test(attr(t, "name") ?? "") && /noindex|none/i.test(attr(t, "content") ?? "")
    );
    if (preview || unindexed.has(path)) {
      if (!blocked) out.push(`${path}: must be noindex`);
    } else {
      if (blocked) out.push(`${path}: contains noindex`);
      const canonical = tags(html, "link").filter((t) => attr(t, "rel") === "canonical").map((t) => attr(t, "href"));
      if (canonical.length !== 1 || canonical[0] !== `${SITE}${path}`) {
        out.push(`${path}: canonical is ${canonical.join(", ") || "missing"}`);
      }
      const og = metas.filter((t) => attr(t, "property") === "og:url").map((t) => attr(t, "content"));
      if (og.length !== 1 || og[0] !== `${SITE}${path}`) out.push(`${path}: og:url is ${og.join(", ") || "missing"}`);
    }
    if (html.includes("FAQPage")) out.push(`${path}: contains FAQPage markup`);
    for (const a of tags(html, "a")) {
      const href = attr(a, "href");
      if (href === undefined) continue;
      const url = new URL(href, `${SITE}${path}`);
      if (/(^|\.)standardbeagle\.com$/.test(url.hostname) && path !== "/about/") out.push(`${path}: links to ${href}`);
      if (url.origin !== SITE) continue;
      const target = decodeURIComponent(url.pathname);
      if (!pages.has(target) && !(existsSync(join(dist, target)) && !target.endsWith("/"))) {
        out.push(`${path}: broken link ${href}`);
      }
    }
  }

  const errorPages = [...pages.keys()].filter((p) => p.split("/").length === 5);
  for (const p of errorPages) if (!expected.has(p)) out.push(`${p}: built but not published in the manifest`);
  for (const p of expected) if (!pages.has(p)) out.push(`${p}: published in the manifest but not built`);

  const locs = sitemapUrls(readFileSync(join(dist, "sitemap.xml"), "utf8"));
  const listed = new Set(locs);
  if (listed.size !== locs.length) out.push("sitemap.xml: lists a URL twice");
  for (const u of listed) if (!u.startsWith(`${SITE}/`) || !expected.has(u.slice(SITE.length))) out.push(`sitemap.xml: unexpected ${u}`);
  for (const p of expected) if (!listed.has(`${SITE}${p}`)) out.push(`sitemap.xml: missing ${p}`);

  // A header can hide a page as well as a tag. Only the pages.dev hosts may.
  let rule = "";
  for (const line of readFileSync(join(dist, "_headers"), "utf8").split("\n")) {
    if (/^\S/.test(line) && !line.startsWith("#")) rule = line.trim();
    else if (/^\s+x-robots-tag:/i.test(line) && !/^https:\/\/[^/]*\.pages\.dev\//.test(rule)) {
      out.push(`_headers: X-Robots-Tag on ${rule}`);
    }
  }

  if (previousSitemap !== undefined) {
    for (const u of sitemapUrls(previousSitemap)) if (!listed.has(u)) out.push(`${u}: live now, missing from this release`);
  }
  return out;
}
