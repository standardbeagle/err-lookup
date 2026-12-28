/** Copy buttons and the filter over a table of calls. Both start hidden, so a page without JavaScript shows no dead controls. */
const said = document.querySelector<HTMLElement>("#said");

for (const b of document.querySelectorAll<HTMLButtonElement>("button[data-copy], button[data-copy-from]")) {
  b.hidden = false;
  // Only the visible word changes: the rest of the label is for screen readers and stays hidden.
  const word = b.firstChild as Text, label = word.data;
  b.addEventListener("click", async () => {
    let done = "Copied";
    try {
      const { copy, copyFrom } = b.dataset;
      if (copyFrom) {
        // Safari only allows a copy that starts inside the click, so it gets the promise and not its result.
        const text = fetch(copyFrom).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.text(); });
        await navigator.clipboard.write([new ClipboardItem({ "text/plain": text.then((t) => new Blob([t], { type: "text/plain" })) })]);
      } else {
        // A newline at the end would run a one-line command as soon as it is pasted into a shell.
        const text = document.getElementById(copy!)!.textContent!.trimEnd();
        await navigator.clipboard.writeText(text.includes("\n") ? `${text}\n` : text);
      }
    } catch { done = "Couldn't copy"; }
    word.data = done;
    if (said) said.textContent = done;
    setTimeout(() => { word.data = label; if (said) said.textContent = ""; }, 1800);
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
