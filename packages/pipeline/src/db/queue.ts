import { eq, and, asc, desc, lt, sql } from "drizzle-orm";
import { tx, type Db } from "./client.js";
import { queue, repositories, errors, type QueueRow } from "./schema.js";

/**
 * Re-entrant work queue over the corpus (§11.1). Every scan invocation seeds;
 * whichever process holds the drain lock claims repos one at a time. Seeding
 * is safe alongside an active drain — its workers keep claiming until the
 * queue is empty, so rows seeded mid-drain are picked up by the running scan
 * rather than waiting for the next one.
 */

/**
 * A failed repo re-enters the queue only after this cooloff. Failed discovery
 * burned 48h of provider time in one week (vs 23h of successful discovery)
 * by re-attempting the same failing repos every run; with 6h scan cadence a
 * chronic failer would otherwise re-bill 4x daily.
 */
export const FAILED_REQUEUE_COOLOFF_MS = Number.parseInt(
  process.env.ERRLOOKUP_FAILED_COOLOFF_MS ?? String(24 * 3600 * 1000),
  10
);

/**
 * Make every corpus repo eligible again: insert unknown repos as `queued`,
 * requeue terminal rows (done/skipped immediately, failed after the cooloff).
 * `queued` and `running` rows are left alone — seeding never steals in-flight
 * work.
 */
export function seedQueue(db: Db, repos: string[]): { added: number; requeued: number } {
  return tx(db, () => {
    let added = 0;
    let requeued = 0;
    for (const repo of repos) {
      const existing = db.select().from(queue).where(eq(queue.repo, repo)).get();
      if (!existing) {
        db.insert(queue).values({ repo, status: "queued" }).run();
        added++;
        continue;
      }
      if (existing.status === "queued" || existing.status === "running") continue;
      if (existing.status === "failed" && Date.now() - existing.updatedAt < FAILED_REQUEUE_COOLOFF_MS) {
        continue;
      }
      // A fresh seed is a fresh start: terminal rows come back best-effort,
      // dropping any solo mark from a previous incident.
      db.update(queue)
        .set({ status: "queued", solo: 0, backfill: 0, lastError: null, updatedAt: Date.now() })
        .where(and(eq(queue.repo, repo), eq(queue.status, existing.status)))
        .run();
      requeued++;
    }
    return { added, requeued };
  });
}

/**
 * Narrow the queue to `repos`, in that order: every other queued row is
 * parked as `skipped`, and the listed rows take a priority that follows the
 * list, first line first.
 *
 * The queue outlives a drain and normally holds the whole corpus, which is
 * right when the provider can work through it. On a metered subscription a
 * session affords a few dozen repos, and which few dozen is the decision —
 * without this the drain spends the session on whatever the last seed left at
 * the head of a 2,600-row queue.
 *
 * Parking is not deletion: `skipped` is the state an unchanged repo settles
 * in, and the next ordinary seed requeues it. Only call while holding the
 * drain lock, after orphaned `running` rows have been reclaimed.
 */
export function restrictQueueTo(db: Db, repos: string[]): { parked: number; kept: number } {
  return tx(db, () => {
    const order = new Map(repos.map((repo, i) => [repo, repos.length - i]));
    let parked = 0;
    let kept = 0;
    for (const row of db.select().from(queue).where(eq(queue.status, "queued")).all()) {
      const priority = order.get(row.repo);
      if (priority === undefined) {
        db.update(queue).set({ status: "skipped", updatedAt: Date.now() }).where(eq(queue.repo, row.repo)).run();
        parked++;
      } else {
        db.update(queue).set({ priority }).where(eq(queue.repo, row.repo)).run();
        kept++;
      }
    }
    return { parked, kept };
  });
}

/** Repos queued for their FIRST analysis — the import the backfill waits behind. */
export function countQueuedNeverAnalyzed(db: Db): number {
  return db
    .select({ n: sql<number>`count(*)` })
    .from(queue)
    .leftJoin(repositories, eq(repositories.repo, queue.repo))
    .where(
      and(
        sql`${queue.status} IN ('queued','running')`,
        sql`${repositories.analyzedSha} IS NULL`
      )
    )
    .get()!.n;
}

/**
 * Schedule the recrawl: enqueue published repos whose last analysis predates
 * `before`, oldest first, for a FULL re-analysis.
 *
 * This is how old repos reach the current pipeline. An ordinary rescan will
 * not do it — the unchanged-HEAD skip, the zero-yield damping and the
 * incremental diff all exist to avoid re-spending the pipeline on content
 * that has not moved, and here the content is exactly what has not moved
 * while the pipeline around it did (the verify bar, the thin-record rules,
 * the slug derivation). The `backfill` flag on the row is what tells the
 * drain to take the long path.
 *
 * Bounded by `limit` per call and never touching a queued or running row, so
 * it is safe to run every drain: it tops the queue up, it does not refill it.
 * Nothing here forces a slug to change — published records keep their slugs
 * (see phase/assembler.ts) — so a repo can be re-analyzed without retiring a
 * single crawled URL.
 */
export function enqueueBackfill(
  db: Db,
  opts: { before: string; limit: number }
): { enqueued: number; eligible: number } {
  // Age the repo by its RECORDS, not by repositories.analyzedAt. An incremental
  // rescan stamps the repo even when it re-analyzed nothing — it diffs against
  // the published SHA and only touches changed hunks — so a repo can carry a
  // fresh timestamp over records that have not moved in weeks. Measured on the
  // production corpus 2026-09-11: 86 of 1,628 repos (51,945 records) had a repo
  // stamp more than 7 days newer than their newest record, clap-rs/clap among
  // them, stamped 09-06 over records last written 08-18 and 100% thin. Keying
  // on the repo stamp would have made exactly the repos that most need a full
  // re-analysis permanently ineligible for one.
  const contentAt = sql`coalesce((select max(${errors.analyzedAt}) from ${errors} where ${errors.repo} = ${repositories.repo}), ${repositories.analyzedAt})`;
  const eligibleRows = db
    .select({ repo: repositories.repo, queueStatus: queue.status, queueUpdatedAt: queue.updatedAt })
    .from(repositories)
    .leftJoin(queue, eq(queue.repo, repositories.repo))
    .where(
      and(
        sql`${repositories.analyzedSha} IS NOT NULL`,
        sql`${repositories.status} IN ('analyzed','exported')`,
        sql`${repositories.analyzedAt} IS NOT NULL`,
        sql`${contentAt} < ${opts.before}`
      )
    )
    .orderBy(sql`${contentAt} asc`)
    .all()
    .filter((r) => {
      // Never steal in-flight work, and honour the failed cooloff: a repo that
      // fails its recrawl keeps a stale analyzedAt, so without this it would
      // be re-enqueued by every drain and eat the batch forever.
      if (r.queueStatus === "queued" || r.queueStatus === "running") return false;
      if (
        r.queueStatus === "failed" &&
        Date.now() - (r.queueUpdatedAt ?? 0) < FAILED_REQUEUE_COOLOFF_MS
      ) {
        return false;
      }
      return true;
    });

  const take = eligibleRows.slice(0, Math.max(0, opts.limit));
  if (take.length === 0) return { enqueued: 0, eligible: eligibleRows.length };
  return tx(db, () => {
    for (const r of take) {
      db.insert(queue)
        .values({ repo: r.repo, status: "queued", backfill: 1, solo: 0, updatedAt: Date.now() })
        .onConflictDoUpdate({
          target: queue.repo,
          set: { status: "queued", backfill: 1, solo: 0, lastError: null, updatedAt: Date.now() },
        })
        .run();
    }
    return { enqueued: take.length, eligible: eligibleRows.length };
  });
}

/**
 * Return a claimed repo to `queued` after a host-infrastructure failure
 * (fork/thread exhaustion, OOM, provider process that never started). The repo
 * did nothing wrong, so it must not eat the failed-status cooloff — but the
 * fresh `updatedAt` sends it to the back of the claim order, so the current
 * drain finishes the healthy queue before retrying it. `solo` records the
 * escalation the retry runs at: the limits exist for system stability, so a
 * repo that hit them gets its next try with more of the machine to itself —
 * level 1 holds the large-repo slot, level 2 runs with no other repos at all.
 */
export function requeueInfraFailure(db: Db, repo: string, lastError: string, solo: 1 | 2): void {
  db.update(queue)
    .set({ status: "queued", solo, lastError, updatedAt: Date.now() })
    .where(eq(queue.repo, repo))
    .run();
}

/**
 * Return `running` rows to `queued`. Only call while holding the drain lock:
 * under it, any `running` row belongs to a dead scan.
 */
export function reclaimRunningQueue(db: Db): number {
  return db
    .update(queue)
    .set({ status: "queued", updatedAt: Date.now() })
    .where(eq(queue.status, "running"))
    .run().changes;
}

/** Which kind of work a claim should reach for first. */
export type ClaimPreference = "fresh" | "rescan";

/**
 * Claim the next queued repo (optimistic update, looped on a lost race so
 * concurrent claimers stay correct without a lock). The concurrent drain
 * claims levels 0-1 only; level-2 (exclusive) rows are claimed by the
 * exclusive pass after every worker has drained out, so they truly run alone.
 *
 * `prefer` picks which kind of row sorts first — `fresh` (no published
 * analysis yet) or `rescan` (published, HEAD may have moved) — then priority,
 * then age. It is an ordering, not a filter: when the preferred kind is
 * exhausted the other kind is claimed. The scan alternates the preference to
 * balance importing new repos against refreshing published ones; left to
 * priority/age alone the drain re-spent every relaunch on the same
 * already-published top rows and the 2026-08 batch-2 import sat at 808
 * analyzed for days.
 */
export function claimNextQueued(
  db: Db,
  which: "concurrent" | "exclusive" = "concurrent",
  prefer: ClaimPreference = "fresh"
): QueueRow | null {
  const rescanFirst = prefer === "rescan";
  for (;;) {
    const next = db
      .select({ queue })
      .from(queue)
      .leftJoin(repositories, eq(repositories.repo, queue.repo))
      .where(
        and(eq(queue.status, "queued"), which === "exclusive" ? eq(queue.solo, 2) : lt(queue.solo, 2))
      )
      .orderBy(
        rescanFirst ? sql`${repositories.analyzedSha} IS NULL` : sql`${repositories.analyzedSha} IS NOT NULL`,
        desc(queue.priority),
        asc(queue.updatedAt)
      )
      .get()?.queue;
    if (!next) return null;
    const claimed = db
      .update(queue)
      .set({ status: "running", attempts: next.attempts + 1, updatedAt: Date.now() })
      .where(and(eq(queue.repo, next.repo), eq(queue.status, "queued")))
      .run().changes;
    if (claimed === 1) return { ...next, status: "running", attempts: next.attempts + 1 };
  }
}

/** Terminal queue states. `skipped` = remote HEAD unchanged, nothing to do. */
export function settleQueueItem(
  db: Db,
  repo: string,
  status: "done" | "failed" | "skipped",
  lastError?: string
): void {
  db.update(queue)
    .set({ status, lastError: lastError ?? null, updatedAt: Date.now() })
    .where(eq(queue.repo, repo))
    .run();
}

/** Queue rows by status, for status displays and tests. */
export function queueByStatus(db: Db, status: string): QueueRow[] {
  return db.select().from(queue).where(eq(queue.status, status)).all();
}
