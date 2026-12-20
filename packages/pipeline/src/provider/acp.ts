import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync, mkdirSync, appendFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { basename, join } from "node:path";
import type { LlmProvider, InvokeOptions, ProviderResult } from "./types.js";
import { extractJson } from "./json.js";
import type { ProviderConfig } from "../config/index.js";

interface PendingRequest {
  resolve: (v: unknown) => void;
  reject: (e: Error) => void;
}

interface JsonRpcMessage {
  jsonrpc?: string;
  id?: number | string;
  method?: string;
  params?: Record<string, unknown>;
  result?: unknown;
  error?: { code?: number; message?: string };
}

/**
 * Provider speaking ACP (Agent Client Protocol, JSON-RPC over stdio) to an agent
 * CLI such as `opencode acp`. One process + one session per invocation: the
 * session cwd is the cloned repo, the model is pinned via OPENCODE_CONFIG_CONTENT,
 * and tool permission requests are auto-allowed (the agent must read the repo and
 * write the output file). The agent's text chunks are collected as `raw`.
 */
/**
 * Tools the agent may use, and nothing else. opencode puts its whole toolset's
 * schemas in the system prompt of every request, and that is most of what a
 * call costs before our prompt is read at all: measured against
 * kimi-for-coding/k3, a five-word prompt costs 13.1k context tokens with the
 * default toolset and 8.9k with just these two — 4.2k saved on every call of
 * every phase, for tools no phase uses.
 *
 * The two that stay are load-bearing: `write` delivers the JSON to the output
 * file (see provider/run.ts), and `read` is the fallback the discovery and
 * analysis prompts offer when an embedded source region is not enough.
 */
/**
 * NO `edit` or `patch` keys, deliberately: opencode collapses write/edit/patch
 * into ONE "edit" permission class, iterating the tools map in insertion order
 * with last-entry-wins (config.ts: `if (tool === "write" || "edit" || "patch")
 * perms.edit = action`). The old map's `patch: false` came after `write: true`
 * and flipped the class to deny — the write tool vanished and every phase
 * failed with "agent did not write <file>" (the 2026-08-26 isolation
 * incident). `write: true` must be the only edit-class entry; the edit tool
 * riding along enabled is harmless in a scratch clone.
 */
const PIPELINE_TOOLS = {
  bash: false,
  write: true,
  read: true,
  grep: false,
  glob: false,
  list: false,
  todowrite: false,
  todoread: false,
  webfetch: false,
  task: false,
} as const;

/**
 * Tool policy actually sent, with an override hook for measurement:
 * ERRLOOKUP_ACP_TOOLS='{"read":false}' merges over the defaults. Step count is
 * what a policy really controls — a call that reads three files pays for the
 * whole context four times — so being able to A/B a policy without editing
 * code is worth the four lines.
 */
function toolPolicy(): Record<string, boolean> {
  // Named denies only — NO "*" wildcard. Probed against opencode 2026-08-26:
  // {"*":false, ..., write:true} leaves the agent with read+lci but WITHOUT
  // write (the exact key did not win over the glob), which silently breaks
  // the output-file handoff of every phase. Unknown-tool exposure is instead
  // closed by the XDG isolation: with no user config there is no MCP registry
  // to inherit tools from, and lci's tools (lci_*) are wanted.
  const base: Record<string, boolean> = { ...PIPELINE_TOOLS };
  const raw = process.env.ERRLOOKUP_ACP_TOOLS;
  if (!raw) return base;
  try {
    return { ...base, ...(JSON.parse(raw) as Record<string, boolean>) };
  } catch {
    return base;
  }
}

/**
 * Extraction calls run against a config vacuum, not the developer's setup.
 * The user-level opencode.json (slop-mcp → worktrack and every other system
 * MCP), global skills, plugins, and instructions all merge UNDER
 * OPENCODE_CONFIG_CONTENT — pointing XDG_CONFIG_HOME at an empty directory
 * makes the content the whole configuration. lci is re-added explicitly as
 * the one MCP the extraction flow wants.
 *
 * This is the only path — the legacy developer-config merge is gone. The
 * 2026-08-26 "isolation strips write" incident was never isolation's fault
 * (the PIPELINE_TOOLS map's patch:false flipped opencode's collapsed
 * edit-permission class — see the note on PIPELINE_TOOLS), and the 2026-08-27
 * three-repo comparison exonerated it: the un-isolated control did worse on
 * the same inputs (docs/isolation-comparison-2026-08-27.md).
 */
/**
 * One FIXED path, not per-pid: opencode installs its own runtime deps into
 * $XDG_CONFIG_HOME/opencode/node_modules and npm caches into $HOME/.npm —
 * ~160MB it re-downloaded on every drain start while this was keyed by pid,
 * and each killed drain stranded its copy in /tmp (found 2026-08-29). The dir
 * holds only what opencode itself writes — never user config, skills, or MCP
 * registrations — so reusing it across processes keeps the isolation intact
 * while the install survives.
 */
let isolatedHome: string | null = null;
function isolatedConfigHome(): string {
  if (!isolatedHome) {
    isolatedHome = join(tmpdir(), "errlookup-acp-home");
    mkdirSync(join(isolatedHome, "opencode"), { recursive: true });
  }
  return isolatedHome;
}


/**
 * The opencode config this invocation runs under, delivered through
 * OPENCODE_CONFIG_CONTENT so nothing on disk is consulted.
 *
 * Pure and exported because the provider block is the one part with a merge
 * rule that can silently do the wrong thing: two different "options" live
 * under one provider id — the SDK constructor's (`baseURL`, which decides
 * where calls go) and the per-model call options (reasoning effort, thinking
 * toggles). They must land in ONE block, because a second block for the same
 * id replaces the first rather than extending it. A run that lost its
 * reasoning-effort pin to a baseURL override would look healthy and quietly
 * produce the low-effort compliance failures the pin exists to prevent.
 */
export function opencodeConfig(cfg: ProviderConfig): Record<string, unknown> {
  // model is "providerId/modelId"; the first "/" splits them, and the model id
  // itself may contain further slashes.
  const slash = cfg.model?.indexOf("/") ?? -1;
  const providerId = slash > 0 ? cfg.model!.slice(0, slash) : "";
  const modelId = slash > 0 ? cfg.model!.slice(slash + 1) : "";

  const providerBlock: Record<string, unknown> = {};
  if (cfg.baseUrl) providerBlock.options = { baseURL: cfg.baseUrl };
  if (modelId && cfg.modelOptions) {
    providerBlock.models = { [modelId]: { options: cfg.modelOptions } };
  }

  return {
    ...(cfg.model ? { model: cfg.model } : {}),
    ...(providerId && Object.keys(providerBlock).length > 0
      ? { provider: { [providerId]: providerBlock } }
      : {}),
    // No revert snapshots: opencode git-snapshots the session's worktree into
    // $XDG_DATA_HOME/opencode/snapshot per prompt — wasted IO on a scratch
    // clone that is deleted after the call, and 2.6GB of dead objects had
    // accumulated on beagle-ab by 2026-08-31.
    snapshot: false,
    // The one MCP the extraction flow keeps: lci code search over the clone.
    mcp: { lci: { type: "local", command: ["lci", "mcp"], enabled: true } },
    agent: { build: { tools: toolPolicy() } },
  };
}

/**
 * True when the agent is Google's Antigravity CLI (`agy acp`) rather than
 * opencode. agy keeps its Google sign-in in the OS keyring and ~/.gemini, so
 * none of the opencode isolation below applies (a redirected HOME signs it
 * out), and it takes the model per session through ACP `session/set_model`
 * instead of OPENCODE_CONFIG_CONTENT. Keep its user customizations out with
 * `--include-default-customizations=false` in the provider's args.
 */
export function isAntigravity(cfg: ProviderConfig): boolean {
  return basename(cfg.command) === "agy";
}

/**
 * One line per call to $ERRLOOKUP_USAGE_LOG (JSONL), when set: the tokens the
 * agent reported for the turn and, from opencode, the metered dollars. The
 * pipeline otherwise keeps no token log, which is why cost per record has
 * only ever been estimated.
 */
function logUsage(entry: Record<string, unknown>): void {
  const path = process.env.ERRLOOKUP_USAGE_LOG;
  if (!path) return;
  try {
    appendFileSync(path, JSON.stringify({ ts: new Date().toISOString(), ...entry }) + "\n");
  } catch {
    /* accounting must never fail a call */
  }
}

export class AcpProvider implements LlmProvider {
  constructor(readonly name: string, private readonly cfg: ProviderConfig) {}

  async invoke(prompt: string, opts: InvokeOptions): Promise<ProviderResult> {
    const timeoutMs = opts.timeoutMs ?? this.cfg.timeoutMs;
    const env: NodeJS.ProcessEnv = { ...process.env };
    const agy = isAntigravity(this.cfg);
    if (!agy) {
    // Empty config home: the user's opencode.json (and its MCP registry),
    // global skills, and instructions never reach the extraction agent.
    // Auth is untouched — it lives under XDG_DATA_HOME.
    env.XDG_CONFIG_HOME = isolatedConfigHome();
    // XDG_CONFIG_HOME alone is not the whole vacuum: opencode also scans
    // dot-directories under HOME itself — every 2026-08-27 eval agent loaded
    // the developer's ~/.claude/skills and ~/.agents/skills ("duplicate skill
    // name" warnings in opencode's log). Redirect HOME to the same empty dir,
    // and pin the other XDG roots to their real defaults first so auth
    // (XDG_DATA_HOME), the model catalog cache (XDG_CACHE_HOME), and state
    // keep resolving to the developer's locations.
    const realHome = env.HOME ?? homedir();
    env.XDG_DATA_HOME = env.XDG_DATA_HOME ?? join(realHome, ".local", "share");
    env.XDG_CACHE_HOME = env.XDG_CACHE_HOME ?? join(realHome, ".cache");
    env.XDG_STATE_HOME = env.XDG_STATE_HOME ?? join(realHome, ".local", "state");
    env.HOME = isolatedConfigHome();
    // Session history goes nowhere: opencode persists every session's
    // messages/parts/events into $XDG_DATA_HOME/opencode/opencode.db, and at
    // production drain rates that DB grew ~1GB/day (34GB found on beagle-ab
    // 2026-08-31, 4-5k sessions/day, 99.8% of 6.78M event rows from these
    // calls). Nothing ever reads those rows — the provider collects the
    // transcript in-process (agentText + salvage) and errors carry the stderr
    // tail — so an in-memory DB is retention-by-construction: one process per
    // invocation, state dies with it. ERRLOOKUP_ACP_DB overrides with a file
    // path when a debugging run wants inspectable transcripts.
    env.OPENCODE_DB = process.env.ERRLOOKUP_ACP_DB ?? ":memory:";
    env.OPENCODE_CONFIG_CONTENT = JSON.stringify(opencodeConfig(this.cfg));
    }

    let child: ChildProcess;
    try {
      child = spawn(this.cfg.command, this.cfg.args, {
        cwd: opts.cwd,
        env,
        detached: true,
        stdio: ["pipe", "pipe", "pipe"],
      });
    } catch (e) {
      return { ok: false, kind: "spawn", error: `failed to spawn ${this.cfg.command}: ${(e as Error).message}` };
    }
    const kill = () => {
      try {
        if (child.pid) process.kill(-child.pid, "SIGKILL");
      } catch {
        try {
          child.kill("SIGKILL");
        } catch {
          /* already gone */
        }
      }
    };

    let stderrTail = "";
    child.stderr?.on("data", (d) => {
      stderrTail = (stderrTail + d.toString()).slice(-500);
    });

    let nextId = 0;
    const pending = new Map<number | string, PendingRequest>();
    const send = (msg: object) => {
      child.stdin?.write(JSON.stringify(msg) + "\n");
    };
    const request = (method: string, params: unknown): Promise<unknown> =>
      new Promise((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { resolve, reject });
        send({ jsonrpc: "2.0", id, method, params });
      });

    // Idle watchdog: a working agent streams session/update events (text
    // chunks, thoughts, tool calls) continuously, so protocol silence is the
    // stall signal. The wall-clock timer below stays as the hard ceiling, but
    // sized for a stall it killed genuinely active calls — tensorflow-scale
    // verify batches died at 600s mid-stream, their records going unpatched.
    const idleMs = this.cfg.idleTimeoutMs;
    let killReason: string | null = null;
    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    const abort = (reason: string) => {
      killReason = reason;
      const err = new Error(reason);
      for (const p of pending.values()) p.reject(err);
      pending.clear();
      kill();
    };
    const armIdle = () => {
      if (idleMs <= 0) return;
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => abort(`no ACP activity for ${idleMs}ms`), idleMs);
    };

    let agentText = "";
    let costUsd: number | null = null;
    let buffer = "";
    child.stdout?.on("data", (d) => {
      buffer += d.toString();
      let nl: number;
      while ((nl = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line) continue;
        let msg: JsonRpcMessage;
        try {
          msg = JSON.parse(line) as JsonRpcMessage;
        } catch {
          continue; // non-protocol noise on stdout
        }
        armIdle(); // any protocol message proves the agent is alive
        if (msg.id != null && msg.method === undefined) {
          // response to one of our requests
          const p = pending.get(msg.id);
          if (p) {
            pending.delete(msg.id);
            if (msg.error) p.reject(new Error(msg.error.message ?? JSON.stringify(msg.error)));
            else p.resolve(msg.result);
          }
        } else if (msg.method === "session/update") {
          const u = (msg.params?.update ?? {}) as {
            sessionUpdate?: string;
            content?: { type?: string; text?: string };
          };
          if (u.sessionUpdate === "agent_message_chunk" && u.content?.type === "text") {
            agentText += u.content.text ?? "";
          } else if (u.sessionUpdate === "usage_update") {
            // opencode reports the session's running cost; keep the latest.
            const amount = (u as { cost?: { amount?: number } }).cost?.amount;
            if (typeof amount === "number") costUsd = amount;
          }
        } else if (msg.method === "session/request_permission" && msg.id != null) {
          // Unattended run: allow tool use (read repo, write output file).
          const options = (msg.params?.options ?? []) as { optionId?: string; kind?: string }[];
          const allow = options.find((o) => o.kind?.startsWith("allow")) ?? options[0];
          send({ jsonrpc: "2.0", id: msg.id, result: { outcome: { outcome: "selected", optionId: allow?.optionId } } });
        } else if (msg.id != null) {
          // Unknown agent→client request; answer neutrally so the session proceeds.
          send({ jsonrpc: "2.0", id: msg.id, result: {} });
        }
      }
    });

    const exited = new Promise<void>((resolve) => {
      child.once("exit", () => resolve());
      child.once("error", () => resolve());
    });

    const timer = setTimeout(() => abort(`exceeded ${timeoutMs}ms hard ceiling`), timeoutMs);
    armIdle();

    try {
      await request("initialize", { protocolVersion: 1, clientCapabilities: {} });
      const sess = (await request("session/new", { cwd: opts.cwd, mcpServers: [] })) as { sessionId?: string };
      if (!sess?.sessionId) throw new Error("session/new returned no sessionId");
      if (agy && this.cfg.model) {
        await request("session/set_model", { sessionId: sess.sessionId, modelId: this.cfg.model });
      }
      const started = Date.now();
      const res = (await request("session/prompt", {
        sessionId: sess.sessionId,
        prompt: [{ type: "text", text: prompt }],
      })) as { usage?: Record<string, unknown> } | undefined;
      logUsage({
        provider: this.name,
        model: this.cfg.model,
        ms: Date.now() - started,
        usage: res?.usage ?? null,
        costUsd,
      });
    } catch (e) {
      clearTimeout(timer);
      if (idleTimer) clearTimeout(idleTimer);
      kill();
      await exited;
      if (killReason) {
        return { ok: false, kind: "timeout", error: `${this.name} ${killReason} (killed ACP process group)` };
      }
      return { ok: false, kind: "spawn", error: `${this.name} ACP failure: ${(e as Error).message}; stderr: ${stderrTail}` };
    }

    clearTimeout(timer);
    if (idleTimer) clearTimeout(idleTimer);
    kill();
    await exited;

    if (opts.outputFile) {
      if (!existsSync(opts.outputFile)) {
        // Some models stream the complete JSON as chat text instead of
        // calling the write tool (glm-5.3-flash, 2026-08-27 — a whole batch
        // lost with its answer sitting in the transcript). The answer is the
        // same either way; only the delivery channel differs, so salvage from
        // the stream before declaring the call empty.
        const salvaged = extractJson(agentText);
        if (salvaged.ok) return salvaged;
        return {
          ok: false,
          kind: "empty",
          error: `${this.name}: agent did not write ${opts.outputFile}; last text: ${agentText.slice(-200)}`,
        };
      }
      return extractJson(readFileSync(opts.outputFile, "utf8"));
    }
    return extractJson(agentText);
  }
}
