#!/usr/bin/env bash
# Model sweep: each named config scans the same repos into its own throwaway
# database, logging every call's tokens and dollars, then prints a summary.
#
#   scripts/model-sweep.sh <out-dir> <list.txt> <config-name>...   (configs/sweep/<name>.kdl)
#   SWEEP_PARALLEL=3 runs that many configs at once (default 3).
#   SWEEP_PING_ONLY=1 only checks each config's bulk model answers.
#
# Nothing here touches the production database: ERRLOOKUP_DB, the log dir,
# the provider gate and the large-repo lock are all per config under <out-dir>.
set -u -o pipefail
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$(realpath -m "$1")"; LIST="$(realpath "$2")"; shift 2
mkdir -p "$OUT"
one() {
  local n=$1 d="$OUT/$1"; mkdir -p "$d"
  export ERRLOOKUP_CONFIG="$REPO_ROOT/configs/sweep/$n.kdl" ERRLOOKUP_DB="$d/errlookup.db" \
    ERRLOOKUP_LOG_DIR="$d/log" ERRLOOKUP_PROVIDER_GATE_DIR="$d/gate" ERRLOOKUP_LARGE_LOCK_DIR="$d/large.lock" \
    ERRLOOKUP_USAGE_LOG="$d/usage.jsonl"
  cd "$REPO_ROOT"
  if [ "${SWEEP_PING_ONLY:-0}" = 1 ]; then
    timeout 300 pnpm --silent --filter @errlookup/pipeline dev ping --provider bulk >"$d/ping.txt" 2>&1
    echo "$n ping exit=$? $(tail -1 "$d/ping.txt")"; return
  fi
  local t0=$SECONDS
  pnpm --silent --filter @errlookup/pipeline dev scan "$LIST" --only --force >"$d/scan.log" 2>&1
  local rc=$?
  pnpm --silent --filter @errlookup/pipeline dev quality --summary >"$d/quality.txt" 2>&1
  echo "$n scan exit=$rc secs=$((SECONDS - t0))"
}
export -f one; export OUT LIST REPO_ROOT
printf '%s\n' "$@" | xargs -P "${SWEEP_PARALLEL:-3}" -I{} bash -c 'one {}'
