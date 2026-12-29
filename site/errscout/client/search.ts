import { DATA_ORIGIN } from "../site.js";
import { el, getJson } from "./dom.js";
import { errorLine } from "./match.js";
import { pageIndex } from "./scout.js";

interface ApiMatch { id: string; repo: string; code: string | null; message: string }
interface ApiRecord { documentation?: string; triggerScenarios?: string; solutions?: string[]; githubUrl?: string }

const box = document.querySelector<HTMLTextAreaElement>("main [name=q]")!;
const wider = document.querySelector<HTMLElement>("#wider")!;
const button = wider.querySelector("button")!;
const status = wider.querySelector<HTMLElement>("#wider-status")!;
const list = wider.querySelector<HTMLElement>("#wider-list")!;

function untestedRow(m: ApiMatch): HTMLElement {
  const row = el("details", {}, el("summary", {}, el("code", { text: m.message }), ` ${m.repo}`)) as HTMLDetailsElement;
  let loaded = false;
  row.addEventListener("toggle", async () => {
    if (loaded || !row.open) return;
    loaded = true;
    const loading = el("p", { text: "Loading…" });
    row.append(loading);
    try {
      const { record: r } = await getJson<{ record: ApiRecord }>(`${DATA_ORIGIN}/api/errors/${encodeURIComponent(m.id)}`);
      if (r.documentation) row.append(el("p", { text: r.documentation }));
      if (r.solutions?.length) row.append(el("h3", { text: "Suggested fixes, which nobody has tested" }), el("ol", {}, ...r.solutions.map((s) => el("li", { text: s }))));
      if (r.githubUrl?.startsWith("https://github.com/")) row.append(el("p", {}, el("a", { href: r.githubUrl, text: "Source on GitHub" })));
      loading.remove();
    } catch {
      loaded = false;
      loading.textContent = "Couldn't load this record. Close and reopen it to try again.";
      row.addEventListener("toggle", () => loading.remove(), { once: true });
    }
  });
  return row;
}

/** What you typed leaves this site only when you press the button. */
button.addEventListener("click", async () => {
  button.disabled = true;
  status.textContent = "Searching…";
  try {
    const [{ matches }, tested] = await Promise.all([
      getJson<{ matches: ApiMatch[] }>(`${DATA_ORIGIN}/api/search?limit=10&q=${encodeURIComponent(errorLine(box.value).slice(0, 500))}`), pageIndex(),
    ]);
    const known = new Set(tested.map((p) => p.id)), others = matches.filter((m) => !known.has(m.id));
    list.replaceChildren(...others.map(untestedRow));
    status.textContent = others.length === 0 ? "Nothing there either." : `Found ${others.length}. Nobody has tested the fixes.`;
  } catch { status.textContent = "Couldn't reach ErrLookup. Try again."; }
  button.disabled = false;
});
const offer = (): void => { wider.hidden = box.value.trim().length < 3; list.replaceChildren(); status.textContent = ""; };
box.addEventListener("input", offer);

const q = new URLSearchParams(location.search).get("q")?.trim();
if (q) { box.value = q; box.dispatchEvent(new Event("input")); }
