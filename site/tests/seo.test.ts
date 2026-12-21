import { describe, it, expect } from "vitest";
import { titleMessage, metaDescription, entryLabel, truncateAtWord, titleLead } from "../src/data/seo.js";
import { parseUrlset } from "../../scripts/indexnow-submit.mjs";

describe("titleMessage", () => {
  it("cuts at the placeholder and closes what it left dangling", () => {
    // The live case: 756 impressions in 28 days, the highest on the site, and
    // its title read "…(code {process.ExitCode}). Output: {tail}".
    expect(titleMessage("llama-server exited during startup (code {process.ExitCode}). Output: {tail}")).toBe(
      "llama-server exited during startup"
    );
    // Cutting alone would leave "(code" — an unbalanced bracket reads worse
    // than the placeholder it replaced.
    expect(titleMessage("failed to set clock time (clock_id={clock_id:?}, x)")).toBe("failed to set clock time");
  });

  it("drops placeholders in place when too little precedes them", () => {
    expect(titleMessage("Invalid SOCKS port: {}")).toBe("Invalid SOCKS port");
    expect(titleMessage("Invalid timeoutMs: ${String(value)}")).toBe("Invalid timeoutMs");
    expect(titleMessage('Unable to find table named "${tableName}"')).toBe("Unable to find table named");
  });

  it("marks an interior placeholder with an ellipsis instead of deleting it", () => {
    // "Exceeded redirects." read as a different message from the one pasted
    // ("Exceeded 30 redirects.").
    expect(titleMessage("Exceeded {self.max_redirects} redirects.")).toBe("Exceeded … redirects.");
  });

  it("leaves a message without placeholders alone", () => {
    const m = "Cannot attach stdin to a tty-enabled container";
    expect(titleMessage(m)).toBe(m);
  });

  it("never returns empty, whatever the message is", () => {
    for (const m of ["{}", "%s", "${x}", "<tag>"]) {
      expect(titleMessage(m).length, `${m} produced an empty title`).toBeGreaterThan(0);
    }
  });
});

describe("metaDescription", () => {
  it("leads with meaning and carries the first fix", () => {
    const d = metaDescription("It fires when the port is out of range. More detail here.", ["Clamp the port to 1-65535."]);
    expect(d).toBe("It fires when the port is out of range. Fix: Clamp the port to 1-65535.");
  });

  it("falls back to the explanation when there is no solution", () => {
    expect(metaDescription("Only this sentence.", [])).toBe("Only this sentence.");
  });

  it("cuts on a word boundary, never mid-word", () => {
    const d = metaDescription(
      "The port value was outside the accepted range for this socket type.",
      ["Clamp the configured port to the range 1 to 65535 before connecting."],
      60
    );
    expect(d.endsWith("…")).toBe(true);
    // The character before the ellipsis ends a word, so the cut fell on a space.
    expect(d.slice(0, -1)).toBe(d.slice(0, -1).trimEnd());
    expect(d.length).toBeLessThanOrEqual(61);
  });

  it("hard-cuts a single word longer than the budget — nothing else is possible", () => {
    const d = metaDescription("x".repeat(80), [], 40);
    expect(d).toBe("x".repeat(40) + "…");
  });
});

describe("metaDescription keeps the fix whole", () => {
  it("drops the cause sentence before it cuts the fix", () => {
    const fix = "Inspect the redirect chain with allow_redirects=False and fix the loop.";
    const cause = "This cause sentence is long enough that cause and fix together overflow the budget.";
    const d = metaDescription(cause, [fix], 100);
    expect(d).toBe(`Fix: ${fix}`);
  });
});

describe("titleLead", () => {
  it("prefers the code, then a specific class", () => {
    expect(titleLead("EACCES", "OSError", "permission denied")).toBe("EACCES");
    expect(titleLead(null, "requests.exceptions.TooManyRedirects", "Exceeded … redirects.")).toBe("TooManyRedirects");
  });
  it("skips generic classes and stutters", () => {
    expect(titleLead(null, "Error", "bad input")).toBeNull();
    expect(titleLead(null, "Exception", "bad input")).toBeNull();
    expect(titleLead(null, "ValueError", "ValueError: bad input")).toBeNull();
    expect(titleLead(null, null, "bad input")).toBeNull();
  });
});

describe("parseUrlset (indexnow-submit)", () => {
  it("keeps an entry without lastmod and does not borrow the next one's", () => {
    const xml = `<urlset><url><loc>https://x/a/</loc></url><url><loc>https://x/b/</loc><lastmod>2026-12-01</lastmod></url><url><loc>https://x/c/</loc></url></urlset>`;
    expect(parseUrlset(xml)).toEqual([
      { loc: "https://x/a/", lastmod: null },
      { loc: "https://x/b/", lastmod: "2026-12-01" },
      { loc: "https://x/c/", lastmod: null },
    ]);
  });
});

describe("truncateAtWord", () => {
  it("returns short input untouched", () => {
    expect(truncateAtWord("short", 60)).toBe("short");
  });
  it("does not strand punctuation before the ellipsis", () => {
    expect(truncateAtWord("one two three, four five", 15)).toBe("one two three…");
  });
});

describe("entryLabel", () => {
  it("prefers the error code when the record has one", () => {
    expect(entryLabel("EACCES", "permission denied {path}")).toBe("EACCES");
  });

  it("strips the placeholder that the title fix removes", () => {
    // The live SubtitleEdit h1 read "llama-server exited during startup (code {proces"
    // while its <title> was already clean — the two disagreed on the same page.
    expect(entryLabel(null, "llama-server exited during startup (code {process.ExitCode})"))
      .toBe("llama-server exited during startup");
  });

  it("cuts on a word boundary, never mid-word", () => {
    const label = entryLabel(null, `${"a".repeat(20)} ${"b".repeat(80)}`);
    expect(label.endsWith("…")).toBe(true);
    expect(label).not.toMatch(/b{2,}…$/);
  });
});
