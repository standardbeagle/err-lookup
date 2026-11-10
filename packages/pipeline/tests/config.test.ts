import { describe, it, expect } from "vitest";
import { parseKdl } from "../src/config/kdl.js";
import { mapConfig, loadConfig, DEFAULT_CONFIG } from "../src/config/index.js";

const SPEC_SAMPLE = `
// operator configuration
provider "glm" {
    command "glm"
    args "-p" "--output-format" "json"
    timeout-ms 600000
}
provider "claude" {
    command "claude"
    args "-p" "--output-format" "json" "--max-turns" "30"
    timeout-ms 600000
}
defaults {
    primary "glm"
    fallback "claude"
    max-concurrent 1
    delay-between-phases-ms 5000
}
`;

describe("loadConfig explicit path", () => {
  it("throws when ERRLOOKUP_CONFIG points at a missing file (no silent default)", () => {
    process.env.ERRLOOKUP_CONFIG = "does/not/exist.kdl";
    try {
      expect(() => loadConfig()).toThrow(/config not found/);
    } finally {
      delete process.env.ERRLOOKUP_CONFIG;
    }
  });

  it("throws when an explicit configPath argument is missing", () => {
    expect(() => loadConfig("/nonexistent/errlookup.kdl")).toThrow(/config not found/);
  });
});

describe("kdl parser", () => {
  it("parses the spec sample config", () => {
    const doc = parseKdl(SPEC_SAMPLE);
    expect(doc.nodes.map((n) => n.name)).toEqual(["provider", "provider", "defaults"]);
    const glm = doc.nodes[0]!;
    expect(glm.values).toEqual(["glm"]);
    expect(glm.children.map((c) => c.name)).toEqual(["command", "args", "timeout-ms"]);
    expect(glm.children[1]!.values).toEqual(["-p", "--output-format", "json"]);
    expect(glm.children[2]!.values).toEqual([600000]);
  });

  it("handles block + line comments", () => {
    const src = `
      /* block
         comment */
      provider "x" { // trailing
          command "x" // inline
      }
    `;
    const doc = parseKdl(src);
    expect(doc.nodes[0]!.name).toBe("provider");
    expect(doc.nodes[0]!.values[0]).toBe("x");
  });

  it("coerces booleans and numbers", () => {
    const doc = parseKdl('node "str" 42 true false');
    expect(doc.nodes[0]!.values).toEqual(["str", 42, true, false]);
  });
});

describe("config mapping", () => {
  it("maps the spec sample to typed config", () => {
    const cfg = mapConfig(parseKdl(SPEC_SAMPLE));
    expect(Object.keys(cfg.providers).sort()).toEqual(["claude", "glm"]);
    expect(cfg.providers.glm).toEqual({
      command: "glm",
      args: ["-p", "--output-format", "json"],
      timeoutMs: 600_000,
      promptMode: "stdin",
      type: "spawn",
      idleTimeoutMs: 180_000,
      model: null,
      modelOptions: null,
      promptDirective: null,
      baseUrl: null,
    });
    expect(cfg.providers.claude.args).toContain("--max-turns");
    expect(cfg.defaults).toEqual({
      primary: "glm",
      fallback: "claude",
      maxConcurrent: 1,
      batchConcurrency: 1,
      providerMaxConcurrent: 0,
      analysisBatchSize: 20,
      sourceWindow: 12,
      maxRuntimeMinutes: 240,
      callFacts: false,
      skipPeak: false,
      peakWindows: [{ startUtcHour: 6, endUtcHour: 10, weekdaysOnly: true }],
      delayBetweenPhasesMs: 5_000,
      rescanShare: 0.25,
      backfillAfterDays: 30,
      backfillBatch: 50,
    });
  });

  it("reads the peak windows a provider declares, and rejects a malformed one", () => {
    const cfg = mapConfig(parseKdl('defaults {\n  skip-peak true\n  peak-hours-utc "1-4" "6-10"\n}'));
    expect(cfg.defaults.peakWindows).toEqual([
      { startUtcHour: 1, endUtcHour: 4, weekdaysOnly: true },
      { startUtcHour: 6, endUtcHour: 10, weekdaysOnly: true },
    ]);
    expect(() => mapConfig(parseKdl('defaults {\n  peak-hours-utc "10-6"\n}'))).toThrow(/peak-hours-utc/);
  });

  it("maps the concurrency knobs and rejects non-positive values", () => {
    const cfg = mapConfig(
      parseKdl(
        [
          'provider "glm" { command "glm" }',
          "defaults {",
          '  primary "glm"',
          "  max-concurrent 3",
          "  batch-concurrency 6",
          "  analysis-batch-size 25",
          "}",
        ].join("\n")
      )
    );
    expect(cfg.defaults.maxConcurrent).toBe(3);
    expect(cfg.defaults.batchConcurrency).toBe(6);
    expect(cfg.defaults.analysisBatchSize).toBe(25);
    expect(cfg.defaults.providerMaxConcurrent).toBe(0); // absent → no gate

    // A zero/negative knob would stall the pool or produce empty batches —
    // fall back to the safe default rather than honouring it.
    const bad = mapConfig(
      parseKdl(
        ['provider "glm" { command "glm" }', "defaults {", "  batch-concurrency 0", "  analysis-batch-size -5", "}"].join("\n")
      )
    );
    expect(bad.defaults.batchConcurrency).toBe(1);
    expect(bad.defaults.analysisBatchSize).toBe(20);
  });
});

describe("loadConfig", () => {
  it("returns DEFAULT_CONFIG when no config file exists in cwd candidates", () => {
    // no explicit path, no ERRLOOKUP_CONFIG: falls back to defaults only when
    // none of the conventional locations exist (vitest cwd is packages/pipeline)
    delete process.env.ERRLOOKUP_CONFIG;
    const cfg = loadConfig();
    // Asserted on the resolved primary rather than a provider name, and
    // without a `??` default: the previous form ("claude" or else "claude")
    // passed whether or not the provider it named still existed.
    expect(cfg.providers[cfg.defaults.primary]).toBeDefined();
    // A bare run must pin its model. The `claude` default it replaced pinned
    // none, so its results depended on the CLI's default and the developer's
    // own settings, and could not be reproduced.
    expect(cfg.providers[cfg.defaults.primary]!.model).toBeTruthy();
    expect(cfg.defaults.maxConcurrent).toBeGreaterThanOrEqual(1);
    // The proxy is configured but never on by default: one that is routed to
    // and not running fails every call.
    expect(cfg.proxy.enabled).toBe(false);
  });
});

describe("curate routing", () => {
  it("routes taxonomy curation separately from review", () => {
    const cfg = mapConfig(
      parseKdl(
        [
          'provider "bulk" { command "bulk" }',
          'provider "strong" { command "strong" }',
          'defaults { primary "bulk" }',
          "phase-providers {",
          '  review "bulk"',
          '  curate "strong"',
          "}",
        ].join("\n")
      )
    );
    expect(cfg.phaseProviders).toEqual({ review: "bulk", curate: "strong" });
  });

  it("parses the production config's curate route", () => {
    const cfg = loadConfig(new URL("../../../configs/blitz-glm-k3.kdl", import.meta.url).pathname);
    expect(cfg.phaseProviders?.curate).toBe("glm53");
    expect(cfg.providers.glm53).toBeDefined();
  });
});

// The restart configs (docs/RESTART-PLAN.md) have never run, so this is the
// only thing that reads them before a session spends quota on a mistake.
describe("restart configs", () => {
  const FILES = ["restart-go-glm", "restart-go-deepseek", "restart-go-qwen", "restart-clinepass"];
  const load = (name: string) => loadConfig(new URL(`../../../configs/${name}.kdl`, import.meta.url).pathname);
  const providerId = (model: string | null) => (model ?? "").split("/")[0];

  it.each(FILES)("%s routes every role to a provider it declares", (name) => {
    const cfg = load(name);
    const routed = [
      cfg.defaults.primary,
      ...Object.values(cfg.phaseProviders ?? {}),
      ...Object.values(cfg.phaseFallbacks ?? {}),
    ];
    for (const r of routed) expect(cfg.providers[r], `${name}: "${r}"`).toBeDefined();
    for (const p of Object.values(cfg.providers)) {
      expect(p.type).toBe("acp");
      expect(["opencode-go", "cline-pass"]).toContain(providerId(p.model));
    }
  });

  it.each(FILES)("%s keeps the verify fallback off the bulk account", (name) => {
    // A fallback on the primary's account shares its spent window.
    const cfg = load(name);
    const bulk = providerId(cfg.providers[cfg.defaults.primary]!.model);
    const fallback = providerId(cfg.providers[cfg.phaseFallbacks!.verify!]!.model);
    expect(fallback).not.toBe(bulk);
  });

  it.each(FILES)("%s never reviews with Qwen, and never points a proxy at z.ai", (name) => {
    const cfg = load(name);
    // Qwen3.8 Flash rewrote a record it had diagnosed as unfixable: review
    // patches land on live pages (model-comparison-2026-09-10-opencode-go.md).
    expect(cfg.providers[cfg.phaseProviders!.review!]!.model).toBe("cline-pass/cline-pass/glm-5.3-flash");
    // The proxy default upstream is z.ai's; a restart config that inherited it
    // would send another vendor's credentialed requests there once enabled.
    expect(cfg.proxy.enabled).toBe(false);
    expect(cfg.proxy.upstream).not.toContain("z.ai");
    const bulk = providerId(cfg.providers[cfg.defaults.primary]!.model);
    expect(cfg.proxy.providerIds).toEqual([bulk]);
  });

  it("waits out both DeepSeek peak windows, and none for the models priced flat", () => {
    expect(load("restart-go-deepseek").defaults.skipPeak).toBe(true);
    expect(load("restart-go-deepseek").defaults.peakWindows.map((w) => `${w.startUtcHour}-${w.endUtcHour}`)).toEqual([
      "1-4",
      "6-10",
    ]);
    for (const name of ["restart-go-glm", "restart-go-qwen", "restart-clinepass"]) {
      expect(load(name).defaults.skipPeak).toBe(false);
    }
  });
});
