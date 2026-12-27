/** Copy buttons and the filter over a table of calls. Both start hidden, so a page without JavaScript shows no dead controls. */
const said = document.querySelector<HTMLElement>("#said");

for (const b of document.querySelectorAll<HTMLButtonElement>("button[data-copy], button[data-copy-from]")) {
  b.hidden = false;
  const label = b.textContent!;
  b.addEventListener("click", async () => {
    let done = "Copied";
    try {
      const { copy, copyFrom } = b.dataset;
      if (copyFrom) {
        // Safari only allows a copy that starts inside the click, so it gets the promise and not its result.
        const text = fetch(copyFrom).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.text(); });
        await navigator.clipboard.write([new ClipboardItem({ "text/plain": text.then((t) => new Blob([t], { type: "text/plain" })) })]);
      } else await navigator.clipboard.writeText(document.getElementById(copy!)!.textContent!.trimEnd() + "\n");
    } catch { done = "Couldn't copy"; }
    b.textContent = done;
    if (said) said.textContent = done;
    setTimeout(() => { b.textContent = label; if (said) said.textContent = ""; }, 1800);
  });
}

const filter = document.querySelector<HTMLElement>(".calls-filter");
if (filter) {
  filter.hidden = false;
  const input = filter.querySelector("input")!, count = filter.querySelector("output")!;
  const rows = [...document.querySelectorAll<HTMLTableRowElement>(".cases tbody tr")];
  // The table says "This error" where the message would be the page's own.
  const message = document.querySelector("h1")!.textContent!;
  const apply = (): void => {
    const want = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    const only = filter.querySelector<HTMLInputElement>("[name=show]:checked")!.value;
    let n = 0;
    for (const r of rows) {
      const text = `${r.textContent} ${r.dataset.raises === "this" ? message : ""}`.toLowerCase();
      const on = want.every((w) => text.includes(w)) && (only === "all" || r.dataset.raises === only);
      r.hidden = !on;
      if (on) n++;
    }
    count.textContent = n === rows.length ? "" : `${n} of ${rows.length}`;
  };
  filter.addEventListener("input", apply);
  apply();
}
