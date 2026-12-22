# Model comparison — bulk sweep and review phase (2026-12-20/21)

Question: which current models should write records (the bulk phases: scope, discovery, analysis, verify), and
which should review them? Candidates came from OpenCode Go's model list and Google's Gemini Helium through the
Antigravity CLI (`agy`), which bills the Google AI plan instead of the Go allowance.

## Bulk sweep

Method: `scripts/model-sweep.sh` scans fastapi, nest and tokio (`--only --force`) into a throwaway database per
config (`configs/sweep/*.kdl`), on build3. Only the bulk model differs; review stays on Go's glm-5.3-flash and curate
and verify-escalate on Go's glm-5.3. Each call's tokens and cost go to `$ERRLOOKUP_USAGE_LOG`. Flags are from
`quality --summary`. Go cost covers every Go call in the run, review and curate included.

| model | records | flagged | Go cost | wall |
|---|---|---|---|---|
| glm-5.3-flash (incumbent) | 428 | 16.6% | $0.63 | 74 min |
| gemini-helium-low (agy) | 405 | 16.8% | $0.06 | 17 min |
| gemini-helium-medium (agy) | 411 | 19.2% | $0.00 | 21 min |
| deepseek-v4.1-flash | 393 | 18.6% | $0.83 | 60 min |
| minimax-m3.1-flash | 385 | 17.7% | $1.09 | 57 min |
| qwen3.8-flash | 385 | 18.7% | $0.99 | 74 min |
| muse-ember-1.1 | 378 | 19.8% | $0.20 | 10 min |
| hy4-flash | 370 | 17.8% | $0.28 | 36 min |
| glm-5.4 | 318 | 16.4% | $5.43 | 64 min |
| mimo-2.6-flash, longcat-2.5 | 33, 265 | — | — | unfinished at the 5 h limit |

- Depth per record (documentation chars / solutions): glm-5.3-flash 347 / 3.8, helium-medium 334 / 2.8,
  helium-low 280 / 2.4, hy4-flash 367 / 3.8, minimax 437 / 4.2.
- Helium is token-hungry (medium: 10M in, 0.77M out, about $21 at pay-as-you-go prices) but both Helium runs
  together used about 1% of the plan's weekly Gemini allowance.
- Every model flags 16–20%, mostly duplicates: the rate is the pipeline's, not the model's.

## Review phase

Method as in `docs/model-comparison-2026-08-16-review-phase.md`: `review --dry-run` over a read-only extract of the
production database (`scripts/review-test.sh`, `configs/review-test/`). The set is the 9 most-read pages of the last
7 days (`scripts/report-top-pages.sh`, 2026-12-21) plus the grpc-go control
(`grpc/grpc-go/grpc-the-connection-is-closing`).

| model | good | improved | defective | fields patched | avg s/record |
|---|---|---|---|---|---|
| glm-5.3 (Go, incumbent reviewer) | 3 | 7 | 0 | 13 | 26 |
| glm-5.3-flash (Go) | 6 | 4 | 0 | 9 | 18 |
| hy4-flash (Go) | 4 | 6 | 0 | 13 | 17 |
| deepseek-v4.1-flash (Go) | 1 | 9 | 0 | 23 | 68 |
| gemini-helium-medium (agy) | 0 | 10 | 0 | 31 | 38 |

The grpc-go record is no longer wrong at its core: since August its documentation, triggers and solutions were
rewritten from `errConnClosing`. All five models now agree they match the source and that `exampleFix` (with the
unpatchable `validationCode`, `preventionTips` and tags) is still the unrelated xDS audit-logging content.
glm-5.3-flash, hy4-flash, deepseek and helium patch `exampleFix`; glm-5.3 names `exampleFix` in its note but patches
`solutions`, a mismatch worth a look before it reviews at scale.

Helium-medium shows the August Codex calibration problem: every record "improved", 31 fields, including records the
other four called accurate. Its patches read as plausible enrichment (route tables, preceding checks), but a
Helium review pass would rewrite most of the most-read pages.

### Claude 5.6, same ten records

Run on 2026-12-22 (UTC) on build3 through `claude -p` (`configs/review-test/claude-*.kdl`), the three models side by
side, with Claude Code's default effort. Opus 5.5 is the baseline for the two new models.

| model | good | improved | defective | fields patched | avg s/record | median s/record |
|---|---|---|---|---|---|---|
| claude-opus-5-6 | 0 | 10 | 0 | 40 | 20 | 21 |
| claude-sonnet-5-6 | 0 | 10 | 0 | 40 | 28 | 10 |
| claude-opus-5-5 | 0 | 10 | 0 | 30 | 18 | 17 |

- Sonnet's average is one slow record (pnpm, 194 s); its other nine took 7 to 13 s.
- All three replace the unrelated grpc-go `exampleFix` and name the unpatchable fields that need regenerating.
- All three rewrite the SillyTavern `exampleFix`, which only faked the client-side flag, and say what the source
  excerpt cannot confirm.
- None called any record good, so they share Helium's calibration problem: a pass over the most-read pages would
  rewrite nearly all of them. The 5.6 models patch a third more fields than Opus 5.5.
- Verdict notes were compared, not patch contents. Token use was not logged for the `claude` provider.

## Verdict

- **Bulk:** gemini-helium-medium, through agy on the Google AI plan. It matches glm-5.3-flash's record count at about
  3.5× the speed and costs nothing against the Go allowance; its records are somewhat thinner (2.8 solutions against
  3.8). glm-5.3-flash stays the fallback.
- **Review:** glm-5.3-flash. It is the best calibrated (6 good, 9 targeted fields, the grpc-go fix exactly), and the
  fastest. Not Helium, and not Claude: same over-editing, on a plan the agents need.
- Caveat as before: verdict notes were compared, not patch contents. Diff a few real patches before promoting.
