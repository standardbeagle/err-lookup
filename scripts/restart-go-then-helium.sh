#!/usr/bin/env bash
# Work a restart list on OpenCode Go while its allowance lasts and on Gemini
# Helium (agy) while Go is on hold, until the list is done.
#
#   scripts/restart-go-then-helium.sh <list.txt> [restart-session args, e.g. --force]
#
# Each session is scripts/restart-session.sh on configs/restart-go-all.kdl, or
# configs/restart-helium-all.kdl while Go's hold is in the future. A session
# that ends on a spent window leaves provider-hold-until; this script moves it
# aside as go-hold-until or helium-hold-until, so the other account's session
# can start, and sleeps only when both are on hold.
#
# Each session gets only the listed repos no earlier session reported done
# (kept in $LOG_DIR/restart-progress/<list>.done), so a runtime-budget exit
# resumes the list instead of re-analysing it from the top under --force.
# Delete that file to work the whole list again.
set -u -o pipefail

[ $# -ge 1 ] || { sed -n '2,6p' "$0" | sed 's/^# \{0,1\}//' >&2; exit 2; }
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LIST="$(realpath "$1")"; shift
LOG_DIR="${ERRLOOKUP_LOG_DIR:-$HOME/.local/state/errlookup}"
STATE_DIR="$LOG_DIR/restart-progress"
NAME="$(basename "$LIST" .txt)"
DONE="$STATE_DIR/$NAME.done"
REMAINING="$STATE_DIR/$NAME.remaining.txt"
HOLD_FILE="$LOG_DIR/provider-hold-until"
mkdir -p "$STATE_DIR"; touch "$DONE"

# Epoch of a hold file's time, 0 when absent, unreadable or past.
hold_epoch() {
  [ -f "$1" ] || { echo 0; return; }
  local t; t=$(date -d "$(tr -d '[:space:]' <"$1")" +%s 2>/dev/null || echo 0)
  [ "$t" -gt "$(date +%s)" ] && echo "$t" || echo 0
}

while :; do
  grep -vE '^\s*(#|$)' "$LIST" | grep -vxF -f "$DONE" >"$REMAINING" || true
  n=$(grep -c . "$REMAINING")
  echo "=== $(date -u +%FT%TZ) $n of $(grep -cvE '^\s*(#|$)' "$LIST") repos remaining"
  [ "$n" -eq 0 ] && { echo "list done"; exit 0; }

  go_hold=$(hold_epoch "$LOG_DIR/go-hold-until")
  he_hold=$(hold_epoch "$LOG_DIR/helium-hold-until")
  if [ "$go_hold" -eq 0 ]; then
    which=go; config=configs/restart-go-all.kdl
  elif [ "$he_hold" -eq 0 ]; then
    which=helium; config=configs/restart-helium-all.kdl
  else
    wake=$(( go_hold < he_hold ? go_hold : he_hold ))
    echo "Go and Helium both on hold — sleeping until $(date -u -d "@$wake" +%FT%TZ)"
    sleep $(( wake - $(date +%s) + 60 )); continue
  fi

  echo "=== session on $which ($config)"
  rm -f "$HOLD_FILE"  # the per-account files above are the record now
  done_before=$(grep -c . "$DONE")
  before=$(ls -t "$LOG_DIR"/restart-*.log 2>/dev/null | head -1)
  "$REPO_ROOT/scripts/restart-session.sh" "$REPO_ROOT/$config" "$REMAINING" "$@"
  rc=$?
  log=$(ls -t "$LOG_DIR"/restart-*.log 2>/dev/null | head -1)
  if [ -n "$log" ] && [ "$log" != "$before" ]; then
    grep -oE '^\[[^]]+\] .*done: [0-9]+ records' "$log" | sed -E 's/^\[([^]]+)\].*/\1/' >>"$DONE"
    sort -u -o "$DONE" "$DONE"
  fi
  if [ "$(hold_epoch "$HOLD_FILE")" -gt 0 ]; then
    mv "$HOLD_FILE" "$LOG_DIR/$which-hold-until"
    echo "$which on hold until $(cat "$LOG_DIR/$which-hold-until")"
    continue
  fi
  echo "session exit $rc"
  [ "$rc" -eq 75 ] || [ "$rc" -eq 0 ] || exit "$rc"
  # A clean exit that finished nothing new means what is left keeps failing:
  # stop rather than re-run it forever.
  if [ "$rc" -eq 0 ] && [ "$(grep -c . "$DONE")" -eq "$done_before" ]; then
    echo "no repo finished this session; leaving $(grep -c . "$REMAINING") for a look"; exit 1
  fi
done
