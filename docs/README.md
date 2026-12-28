# docs/

Current, durable reference for err-lookup: the v2 spec (`rebuild-spec.md`, which code cites by section),
search-engine and MCP-registry runbooks, the corpus lists the scan reads, and dated model, prompt and
isolation measurements that configs and code cite as the reason for a setting.

The website (errors.standardbeagle.com) lives in `site/`, not here.

Plans and in-flight work are not kept here. A plan that a tracked task cites is committed under
`docs/plans/` while the task is open, and removed once the work lands.

ErrScout (errscout.com) lives in `site/errscout/` and has a page of its own here: `errscout.md`.

## A wrong ErrLookup entry

Correct it in `packages/pipeline/src/exporter/corrections.ts`, and say there what was run. The export applies
the corrections every time, so a rescan can't undo them. Never edit the database by hand.

## The production checkout

On the scan host, `beagle-ab`, the checkout is `~/work/experimental/err-lookup`, not `~/work/core`. A publish
takes about 30 to 55 minutes.
