#!/usr/bin/env bash
# One metered scan session — docs/RESTART-PLAN.md.
#
#   scripts/restart-session.sh <config.kdl> <list.txt> [--force]
#
# Works the repos in <list.txt>, in file order, on the accounts <config.kdl>
# routes to, and stops: when the list is done, when the account says its
# window is spent, or at the config's max-runtime-minutes.
#
# This is deliberately not scripts/scan-and-export.sh. That script seeds the
# whole corpus and drains until the queue is empty, which is right for a plan
# that can serve it; the subscriptions the restart runs on afford a few dozen
# repos a session, so here the list is the budget. It also does not export or
# deploy: publishing stays with scripts/publish-if-changed.sh, which ships
# whatever the session changed on its next run.
#
# --force re-analyzes a listed repo in full even where its HEAD has not moved:
# the way to replace stale or thin records, as opposed to importing new repos.
#
# It takes the same drain lock as scan-and-export.sh and the watchdog, so it
# cannot run beside a scheduled drain — it exits 3 instead. Keep
# errlookup-scan.timer stopped while the restart runs on these accounts.
set -u -o pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LOG_DIR="${ERRLOOKUP_LOG_DIR:-$HOME/.local/state/errlookup}"

if [ $# -lt 2 ]; then
  sed -n '2,6p' "$0" | sed 's/^# \{0,1\}//' >&2
  exit 2
fi
CONFIG="$(realpath "$1")"
LIST="$(realpath "$2")"
shift 2
[ -f "$CONFIG" ] || { echo "config not found: $CONFIG" >&2; exit 2; }
[ -f "$LIST" ] || { echo "list not found: $LIST" >&2; exit 2; }

mkdir -p "$LOG_DIR"
exec 9>>"$LOG_DIR/scan.lock"
if ! flock -n 9; then
  echo "a drain already holds $LOG_DIR/scan.lock — not starting a second one" >&2
  exit 3
fi

# A hold from an earlier session is the account saying when to come back.
HOLD_FILE="$LOG_DIR/provider-hold-until"
if [ -f "$HOLD_FILE" ]; then
  hold=$(tr -d '[:space:]' <"$HOLD_FILE")
  hold_epoch=$(date -d "$hold" +%s 2>/dev/null || echo 0)
  if [ "${hold_epoch:-0}" -gt "$(date +%s)" ]; then
    echo "provider hold until $hold (from the last session) — not starting." >&2
    echo "If that was the OTHER account, remove $HOLD_FILE and re-run." >&2
    exit 4
  fi
  rm -f "$HOLD_FILE"
fi

export ERRLOOKUP_CONFIG="$CONFIG"
export ERRLOOKUP_LOG_DIR="$LOG_DIR"
RUN_LOG="$LOG_DIR/restart-$(date -u +%Y%m%d-%H%M%S).log"
{
  echo "=== restart session start $(date -u +%FT%TZ) config=$CONFIG list=$LIST ($(grep -cv '^\s*\(#\|$\)' "$LIST") repos) args=$* code=$(git -C "$REPO_ROOT" rev-parse --short HEAD 2>/dev/null || echo unknown)"
} >>"$RUN_LOG"

cd "$REPO_ROOT"
pnpm --filter @errlookup/pipeline dev scan "$LIST" --only "$@" 2>&1 | tee -a "$RUN_LOG"
scan_exit=${PIPESTATUS[0]}

{
  echo "=== scan exit=$scan_exit"
  echo "=== restart session end $(date -u +%FT%TZ)"
} >>"$RUN_LOG"

echo
echo "log: $RUN_LOG"
grep -E "scan done:|provider quota spent|scan stopped for restart" "$RUN_LOG" | tail -3
[ -f "$HOLD_FILE" ] && echo "hold: account refuses calls until $(cat "$HOLD_FILE")"
# 75 = runtime budget reached with listed repos left; re-run the same command.
exit "$scan_exit"
