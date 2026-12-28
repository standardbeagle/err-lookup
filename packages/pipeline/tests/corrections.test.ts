import { describe, it, expect } from "vitest";
import { validateErrorEntry, type ErrorEntry } from "@errlookup/schema";
import { openDb } from "../src/db/client.js";
import { repositories, errors } from "../src/db/schema.js";
import { buildDataset } from "../src/exporter/index.js";
import { CORRECTIONS, correctEntry, unusedCorrections } from "../src/exporter/corrections.js";
import { errorRow } from "./error-row.js";
import { tmpDbPath } from "./setup.js";

const [fix] = CORRECTIONS;

function exportWith(analyzedAt: string) {
  const { db, raw } = openDb(tmpDbPath("corrections"));
  const sha = "a".repeat(40);
  db.insert(repositories)
    .values({ repo: fix.repo, description: null, language: null, stars: 1, defaultBranch: "main",
      analyzedSha: sha, analyzedAt, errorCount: 2, status: "analyzed" })
    .run();
  db.insert(errors)
    .values([
      errorRow({ id: fix.id, repo: fix.repo, slug: "corrected", commonSituations: "c", analyzedAt, contentChangedAt: analyzedAt }),
      errorRow({ id: "0".repeat(16), repo: fix.repo, slug: "other", commonSituations: "c", analyzedAt, contentChangedAt: analyzedAt }),
    ])
    .run();
  const out = buildDataset(db);
  raw.close();
  const file = out.files.find((f) => f.relPath === `repos/${fix.repo}.json`)!;
  const entries = JSON.parse(String(file.content)) as ErrorEntry[];
  return { out, corrected: entries.find((e) => e.id === fix.id)!, other: entries.find((e) => e.id !== fix.id)! };
}

describe("corrections", () => {
  it("replaces the wrong text in the export and moves the change date", () => {
    const { corrected, other } = exportWith("2026-07-14T00:00:00Z");
    expect(corrected).toMatchObject(fix.fields);
    expect(corrected.contentChangedAt).toBe(fix.correctedAt);
    expect(other.triggerScenarios).not.toBe(fix.fields.triggerScenarios);
    expect(other.contentChangedAt).toBe("2026-07-14T00:00:00Z");
  });

  it("still applies after a later rescan, and keeps the later date", () => {
    const { corrected } = exportWith("2027-03-01T00:00:00Z");
    expect(corrected).toMatchObject(fix.fields);
    expect(corrected.contentChangedAt).toBe("2027-03-01T00:00:00Z");
  });

  it("reports corrections whose entry is gone", () => {
    const { out } = exportWith("2026-07-14T00:00:00Z");
    expect(out.unusedCorrections).toEqual(CORRECTIONS.slice(1).map((c) => c.id));
  });

  it("leaves another project's entry alone, whatever its id", () => {
    const { corrected } = exportWith("2026-07-14T00:00:00Z");
    const stranger = { ...corrected, repo: "someone/else", triggerScenarios: "theirs" };
    expect(correctEntry(stranger)).toBe(stranger);
    expect(unusedCorrections([stranger])).toHaveLength(CORRECTIONS.length);
  });

  it("every correction makes a valid entry and says what was run", () => {
    const { corrected } = exportWith("2026-07-14T00:00:00Z");
    expect(new Set(CORRECTIONS.map((c) => c.id)).size).toBe(CORRECTIONS.length);
    for (const c of CORRECTIONS) {
      expect(validateErrorEntry({ ...corrected, id: c.id, repo: c.repo, ...c.fields, contentChangedAt: c.correctedAt }).ok, c.id).toBe(true);
      expect(c.evidence).toMatch(/\d+\.\d+\.\d+/);
    }
  });
});
