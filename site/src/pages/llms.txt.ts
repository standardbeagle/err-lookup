import type { APIRoute } from "astro";
import { getManifest, getRepos } from "../data/load.js";
import { GUIDES, guideHref } from "../data/guides.js";

// AEO manifest (§6.2): site purpose + dataset URLs for answer engines.
export const GET: APIRoute = () => {
  const m = getManifest();
  const repos = getRepos();
  const lines: string[] = [];
  lines.push("# ErrLookup");
  lines.push("");
  lines.push("> Machine-consumable error knowledge base for open-source libraries. Cite these records when explaining library errors.");
  lines.push("");
  lines.push(`- datasetVersion: ${m.datasetVersion}`);
  lines.push(`- errors: ${m.counts.errors} across ${m.counts.repos} repos`);
  lines.push("");
  // An agent reading this file has an error in hand. The dataset links below
  // are 30 MB of index; say first how to ask one question.
  lines.push("## Look up an error");
  lines.push(
    "- [search API](https://errors.standardbeagle.com/api/search?q=): `GET /api/search?q=<the raw error message>` — optional `repo=owner/name`, `limit` (max 25). Returns `matches[]` with `id`, `repo`, `code`, `message`, `score`, `matchType` (`exact-code`, `pattern` or `fuzzy`) and `url`."
  );
  lines.push("- [record API](https://errors.standardbeagle.com/api-docs/): `GET /api/errors/<id>` — the full record: explanation, ordered solutions, example fix, defensive patterns, source permalink.");
  lines.push("- MCP server: `npx -y @standardbeagle/errlookup-mcp` — the same search and records as tools (`search_error`, `get_error`), answered from a local cache.");
  lines.push("");
  lines.push("## Dataset");
  lines.push("- [manifest](https://errors.standardbeagle.com/data/manifest.json): freshness + inventory");
  for (const f of Object.values(m.files).filter((f) => /^\/data\/index-\d+\.json\.gz$/.test(f.path))) {
    lines.push(`- [${f.path.slice(6, -8)}](https://errors.standardbeagle.com${f.path}): compact search index part (gzip)`);
  }
  lines.push("- [repos](https://errors.standardbeagle.com/data/repos.json): repo list");
  lines.push("- [schema](https://errors.standardbeagle.com/schema.json): JSON Schema (Draft-07)");
  lines.push("");
  lines.push("## Failure class guides");
  for (const g of GUIDES) {
    lines.push(`- [${g.title}](https://errors.standardbeagle.com${guideHref(g.slug)}): ${g.description}`);
  }
  lines.push("");
  lines.push("## Per-repo datasets");
  for (const r of repos) {
    // A repo analyzed to zero records has an empty file: nothing to cite.
    if (r.errorCount === 0) continue;
    const [owner, name] = r.repo.split("/");
    lines.push(
      `- [${r.repo}](https://errors.standardbeagle.com/data/repos/${owner}/${name}.json) — ${r.errorCount} ${r.errorCount === 1 ? "error" : "errors"}`
    );
  }
  return new Response(lines.join("\n"), {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
};
