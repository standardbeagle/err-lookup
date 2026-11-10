import type { Db } from "./db/client.js";
import type { ErrlookupConfig } from "./config/index.js";
import type { LlmProvider } from "./provider/types.js";
import type { PhaseName } from "@errlookup/schema";
import { analyzeRepo } from "./pipeline.js";
import { clearProviderUsageHold, providerUsageHold } from "./provider/run.js";
import { getRepo } from "./db/store.js";
import {
  seedQueue,
  reclaimRunningQueue,
  claimNextQueued,
  countQueuedNeverAnalyzed,
  enqueueBackfill,
  settleQueueItem,
  requeueInfraFailure,
  type ClaimPreference,
  queueByStatus,
  restrictQueueTo,
} from "./db/queue.js";
import { remoteHeadSha } from "./vcs/git.js";
import { msUntilOffPeakOf } from "./util/peak.js";
import { sleep } from "./util/watchdog.js";

export interface ScanOptions {
  db: Db;
  providers: Record<string, LlmProvider>;
  cfg: ErrlookupConfig;
  /** Corpus to seed into the queue. */
  corpus: string[];
  phases?: Partial<Record<PhaseName, boolean>>;
  force?: boolean;
  /** Seed the queue and return without draining (used when another scan holds the drain lock). */
  seedOnly?: boolean;
  /**
   * Work the corpus file and nothing else, in file order: queued rows outside
   * it are parked and the recrawl top-up is skipped. For sessions on a metered
   * account, where the list IS the budget (see restrictQueueTo).
   */
  only?: boolean;
  onLog?: (repo: string, msg: string) => void;
  /** Override clone/ls-remote URLs (tests: local fixture paths). */
  cloneUrlFor?: (repo: string) => string | undefined;
  /** Clock, so the runtime budget is testable without waiting it out. */
  now?: () => number;
}

/** How long a zero-error analysis suppresses re-scans (default 14 days). */
function zeroYieldRescanMs(): number {
  const days = Number(process.env.ERRLOOKUP_ZERO_YIELD_RESCAN_DAYS ?? 14);
  return (Number.isFinite(days) && days >= 0 ? days : 14) * 24 * 60 * 60 * 1000;
}

/**
 * Which kind of repo the next claim should reach for, given how many
 * analyses of each kind this drain has started. Rescans get `share` of the
 * starts: with 0.25, every fourth start refreshes a published repo and the
 * other three import new ones. Pure so the rule is testable without a drain.
 */
export function pickClaimKind(started: { fresh: number; rescan: number }, share: number): ClaimPreference {
  if (share <= 0) return "fresh";
  if (share >= 1) return "rescan";
  const total = started.fresh + started.rescan;
  return started.rescan + 1 <= share * (total + 1) ? "rescan" : "fresh";
}

export interface ScanSummary {
  ok: number;
  failed: number;
  /** Remote HEAD unchanged since the published analysis — no clone spent. */
  unchanged: number;
  /** Zero-yield repos inside their damped re-scan window — no ls-remote spent. */
  dampened: number;
  /** Left queued because the failure breaker tripped. */
  leftQueued: number;
  /** Repos this drain enqueued for the scheduled recrawl (0 while imports remain). */
  backfilled: number;
  /** Requeued without a failed mark because the host, not the repo, was sick. */
  infraRequeued: number;
  /**
   * The drain stopped claiming because it reached its runtime budget, with
   * work still queued. The caller is expected to exit so a fresh process —
   * running whatever code is on disk by then — takes over.
   */
  stoppedForRestart: boolean;
  /**
   * The provider's window quota is spent until this time, as it reported it.
   * Nothing the drain attempts before then can succeed, so the supervisor is
   * expected to hold off rather than relaunch into the same wall.
   */
  providerHoldUntil: string | null;
  seeded: { added: number; requeued: number };
}

/**
 * Failures caused by the host or the provider process, not the repo under
 * analysis: process/thread exhaustion, OOM, disk-full, DNS worker start, or a
 * provider agent that died before it could take the prompt. Blaming the repo
 * for these charged it a failed attempt plus the 24h cooloff — one fork storm
 * on 2026-08-10 benched ~50 healthy repos that way.
 */
export function isInfraFailure(msg: string): boolean {
  return /Resource temporarily unavailable|unable to create thread|cannot fork|getaddrinfo\(\) thread failed|\bEAGAIN\b|\bENOMEM\b|\bEMFILE\b|\bENFILE\b|\bENOSPC\b|no space left on device|\[spawn\]/i.test(
    msg
  );
}

/** Consecutive-failure breaker: provider quota exhaustion fails every repo the
 * same way; stop claiming and leave the rest queued for the next scan (§11.2). */
const BREAKER = 5;

/**
 * Enqueue the next slice of the recrawl, or explain why it is not due.
 * Returns how many repos were enqueued.
 */
function scheduleBackfill(
  db: Db,
  cfg: ErrlookupConfig,
  log: (repo: string, msg: string) => void,
  now: () => number
): number {
  const { backfillAfterDays, backfillBatch } = cfg.defaults;
  if (backfillAfterDays <= 0 || backfillBatch <= 0) return 0;
  const pendingImports = countQueuedNeverAnalyzed(db);
  if (pendingImports > 0) {
    log("*", `backfill held: ${pendingImports} repos still waiting for a first analysis`);
    return 0;
  }
  const before = new Date(now() - backfillAfterDays * 86_400_000).toISOString();
  const { enqueued, eligible } = enqueueBackfill(db, { before, limit: backfillBatch });
  if (eligible === 0) {
    log("*", `backfill idle: no published repo is older than ${backfillAfterDays}d`);
    return 0;
  }
  log(
    "*",
    `backfill: enqueued ${enqueued} of ${eligible} repos last analyzed before ${before.slice(0, 10)}`
  );
  return enqueued;
}

/**
 * Re-entrant corpus scan (§11.1): seed the queue, then drain it with
 * maxConcurrent workers that each loop claim → check remote HEAD → analyze →
 * settle. Because workers claim until the queue is empty, rows seeded by a
 * later invocation land in THIS drain. Every repo integrates independently
 * (version-aware), so the publisher ships each project as it completes — a
 * killed drain loses nothing but the repos it never claimed.
 */
export async function runScan(opts: ScanOptions): Promise<ScanSummary> {
  const { db, cfg } = opts;
  const log = opts.onLog ?? (() => {});

  const seeded = seedQueue(db, opts.corpus);
  const summary: ScanSummary = {
    ok: 0,
    failed: 0,
    unchanged: 0,
    dampened: 0,
    leftQueued: 0,
    infraRequeued: 0,
    backfilled: 0,
    stoppedForRestart: false,
    providerHoldUntil: null,
    seeded,
  };
  if (opts.seedOnly) return summary;

  // Each drain starts with a clean slate: a hold recorded by a previous run in
  // this process (tests, or a long-lived host process) must not stop this one.
  clearProviderUsageHold();

  // Under the drain lock any `running` row belongs to a dead scan.
  const reclaimed = reclaimRunningQueue(db);
  if (reclaimed > 0) log("*", `reclaimed ${reclaimed} orphaned running queue rows`);

  let consecutiveFailures = 0;
  let tripped = false;
  // Runtime budget: a drain that runs for days keeps executing the code it
  // started with, so a deploy only reaches production when the process ends.
  // Rather than wait for a natural end, stop claiming after the budget and
  // let the process exit — in-flight repos finish first, and the supervisor
  // starts a fresh one on current code. 0 disables the budget.
  const now = opts.now ?? Date.now;
  const deadline = cfg.defaults.maxRuntimeMinutes > 0 ? now() + cfg.defaults.maxRuntimeMinutes * 60_000 : Infinity;

  // Recrawl schedule. Imports come first: while any repo is still waiting for
  // its first analysis, the corpus is growing and the backfill stays out of
  // the way. Once that reaches zero the drain tops the queue up with the
  // oldest published repos, so they get re-analyzed by the current pipeline
  // instead of sitting on whatever it produced months ago. Bounded per drain,
  // so this is a steady cycle rather than one enormous re-run.
  if (opts.only) {
    const { parked, kept } = restrictQueueTo(db, opts.corpus);
    log("*", `only: ${kept} listed repos queued in file order, ${parked} other queued rows parked, recrawl top-up skipped`);
  } else {
    summary.backfilled = scheduleBackfill(db, cfg, log, now);
  }
  let budgetSpent = false;
  // Analysis starts by kind, shared by all workers. Counted at claim time
  // (synchronously, so concurrent workers cannot all pick the same kind off a
  // stale count) and given back when the claim settles without an analysis —
  // an unchanged or damped rescan spends nothing, so it earns no share.
  const started = { fresh: 0, rescan: 0 };

  // Both failure paths (phase-level and thrown) settle through here so infra
  // classification cannot drift between them. Infra failures escalate instead
  // of failing: the limits exist for system stability, so a repo that hit them
  // retries with more of the machine to itself — first holding the large-repo
  // slot (level 1), then with no other repos running at all (level 2). Only a
  // level-2 infra failure settles as failed. Every failure still counts toward
  // the breaker — a sick host should stop the drain quickly.
  const settleFailure = (repo: string, msg: string, ranAt: number, heldLargeSlot: boolean): void => {

    if (isInfraFailure(msg) && ranAt < 2) {
      // A run that already held the large slot skips straight to exclusive.
      const next = ranAt >= 1 || heldLargeSlot ? 2 : 1;
      requeueInfraFailure(db, repo, msg, next);
      summary.infraRequeued++;
      log(repo, `INFRA FAILURE — requeued at escalation level ${next} (no cooloff): ${msg}`);
    } else {
      settleQueueItem(db, repo, "failed", msg);
      summary.failed++;
      log(repo, ranAt >= 2 && isInfraFailure(msg) ? `FAILED even running alone: ${msg}` : `FAILED: ${msg}`);
    }
    consecutiveFailures++;
  };

  const worker = async (which: "concurrent" | "exclusive"): Promise<void> => {
    for (;;) {
      if (tripped || budgetSpent) return;
      // A spent window quota is not this repo's fault and not a transient dip:
      // every call until the reset fails the same way, which is how one
      // exhausted z.ai window became an hourly clone-and-fail loop on
      // 2026-08-23. It is read here rather than from a failed repo because a
      // discovery whose batches all fail reports zero errors, not a failure.
      const hold = providerUsageHold();
      if (hold) {
        summary.providerHoldUntil = hold;
        if (!tripped) {
          tripped = true;
          log("*", `provider window quota is spent until ${hold} — stopping, the rest stays queued`);
        }
        return;
      }
      if (now() >= deadline) {
        budgetSpent = true;
        log("*", `runtime budget of ${cfg.defaults.maxRuntimeMinutes}min reached — finishing in-flight repos, then exiting for a fresh drain`);
        return;
      }
      const item = claimNextQueued(db, which, pickClaimKind(started, cfg.defaults.rescanShare));
      if (!item) return;
      const repo = item.repo;
      const row = getRepo(db, repo);
      const kind: ClaimPreference = row?.analyzedSha ? "rescan" : "fresh";
      started[kind]++;
      // A scheduled recrawl row is here precisely because its content has not
      // moved while the pipeline has. Every cheap path below asks "did HEAD
      // change?" and would answer no, which is the wrong question for it.
      const fullReanalysis = opts.force || item.backfill === 1;

      // Peak-price gate: checked between repos, never mid-repo (§ batch note).
      if (cfg.defaults.skipPeak) {
        const waitMs = msUntilOffPeakOf(new Date(), cfg.defaults.peakWindows);
        if (waitMs > 0) {
          log(repo, `peak pricing until ${new Date(Date.now() + waitMs).toISOString()} — holding`);
          await sleep(waitMs);
        }
      }

      // Unchanged fast path: one ls-remote instead of a shallow clone. Only
      // repos with a published version qualify; a lookup failure is not fatal —
      // the full analysis path does its own clone and reports properly.
      const cloneUrl = opts.cloneUrlFor?.(repo);
      if (!fullReanalysis) {
        // Zero-yield damping: a published analysis that found nothing marks a
        // repo as docs/config-shaped, and those repos churn HEAD on README
        // edits. Re-analyzing on every HEAD move re-spends the whole LLM
        // pipeline for another zero; hold them to a slow cadence instead.
        if (
          row?.analyzedSha &&
          (row.status === "analyzed" || row.status === "exported") &&
          row.errorCount === 0 &&
          row.analyzedAt &&
          Date.now() - Date.parse(row.analyzedAt) < zeroYieldRescanMs()
        ) {
          settleQueueItem(db, repo, "skipped");
          started[kind]--;
          summary.dampened++;
          log(repo, `zero-yield damping: re-scan not due until ${new Date(Date.parse(row.analyzedAt) + zeroYieldRescanMs()).toISOString().slice(0, 10)}`);
          continue;
        }
        if (row?.analyzedSha && (row.status === "analyzed" || row.status === "exported")) {
          try {
            const remote = await remoteHeadSha(repo, cloneUrl);
            if (remote === row.analyzedSha) {
              settleQueueItem(db, repo, "skipped");
              started[kind]--;
              summary.unchanged++;
              log(repo, `unchanged at ${remote.slice(0, 8)} — skipped without clone`);
              continue;
            }
          } catch (e) {
            log(repo, `ls-remote failed (${(e as Error).message}) — falling through to clone`);
          }
        }
      }

      log(
        repo,
        `${item.backfill === 1 ? "start (scheduled recrawl)" : "start"}${
          item.solo > 0 ? ` (escalation level ${item.solo})` : ""
        }`
      );
      try {
        const r = await analyzeRepo(repo, {
          db,
          providers: opts.providers,
          cfg,
          phases: opts.phases,
          force: fullReanalysis,
          cloneUrlOverride: cloneUrl,
          solo: item.solo >= 1,
          onLog: (m) => log(repo, m),
        });
        if (r.failed) {
          settleFailure(repo, r.failed, item.solo, r.heldLargeSlot ?? false);
        } else {
          settleQueueItem(db, repo, "done");
          summary.ok++;
          consecutiveFailures = 0;
          log(repo, `→ ${r.errorCount} errors`);
          // Rejects are discovered sites that never became records: work the
          // providers were already paid for, dropped. The count alone hides
          // why, and the rate is repo-shaped — 1 of 17 on whoops against 46 of
          // 89 on typecho in the 2026-09-11 pre-deploy run — so a repo quietly
          // losing half its discoveries looks identical to a small repo.
          if (r.rejects.length > 0) {
            const byReason = new Map<string, number>();
            for (const rej of r.rejects) {
              // Collapse to the shape, not the instance: zod issues carry the
              // offending field, duplicate-discovery carries an id.
              const key = rej.error.startsWith("duplicate discovery")
                ? "duplicate discovery"
                : rej.error.split(";")[0]!.split(":")[0]!.trim();
              byReason.set(key, (byReason.get(key) ?? 0) + 1);
            }
            const summary = [...byReason]
              .sort((a, b) => b[1] - a[1])
              .map(([reason, n]) => `${reason}=${n}`)
              .join(" ");
            log(repo, `rejected ${r.rejects.length} discovered site(s): ${summary}`);
          }
        }
      } catch (e) {
        settleFailure(repo, (e as Error).message, item.solo, (e as { heldLargeSlot?: boolean }).heldLargeSlot ?? false);
      }
      if (consecutiveFailures >= BREAKER && !tripped) {
        tripped = true;
        log("*", `breaker tripped: ${BREAKER} consecutive failures — leaving the rest queued`);
      }
    }
  };

  await Promise.all(
    Array.from({ length: Math.max(1, cfg.defaults.maxConcurrent) }, () => worker("concurrent"))
  );

  // Exclusive pass: level-2 repos run only after every concurrent worker has
  // drained out, one at a time, with the whole machine to themselves. Rows
  // escalated to level 2 during the pass above are picked up here in the same
  // run.
  if (!tripped && queueByStatus(db, "queued").some((r) => r.solo >= 2)) {
    log("*", "exclusive pass: retrying resource-failed repos with no other repos running");
    await worker("exclusive");
  }

  summary.leftQueued = queueByStatus(db, "queued").length;
  // Only worth a restart if there is something for the next drain to claim.
  summary.stoppedForRestart = budgetSpent && summary.leftQueued > 0;
  return summary;
}
