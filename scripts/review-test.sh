#!/bin/bash
# Review-phase comparison: each config reviews the same records in --dry-run on its own copy of a snapshot.
# Usage: review-test.sh <snapshot.db> <out-dir> <targets-file> <config>...
set -uo pipefail
snap=$1 out=$2 targets=$3; shift 3
here=$(cd "$(dirname "$0")/.." && pwd)
mapfile -t T < <(grep -v '^\s*$' "$targets")
mkdir -p "$out"
for cfg in "$@"; do
  name=$(basename "$cfg" .kdl); d="$out/$name"; mkdir -p "$d/logs" "$d/gate" "$d/locks"
  cp "$snap" "$d/review.db"
  ( cd "$here/packages/pipeline" && \
    ERRLOOKUP_CONFIG="$here/$cfg" ERRLOOKUP_DB="$d/review.db" LOG_DIR="$d/logs" \
    PROVIDER_GATE_DIR="$d/gate" LARGE_LOCK_DIR="$d/locks" ERRLOOKUP_USAGE_LOG="$d/usage.jsonl" \
    /usr/bin/time -f "%e" -o "$d/wall.txt" npx tsx src/cli/main.ts review --dry-run "${T[@]}" >"$d/out.txt" 2>"$d/err.txt"
    echo "$name exit $?" ) &
done
wait
