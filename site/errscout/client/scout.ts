/**
 * The paste box. Matches a stack trace against the pages while you
 * type. Nothing leaves the browser: the only request is for the page index,
 * and the searches elsewhere are links the reader has to press.
 */
import { ISSUES_URL } from "../site.js";
import { el, getJson } from "./dom.js";
import { errorLine, matchPages, searchTerms, type IndexedPage } from "./match.js";

let index: Promise<IndexedPage[]> | undefined;
export const pageIndex = (): Promise<IndexedPage[]> => (index ??= getJson<IndexedPage[]>("/search-index.json").catch((e) => { index = undefined; throw e; }));

export function resultRow(p: IndexedPage): HTMLElement {
  return el("li", {}, el("a", { href: p.path }, el("span", { class: "project", text: p.project ?? p.repo }), el("code", { text: p.title }), el("span", { class: "why", text: p.description ?? "" }), el("span", { class: "go", text: "See the fix" })));
}

/** The page's message is in the text word for word. Anything less is only a likely page. */
const flat = (s: string): string => s.toLowerCase().replace(/\s+/g, " ");
const exact = (q: string, p: IndexedPage): boolean => p.key !== undefined && flat(q).includes(flat(p.key));

/** Where else to look, with the part of the message other people would have typed too. */
export function elsewhere(trace: string): HTMLElement {
  const line = errorLine(trace), terms = searchTerms(line), q = encodeURIComponent(terms);
  const request = `${ISSUES_URL}?title=${encodeURIComponent(`Please explain: ${terms}`)}&body=${encodeURIComponent("The project, its version and the message:\n\n\n(Take out anything private first.)\n")}`;
  const link = (href: string, text: string): HTMLElement => { const a = el("a", { href, text }) as HTMLAnchorElement; a.rel = "noopener"; return a; };
  return el("div", { class: "elsewhere" },
    el("p", {}, "Search elsewhere for ", el("code", { text: terms || line }), terms === line ? "." : ". We left out the bits that are specific to you, like paths, numbers and quoted values."),
    el("p", { class: "links" },
      link(`https://github.com/search?type=issues&q=${q}`, "GitHub issues"),
      link(`https://stackoverflow.com/search?q=${q}`, "Stack Overflow"),
      link(request, "Ask us to explain it")));
}

function attach(form: HTMLFormElement): void {
  const input = form.querySelector<HTMLInputElement | HTMLTextAreaElement>("[name=q]")!;
  const out = form.querySelector<HTMLElement>(".results")!;
  const status = form.querySelector<HTMLElement>("[role=status]")!;
  let turn = 0;
  const show = async (): Promise<void> => {
    const mine = ++turn, q = input.value.trim();
    if (q.length < 3) { out.replaceChildren(); status.textContent = ""; form.classList.remove("open"); return; }
    let pages: IndexedPage[];
    try { pages = await pageIndex(); } catch { status.textContent = "Couldn't load the list of pages. Reload to try again."; return; }
    if (mine !== turn) return;
    const found = matchPages(q, pages).slice(0, 5);
    const read = q.includes("\n") ? [el("p", { class: "read" }, "The error in there: ", el("mark", { text: errorLine(q) }))] : [];
    form.classList.add("open");
    status.textContent = found.length === 0 ? "We don't know that one yet." : exact(q, found[0]!) ? `We know this one. It's from ${found[0]!.project}${found[0]!.ran ? ", and we've tried the fix" : ""}.` : found.length === 1 ? "This might be the one." : `It might be one of these ${found.length}.`;
    out.replaceChildren(...read, ...(found.length > 0 ? [el("ul", { class: "pages" }, ...found.map(resultRow))] : q.length > 7 ? [elsewhere(q)] : []));
  };
  input.addEventListener("input", () => void show());
  // Enter opens the answer; Shift+Enter adds a line to the big box.
  input.addEventListener("keydown", (e) => {
    const key = e as KeyboardEvent;
    if (key.key === "Escape") { out.replaceChildren(); form.classList.remove("open"); }
    if (key.key === "Enter" && !key.shiftKey && !key.isComposing && input instanceof HTMLTextAreaElement) { key.preventDefault(); form.requestSubmit(); }
  });
  form.addEventListener("submit", (e) => { if (!input.value.trim()) { e.preventDefault(); input.focus(); } });
  document.addEventListener("click", (e) => { if (form.matches(".nav-search") && !form.contains(e.target as Node)) form.classList.remove("open"); });
  if (input.value) void show();
}

for (const f of document.querySelectorAll<HTMLFormElement>("form[data-scout]")) attach(f);

document.addEventListener("keydown", (e) => {
  if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest("input, textarea, select, [contenteditable]")) return;
  const input = document.querySelector<HTMLElement>("main [name=q], [name=q]");
  if (input) { e.preventDefault(); input.focus(); }
});
