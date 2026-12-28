#!/usr/bin/env bash
# Build and deploy ErrScout (errscout.com). Run by a person; nothing schedules
# it, and the errlookup publisher must not call it.
#
#   deploy-errscout.sh preview                 verified + published pages, noindex
#   deploy-errscout.sh production              published pages only
#   deploy-errscout.sh production --first-release   no live sitemap to compare yet
#
# Credentials: CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID, from the
# environment or ~/.config/errlookup/cloudflare.env.
set -eu -o pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MODE="${1:-}"
FIRST="${2:-}"
MIN_PAGES="${ERRSCOUT_MIN_PAGES:-30}"

case "$MODE" in
  preview) export ERRSCOUT_PREVIEW=1; BRANCH=preview ;;
  production) unset ERRSCOUT_PREVIEW; BRANCH=main ;;
  *) echo "usage: $0 preview | production [--first-release]" >&2; exit 2 ;;
esac
# A build pointed at other content or another directory must not be deployed.
unset ERRSCOUT_LAUNCH_DIR ERRSCOUT_OUT_DIR

CRED_FILE="${ERRLOOKUP_CF_ENV:-$HOME/.config/errlookup/cloudflare.env}"
if [ -z "${CLOUDFLARE_API_TOKEN:-}" ] && [ -f "$CRED_FILE" ]; then
  # shellcheck disable=SC1090
  . "$CRED_FILE"
fi
: "${CLOUDFLARE_API_TOKEN:?not set, and not in $CRED_FILE}"
: "${CLOUDFLARE_ACCOUNT_ID:?not set, and not in $CRED_FILE}"
export CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID

cd "$REPO_ROOT"
pnpm --filter @errlookup/schema build
pnpm --filter @errlookup/site build:errscout

if [ "$MODE" = production ]; then
  count=$(grep -c '<loc>' site/dist-errscout/sitemap.xml || true)
  if [ "$count" -lt "$MIN_PAGES" ]; then
    echo "error: $count published pages, below the floor of $MIN_PAGES" >&2
    exit 1
  fi
  previous=
  if [ "$FIRST" != --first-release ]; then
    previous=$(mktemp)
    trap 'rm -f "$previous"' EXIT
    # Not being able to read the live sitemap stops the release: without it a
    # dropped URL would go unnoticed.
    curl -sSf --max-time 30 https://errscout.com/sitemap.xml -o "$previous"
    pnpm --filter @errlookup/site errscout audit --previous-sitemap "$previous"
  fi
fi

cd "$REPO_ROOT/site/errscout"
npx --yes wrangler@4 pages deploy ../dist-errscout --project-name errscout --branch "$BRANCH" --commit-dirty=true

if [ "$MODE" = production ]; then
  # The release is live by now, so a search engine that cannot be reached is a
  # warning, not a failed deploy.
  pnpm --filter @errlookup/site errscout indexnow ${previous:+--previous-sitemap "$previous"} ||
    echo "warning: the release is live, but IndexNow was not told; to send every page: pnpm --filter @errlookup/site errscout indexnow" >&2
fi
