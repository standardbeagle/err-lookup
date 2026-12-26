import { DATA_ORIGIN } from "../site.js";
import { matchPages, type IndexedPage } from "./match.js";

interface ApiMatch { id: string; repo: string; code: string | null; message: string }
interface ApiRecord { documentation?: string; triggerScenarios?: string; solutions?: string[]; githubUrl?: string }

const $ = (sel: string): HTMLElement => document.querySelector<HTMLElement>(sel)!;
// Text only, never HTML: API records quote arbitrary source code.
function el(tag: string, text?: string, ...children: Node[]): HTMLElement {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  n.append(...children);
  return n;
}
async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

function showTested(pages: IndexedPage[]): void {
  for (const p of pages) {
    const a = el("a", undefined, el("code", p.message)) as HTMLAnchorElement;
    a.href = p.path;
    $("#tested ul").append(el("li", undefined, a, el("span", p.repo)));
  }
  $("#tested").hidden = pages.length === 0;
}

function untestedRow(m: ApiMatch): HTMLElement {
  const row = el("details", undefined, el("summary", undefined, el("code", m.message), document.createTextNode(` ${m.repo}`)));
  let loaded = false;
  row.addEventListener("toggle", async () => {
    if (loaded || !(row as HTMLDetailsElement).open) return;
    loaded = true;
    const status = el("p", "Loading…");
    row.append(status);
    try {
      const { record: r } = await getJson<{ record: ApiRecord }>(`${DATA_ORIGIN}/api/errors/${encodeURIComponent(m.id)}`);
      if (r.documentation) row.append(el("p", r.documentation));
      if (r.solutions?.length) row.append(el("h3", "Suggested fixes, untested"), el("ol", undefined, ...r.solutions.map((s) => el("li", s))));
      if (r.githubUrl?.startsWith("https://github.com/")) {
        const a = el("a", "Source on GitHub") as HTMLAnchorElement;
        a.href = r.githubUrl;
        row.append(el("p", undefined, a));
      }
      status.remove();
    } catch {
      loaded = false;
      status.textContent = "Couldn't load this record. Close and reopen it to try again.";
      row.addEventListener("toggle", () => status.remove(), { once: true });
    }
  });
  return row;
}

async function run(q: string): Promise<void> {
  const status = $("#status");
  document.querySelector<HTMLInputElement>("#nav-q")!.value = q;
  status.textContent = "Searching…";
  const [local, remote] = await Promise.allSettled([
    getJson<IndexedPage[]>("/search-index.json"),
    getJson<{ matches: ApiMatch[] }>(`${DATA_ORIGIN}/api/search?limit=10&q=${encodeURIComponent(q)}`),
  ]);
  const index = local.status === "fulfilled" ? local.value : [];
  const tested = matchPages(q, index);
  showTested(tested);
  const published = new Set(index.map((p) => p.id));
  const others = remote.status === "fulfilled" ? remote.value.matches.filter((m) => !published.has(m.id)) : [];
  $("#untested div").append(...others.map(untestedRow));
  $("#untested").hidden = others.length === 0;

  const failed = [local.status === "rejected" && "tested pages", remote.status === "rejected" && "the wider dataset"].filter(Boolean);
  const counts = tested.length + others.length === 0 ? "No matches." : `${tested.length} tested, ${others.length} untested.`;
  status.textContent = failed.length ? `${counts} Couldn't search ${failed.join(" or ")}. Reload to try again.` : counts;
}

const q = new URLSearchParams(location.search).get("q")?.trim();
if (q) void run(q);
