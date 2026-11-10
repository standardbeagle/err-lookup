import { readFileSync, existsSync } from "node:fs";
import { GLM_PEAK, parsePeakWindow, type PeakWindow } from "../util/peak.js";
import { resolve } from "node:path";
import { parseKdl, type KdlDocument, type KdlNode } from "./kdl.js";

export interface ProviderConfig {
  command: string;
  args: string[];
  timeoutMs: number;
  /** How the prompt is delivered: piped to stdin (default) or appended as a final arg. */
  promptMode: "stdin" | "arg";
  /** Invocation protocol: plain subprocess (default) or ACP (JSON-RPC over stdio, e.g. `opencode acp`). */
  type: "spawn" | "acp";
  /**
   * ACP only: kill a call when no protocol event arrives for this long. The
   * agent streams events (chunks, tool calls, thoughts) the whole time it is
   * working, so silence — not wall clock — is the stall signal; `timeoutMs`
   * stays as the hard ceiling behind it. 0 disables idle detection.
   */
  idleTimeoutMs: number;
  /** Model override for ACP providers (opencode `provider/model` id), pinned via OPENCODE_CONFIG_CONTENT. */
  model: string | null;
  /**
   * ACP only: opencode per-model `options` for the pinned model (e.g.
   * {"reasoningEffort":"low"} or a thinking toggle), merged into
   * OPENCODE_CONFIG_CONTENT under provider.<id>.models.<model>.options.
   * KDL: `model-options` with one JSON-string value — passthrough, so a new
   * provider knob needs no code change.
   */
  modelOptions: Record<string, unknown> | null;
  /**
   * Replaces the DIRECT_MODE prompt opener for calls routed to this provider.
   * The stock opener ("work with minimal thinking…") is tuned for models whose
   * reasoning is pinned off; a model run at a real effort level wants its own
   * working style stated instead. KDL: `prompt-directive` with one string
   * value; null keeps the stock opener.
   */
  promptDirective: string | null;
  /**
   * ACP only: overrides the model provider's API endpoint, injected into
   * OPENCODE_CONFIG_CONTENT as provider.<id>.options.baseURL. Normally left
   * null and filled in by buildProviders when the recording proxy is on;
   * KDL `base-url` sets it directly for a one-off run against another host.
   */
  baseUrl: string | null;
}

/**
 * The recording proxy (src/proxy). Off unless a `proxy` node says otherwise,
 * because a proxy that is configured but not running breaks every call.
 */
export interface ProxyConfig {
  /**
   * ERRLOOKUP_PROXY_ENABLED=1 forces this on for one run. It exists so the
   * proxy can be measured under a real drain without editing the config the
   * systemd timer reads — a scheduled drain firing mid-experiment would
   * otherwise pick up the routing change and take the risk with it.
   */
  enabled: boolean;
  host: string;
  port: number;
  /** Real API endpoint, path prefix included. */
  upstream: string;
  /**
   * opencode provider ids routed through it (the part of a model id before
   * the first "/"). A provider not listed keeps talking to its own endpoint,
   * so one proxy per upstream is enough.
   */
  providerIds: string[];
  maxBodyBytes: number;
  maxConnections: number;
  /** Where the limit snapshot is published; empty uses the tmpdir default. */
  snapshotPath: string;
}

/**
 * The roles a provider can be routed to with `phase-providers` and
 * `phase-fallbacks`. One list, so a new role is added in one place and the
 * parser, the config type and runProvider cannot disagree about it.
 */
export const PROVIDER_PHASES = [
  "scope",
  "discovery",
  "enrichment",
  "defense",
  "verify",
  "verify-escalate",
  "review",
  // Taxonomy curation: the one judgment made over the whole family list at
  // once. Rare and consequential, so it is worth routing to the strongest
  // model even where review runs cheap.
  "curate",
] as const;
export type ProviderPhase = (typeof PROVIDER_PHASES)[number];

export interface ErrlookupConfig {
  providers: Record<string, ProviderConfig>;
  defaults: {
    primary: string;
    fallback: string | undefined;
    /** Repos analyzed concurrently in a `batch` run. */
    maxConcurrent: number;
    /** LLM calls in flight within one phase of one repo. */
    batchConcurrency: number;
    /**
     * Hard ceiling on concurrent provider calls process-wide, matching the
     * account's rate limit. 0 disables the gate. Set this and the two knobs
     * above may over-subscribe safely.
     */
    providerMaxConcurrent: number;
    /** Errors per enrichment/defense call. */
    analysisBatchSize: number;
    /** Lines of source either side of an error in the analysis prompt. */
    sourceWindow: number;
    /**
     * Minutes a drain claims new repos for before it stops and exits, so the
     * supervisor can start one on freshly deployed code. In-flight repos
     * still finish. 0 = run until the queue empties, however long that takes.
     */
    maxRuntimeMinutes: number;
    /**
     * Attach the enclosing function and its callers, read from lci's symbol
     * index, to each error in the analysis prompt. Costs no provider tokens to
     * produce; costs roughly a fifth of a source window to send.
     */
    callFacts: boolean;
    /** Pause between repos during the provider's peak-price window. */
    skipPeak: boolean;
    /**
     * The peak-price windows `skip-peak` waits out, UTC, Monday to Friday.
     * z.ai's GLM plan has one (06-10); DeepSeek V4.1 Flash on OpenCode Go and
     * ClinePass is metered at twice the rate in two (01-04 and 06-10).
     */
    peakWindows: PeakWindow[];
    delayBetweenPhasesMs: number;
    /**
     * Share of analysis starts the drain gives to rescans of already-published
     * repos while never-analyzed repos are still queued (0 = import first,
     * 1 = rescans first). Balances growing the index against keeping it fresh.
     */
    rescanShare: number;
    /**
     * Recrawl schedule. Once no never-analyzed repo is left queued, the drain
     * tops the queue up with published repos whose last analysis is older
     * than `backfillAfterDays`, oldest first, at most `backfillBatch` per
     * drain. 0 days or 0 batch disables it.
     */
    backfillAfterDays: number;
    backfillBatch: number;
  };
  /**
   * Per-phase provider overrides (model routing): cheap models for bulk
   * phases, a stronger model for verify. Falls back to defaults.primary.
   */
  phaseProviders?: Partial<Record<ProviderPhase, string>>;
  /**
   * Per-phase fallback overrides, tried before defaults.fallback. Exists so
   * verify can degrade k3 → glm53 (slower, still verified) when k3's billing
   * cycle is spent, without giving the bulk phases a fallback they don't want.
   */
  phaseFallbacks?: Partial<Record<ProviderPhase, string>>;
  proxy: ProxyConfig;
}

export const DEFAULT_PROXY: ProxyConfig = {
  enabled: false,
  host: "127.0.0.1",
  port: 8919,
  upstream: "https://api.z.ai/api/coding/paas/v4",
  providerIds: ["zai-coding-plan"],
  maxBodyBytes: 32 * 1024 * 1024,
  maxConnections: 64,
  snapshotPath: "",
};

/**
 * The bare-run default. It pins a model on purpose: the previous default
 * shelled out to `claude` with `model: null`, so a run with no
 * ERRLOOKUP_CONFIG used whatever that CLI happened to default to plus the
 * developer's own ~/.claude settings — a result nobody could reproduce, on a
 * provider no production path has routed to since 2026-08-28. Production
 * routing lives in configs/blitz-glm-k3.kdl; this only has to be honest about
 * what it runs.
 */
export const DEFAULT_CONFIG: ErrlookupConfig = {
  providers: {
    opencode: {
      command: "opencode",
      args: ["acp", "--pure"],
      timeoutMs: 600_000,
      promptMode: "stdin",
      type: "acp",
      idleTimeoutMs: 180_000,
      model: "zai-coding-plan/glm-5.3-flash",
      modelOptions: null,
      promptDirective: null,
      baseUrl: null,
    },
  },
  defaults: {
    primary: "opencode",
    fallback: undefined,
    maxConcurrent: 1,
    batchConcurrency: 1,
    providerMaxConcurrent: 0,
    analysisBatchSize: 20,
    sourceWindow: 12,
    maxRuntimeMinutes: 240,
    callFacts: false,
    skipPeak: false,
    peakWindows: [GLM_PEAK],
    delayBetweenPhasesMs: 5_000,
    rescanShare: 0.25,
    backfillAfterDays: 30,
    backfillBatch: 50,
  },
  proxy: structuredClone(DEFAULT_PROXY),
};

/** Clamp a concurrency knob to a sane positive integer. */
function asConcurrency(v: unknown, fallback: number): number {
  const n = typeof v === "number" && Number.isFinite(v) ? Math.floor(v) : fallback;
  return n >= 1 ? n : fallback;
}

/** `model-options` carries raw JSON; malformed JSON must fail the load, not
 *  silently run the whole corpus with the pin missing. */
function parseModelOptions(providerName: string, v: unknown): Record<string, unknown> | null {
  if (v == null) return null;
  if (typeof v !== "string") throw new Error(`provider "${providerName}": model-options must be a JSON string`);
  try {
    const parsed = JSON.parse(v) as unknown;
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
    return parsed as Record<string, unknown>;
  } catch (e) {
    throw new Error(`provider "${providerName}": model-options is not valid JSON object: ${(e as Error).message}`);
  }
}

function childByName(node: KdlNode, name: string): KdlNode | undefined {
  return node.children.find((c) => c.name === name);
}

function asString(v: unknown, fallback: string): string {
  return typeof v === "string" ? v : fallback;
}
function asNumber(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

function parsePeakWindows(values: unknown[] | undefined): PeakWindow[] {
  if (!values || values.length === 0) return [GLM_PEAK];
  return values.map((v) => {
    const w = parsePeakWindow(asString(v, ""));
    if (!w) throw new Error(`peak-hours-utc: "${String(v)}" is not a "START-END" UTC hour range such as "6-10"`);
    return w;
  });
}

/** Map a parsed KDL document into the typed ErrlookupConfig. */
export function mapConfig(doc: KdlDocument): ErrlookupConfig {
  const cfg: ErrlookupConfig = structuredClone(DEFAULT_CONFIG);
  cfg.providers = {};

  for (const node of doc.nodes) {
    if (node.name === "provider") {
      const providerName = asString(node.values[0], "");
      if (!providerName) continue;
      cfg.providers[providerName] = {
        command: asString(childByName(node, "command")?.values[0], providerName),
        args: (childByName(node, "args")?.values ?? []).map((v) => asString(v, "")),
        timeoutMs: asNumber(childByName(node, "timeout-ms")?.values[0], 600_000),
        promptMode:
          asString(childByName(node, "prompt-mode")?.values[0], "stdin") === "arg"
            ? "arg"
            : "stdin",
        type: asString(childByName(node, "type")?.values[0], "spawn") === "acp" ? "acp" : "spawn",
        // 0 is meaningful (idle detection off), so no positive-clamp.
        idleTimeoutMs: Math.max(0, asNumber(childByName(node, "idle-timeout-ms")?.values[0], 180_000)),
        model: childByName(node, "model")?.values[0] != null
          ? asString(childByName(node, "model")?.values[0], "")
          : null,
        modelOptions: parseModelOptions(providerName, childByName(node, "model-options")?.values[0]),
        promptDirective: childByName(node, "prompt-directive")?.values[0] != null
          ? asString(childByName(node, "prompt-directive")?.values[0], "")
          : null,
        baseUrl: childByName(node, "base-url")?.values[0] != null
          ? asString(childByName(node, "base-url")?.values[0], "")
          : null,
      };
    } else if (node.name === "phase-providers") {
      cfg.phaseProviders = {};
      for (const phase of PROVIDER_PHASES) {
        const v = childByName(node, phase)?.values[0];
        if (typeof v === "string" && v) cfg.phaseProviders[phase] = v;
      }
    } else if (node.name === "phase-fallbacks") {
      cfg.phaseFallbacks = {};
      for (const phase of PROVIDER_PHASES) {
        const v = childByName(node, phase)?.values[0];
        if (typeof v === "string" && v) cfg.phaseFallbacks[phase] = v;
      }
    } else if (node.name === "proxy") {
      const providerIds = (childByName(node, "provider-ids")?.values ?? [])
        .map((v) => asString(v, ""))
        .filter(Boolean);
      cfg.proxy = {
        enabled: childByName(node, "enabled")?.values[0] !== false,
        host: asString(childByName(node, "host")?.values[0], DEFAULT_PROXY.host),
        port: asConcurrency(childByName(node, "port")?.values[0], DEFAULT_PROXY.port),
        upstream: asString(childByName(node, "upstream")?.values[0], DEFAULT_PROXY.upstream),
        providerIds: providerIds.length > 0 ? providerIds : [...DEFAULT_PROXY.providerIds],
        maxBodyBytes: asConcurrency(childByName(node, "max-body-bytes")?.values[0], DEFAULT_PROXY.maxBodyBytes),
        maxConnections: asConcurrency(childByName(node, "max-connections")?.values[0], DEFAULT_PROXY.maxConnections),
        snapshotPath: asString(childByName(node, "snapshot")?.values[0], ""),
      };
    } else if (node.name === "defaults") {
      cfg.defaults = {
        primary: asString(childByName(node, "primary")?.values[0], cfg.defaults.primary),
        fallback:
          childByName(node, "fallback")?.values[0] != null
            ? asString(childByName(node, "fallback")?.values[0], "")
            : undefined,
        maxConcurrent: asConcurrency(childByName(node, "max-concurrent")?.values[0], 1),
        batchConcurrency: asConcurrency(childByName(node, "batch-concurrency")?.values[0], 1),
        // 0 is meaningful here (no gate), so it bypasses the positive-clamp.
        providerMaxConcurrent: Math.max(0, Math.floor(asNumber(childByName(node, "provider-max-concurrent")?.values[0], 0))),
        analysisBatchSize: asConcurrency(childByName(node, "analysis-batch-size")?.values[0], 20),
        sourceWindow: asConcurrency(childByName(node, "source-window")?.values[0], 12),
        maxRuntimeMinutes: asNumber(childByName(node, "max-runtime-minutes")?.values[0], 240),
        callFacts: childByName(node, "call-facts")?.values[0] === true,
        skipPeak: childByName(node, "skip-peak")?.values[0] === true,
        peakWindows: parsePeakWindows(childByName(node, "peak-hours-utc")?.values),
        delayBetweenPhasesMs: asNumber(childByName(node, "delay-between-phases-ms")?.values[0], 5_000),
        rescanShare: Math.min(1, Math.max(0, asNumber(childByName(node, "rescan-share")?.values[0], 0.25))),
        backfillAfterDays: Math.max(0, asNumber(childByName(node, "backfill-after-days")?.values[0], 30)),
        backfillBatch: Math.max(0, Math.floor(asNumber(childByName(node, "backfill-batch")?.values[0], 50))),
      };
    }
  }

  if (Object.keys(cfg.providers).length === 0) cfg.providers = structuredClone(DEFAULT_CONFIG.providers);
  return cfg;
}

/**
 * Load errlookup.config.kdl (or .json) from `cwd` (or explicit path).
 * Returns DEFAULT_CONFIG if no file is present.
 */
/**
 * Per-run overrides for the two knobs an experiment needs to move.
 *
 * Both exist so a measurement can run without editing the config the systemd
 * timer reads: a scheduled drain firing mid-experiment would otherwise pick
 * up the change and carry it unattended. They are for measurement, not for
 * configuration — a setting worth keeping belongs in the KDL, where it is
 * reviewable and has a comment saying why.
 */
function withEnvOverrides(cfg: ErrlookupConfig): ErrlookupConfig {
  const flag = process.env.ERRLOOKUP_PROXY_ENABLED;
  if (flag === "1") cfg.proxy = { ...cfg.proxy, enabled: true };
  else if (flag === "0") cfg.proxy = { ...cfg.proxy, enabled: false };

  const gate = process.env.ERRLOOKUP_PROVIDER_MAX_CONCURRENT;
  if (gate !== undefined) {
    const n = Number.parseInt(gate, 10);
    // 0 is meaningful (no gate at all), so the floor is 0 rather than 1. A
    // value that is not a number is a typo in an experiment's launch line;
    // failing loudly beats running the whole window at the wrong setting and
    // reporting it as the intended one.
    if (!Number.isFinite(n) || n < 0) {
      throw new Error(`ERRLOOKUP_PROVIDER_MAX_CONCURRENT must be a non-negative integer, got "${gate}"`);
    }
    cfg.defaults = { ...cfg.defaults, providerMaxConcurrent: n };
  }
  return cfg;
}

export function loadConfig(configPath?: string): ErrlookupConfig {
  // An explicitly requested config (argument or env) must exist — silently
  // falling back to defaults would run the wrong provider on real budgets.
  const explicit = configPath ?? process.env.ERRLOOKUP_CONFIG;
  if (explicit) {
    const p = resolve(explicit);
    if (!existsSync(p)) throw new Error(`config not found: ${p} (from ${configPath ? "argument" : "ERRLOOKUP_CONFIG"})`);
    const src = readFileSync(p, "utf8");
    return withEnvOverrides(p.endsWith(".json") ? mergeWithDefaults(JSON.parse(src)) : mapConfig(parseKdl(src)));
  }

  const candidates = [
    resolve(process.cwd(), "errlookup.config.kdl"),
    resolve(process.cwd(), "errlookup.config.json"),
    resolve(process.cwd(), "packages", "pipeline", "errlookup.config.kdl"),
  ];

  const path = candidates.find((p) => existsSync(p));
  if (!path) return withEnvOverrides(structuredClone(DEFAULT_CONFIG));

  const src = readFileSync(path, "utf8");
  if (path.endsWith(".json")) {
    return withEnvOverrides(mergeWithDefaults(JSON.parse(src)));
  }
  return withEnvOverrides(mapConfig(parseKdl(src)));
}

function mergeWithDefaults(partial: Record<string, unknown>): ErrlookupConfig {
  const cfg = structuredClone(DEFAULT_CONFIG);
  if (partial.providers && typeof partial.providers === "object") {
    cfg.providers = partial.providers as Record<string, ProviderConfig>;
  }
  if (partial.defaults && typeof partial.defaults === "object") {
    cfg.defaults = { ...cfg.defaults, ...(partial.defaults as Partial<ErrlookupConfig["defaults"]>) };
  }
  if (partial.proxy && typeof partial.proxy === "object") {
    cfg.proxy = { ...cfg.proxy, ...(partial.proxy as Partial<ProxyConfig>) };
  }
  return cfg;
}
