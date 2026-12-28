# Restarting the scanner on OpenCode Go and ClinePass

Written 2026-11-09. Nothing in this plan has been executed: no scan was started
and no model call was made on either account.

**State on 2026-12-28:** scans are stopped, and Andy chose to leave them so. The last session ended normally
on 2026-12-23 (4 projects, 0 failures). On `beagle-ab` the cron jobs for the watchdog, the info pages and the
provider probe are commented out with `GLM-OFF-2026-09-22`, and nothing was found that starts a session by itself.

## The short version

- **The scanner last ran on 2026-09-23.** The published dataset is 2,311 repos
  and 504,328 records, every one of them analyzed in August or September, on a
  z.ai GLM coding plan.
- **The two subscriptions cannot re-scan the corpus.** Between them they meter
  roughly $190–215 of model usage a month. The old z.ai drain produced about
  12,900 records a day; at the best estimate of cost per record that is $13–116
  of metered usage *per day*. A full re-scan on these plans is somewhere between
  three months and two years.
- **They can do the work that matters most**, in this order: finish the
  comparison the September evaluation left at one repo and measure the real cost
  per record (a few dollars); import the 226 small and mid-sized corpus repos
  that were never published; re-analyze the 72 flagship libraries whose pages
  are thin or missing their best-known errors; run the review pass over the
  pages people actually read.
- **The cost per record is not known to better than a factor of nine**
  ($0.001–0.009). Phase 0 exists to measure it, and every schedule below is
  written as a rule that takes that number, not as a calendar that assumes it.
- **Code this plan needs is committed** (unpushed): limit detection for both
  plans, `scan --only`, per-provider peak hours, four restart configs, a session
  script, and seven batch lists. Six decisions are Andy's; they are at the end.

How to read the labels: **[verified]** means read from this repository, the live
site, or the local machine during this work. **[docs]** means read on the
provider's own public page on 2026-11-09. **[source]** means read from a vendor's
public client source or tests, which is not documentation. **[estimate]** is
arithmetic on verified inputs. **[assumption]** is exactly that.

---

## 1. Where things stand

### The dataset [verified, from `https://errors.standardbeagle.com/data/`]

| | |
|---|---|
| dataset version | `2026-09-23T08:17:48.524Z` |
| repos / records | 2,311 / 504,328 |
| repos admitted to the site's crawl surface | 1,949 |
| background articles | 184 |
| newest analysis | 2026-09-23 04:17 UTC |
| oldest analysis | 2026-08-03 |
| analyzed in August / September | 1,154 / 1,157 repos |
| repos with zero records | 174 |
| records per repo | median 45, p90 553, p99 3,019, max 5,976 |
| languages | C#, Go, PHP, Ruby, Rust, TypeScript, Java, JavaScript, Python at 228–278 repos each |

Every repo is past `backfill-after-days 30`. By the pipeline's own rule the
whole corpus is due a recrawl.

Per-record age is worse than the per-repo stamp shows. An incremental rescan
restamps a repo without rewriting its records, and in a sample of eight live repo
files about 40% of records were thin stubs carrying August dates under a
September repo stamp (clap 08-18, serilog 08-04, typecho 08-21). **[verified on
the sample; not measured corpus-wide — that needs the production database.]**

### What the dataset is missing [verified while building the search test set]

Building 99 real-world error strings for well-known libraries meant finding the
record each should hit. For a striking number there is none:

- `axios/axios` (25 records): no "Request failed with status code", no
  "timeout of …ms exceeded", no "Network Error".
- `clap-rs/clap` (28): none of its argument errors ("unexpected argument",
  "required arguments were not provided").
- `sqlalchemy/sqlalchemy` (113), `square/okhttp` (23), `guzzle/guzzle` (279),
  `prisma/prisma` (171): none of the messages people search for.
- `django/django` (626): no "matching query does not exist".
- `nodejs/node` (641): mostly vendored code — npm, gyp, ICU, undici — and none
  of `ERR_MODULE_NOT_FOUND`, `ERR_REQUIRE_ESM` or "Cannot find module".
- `spring-projects/spring-boot`: 92 records from 4,369 source files.

Another 5,365 records (1.1%) have a message with no literal text at all — `{e}`,
`${err}`, `%s`, `%w: %q`. These are coverage and scope problems that only a
re-analysis fixes, and they are concentrated in exactly the libraries a visitor is most
likely to arrive with. That is the case for batch 20 below.

### The backlog [verified against `docs/blitz-corpus.txt`]

The corpus lists 2,592 repos. 281 have never been published. Their HEAD trees
were read on 2026-11-09 (no clone of file contents):

| group | repos | source files | file |
|---|---|---|---|
| 5–400 source files | 138 | 17,130 | `docs/restart/10-backlog-small.txt` |
| 401–3,000 | 88 | 101,492 | `docs/restart/11-backlog-mid.txt` |
| 3,001–12,000 | 44 | 223,123 | `docs/restart/12-backlog-large.txt` |
| over 12,000 | 7 | 375,664 | `docs/restart/19-backlog-held.txt` |
| under 5 | 4 | — | same file |

Why each was never published — failed, never reached, or analyzed to zero
records — is in the production queue table and not in the repo.
**[could not determine]**

### Where the pipeline stopped, and why

- **Last model and provider [verified]:** `zai-coding-plan/glm-5.3-flash` on
  every phase since 2026-08-28, through `opencode acp --pure`, with full
  `glm-5.3` as verify fallback, escalation and curate
  (`configs/blitz-glm-k3.kdl`). `provider-max-concurrent` was cut from 10 to 4
  on 2026-09-07 after the recording proxy showed 59.1% of requests at 10 were
  429s against 0.4% at 4.
- **Last signs of trouble [verified]:** on 2026-09-22 the proxy showed 17% of
  requests rate-limited since 09-20, at the gate that had measured 0.4% two weeks
  earlier (`docs/tag-consolidation-2026-09-22.md`). The last analysis is the next
  morning. On 2026-09-25 the host was withdrawn from Google with a per-bot
  noindex after GSC showed the August de-indexing was permanent (commit 5c336ce).
- **Why it stopped: not recorded anywhere in the repo.** No commit, doc or
  comment says. The two facts above are the evidence; whether the z.ai plan
  lapsed, was throttled, or the scan timer was stopped by hand after the Google
  decision is something only the production host or Andy can say. The reason
  matters: if the z.ai plan still works, it is by far the cheapest way to run
  this (decision 1).
- **What it cost: not recorded either.** The repo holds no token or billing
  log. What it does hold is in section 3.
- **Open work the stop left behind [verified]:** the family-taxonomy
  classification (`errlookup tags classify`, about $105 on the TypeSafe API, not
  either of these plans) was measured on a read-only copy and never applied;
  proposal v2 is unmeasured; 26 duplicate background articles need a redirect
  path; the `counts` prompt directive was recommended "not yet";
  `docs/verify-debt-2026-08-16.txt` lists repos whose verify pass was skipped.

### This machine is not the scan host [verified]

The drain ran on `beagle-ab`: its systemd units, `~/.local/state/errlookup` logs,
proxy snapshot and the SQLite database are there. None of that was read for this
plan. The checkout this was written in (`beagle-Inspiron-5502`) has no database,
no logs and no units. It does have opencode 1.19.4 with stored credentials for
both `opencode-go` and `cline-pass`. **Whether `beagle-ab` has those two
credentials is unknown** (decision 2).

---

## 2. What a restart needs to scan

In priority order. "Records" for work not yet done are estimates from what
published repos of the same size carry today — the low figure uses each size
bucket's median, the high its mean.

| # | work | repos | records | list | flags |
|---|---|---|---|---|---|
| 0 | calibration: the three comparison repos, once per bulk config | 3 × up to 4 | ~220 per run | `00-calibration.txt` | `--force`, throwaway DB |
| 1 | backlog, small | 138 | 4,100–9,100 | `10-backlog-small.txt` | |
| 2 | flagship refresh | 72 | 11,800 today | `20-refresh-flagship.txt` | `--force` |
| 3 | backlog, mid | 88 | 17,800–33,200 | `11-backlog-mid.txt` | |
| 4 | review pass over the most-read pages | — | a few hundred | from `report-top-pages.sh` | |
| 5 | flagship refresh, large | 18 | 9,100 today | `21-refresh-flagship-large.txt` | `--force`, one at a time |
| 6 | backlog, large | 44 | 18,100–38,400 | `12-backlog-large.txt` | decide first |
| — | held: 7 giants, 4 near-empty | 11 | — | `19-backlog-held.txt` | not planned |
| — | everything else: 2,221 published repos | 2,221 | ~483,000 | — | **not affordable on these plans** |

`--force` matters for the refresh rows. Without it a published repo whose HEAD
has moved gets an *incremental* rescan, which re-analyzes only changed hunks and
carries every old thin record forward unchanged; with it the repo is re-analyzed
in full by the current pipeline, which is the point.

The refresh rows will change page counts in both directions. The 2026-09-11
pre-deploy run replaced 214 thin records with 229 healthy ones across seven
repos, but clap went 28 → 22 and rouge 25 → 21. Slugs of surviving records are
kept, so URLs do not churn.

**Do not let an ordinary drain loose on these accounts.** `scan-and-export.sh`
seeds all 2,592 repos, works three imports to one rescan until the queue is
empty, and tops the queue up with 50 recrawls each time it restarts. On a plan
that meters dollars that is the whole month's allowance spent on whatever was at
the head of the queue. Every command below uses `scan --only`.

---

## 3. Volume: requests and tokens per library

The repo has no token logs, so this was measured offline: the real candidate
extractor (lci 0.10.5) and the real prompt builders, with production's settings
(batch 10, source window 6, call facts, the flash directive, the 112-family
list), over 17 cloned repos. No model was called. Scripts and raw results are in
the session scratchpad, not the repo; the method is reproducible from this
section.

### How a repo spends calls [verified from code]

```
calls = scope (0 or 1)
      + ceil(candidates / 40)        discovery
      + ceil(discovered sites / 10)  analysis (explain + defend, one call)
      + verify: ceil(gapped records / 200), up to two rounds, 0 if no gaps
      + escalate: ceil(still-undocumented / 200)
```

Each call is one `opencode acp` session, and a session is several HTTP requests:
the model reads the prompt, calls the write tool, and finishes. One `ping` was
measured at 4 requests (2 succeeded, 2 were 429s). opencode's system prompt and
tool schemas cost about 8,900 tokens on every one of those round trips —
**[verified from `acp.ts` comments]** — which is why billed input is several
times the prompt the pipeline writes.

Prompt sizes **[measured]**: discovery 2,371 characters fixed plus ~668 per
candidate (about 7k tokens for a full batch of 40); analysis 5,581 fixed plus
~660 per site (about 3k tokens per batch of 10); scope 2–14k characters. Output
**[measured on 290 live records]**: 2,427 characters of JSON per analyzed site,
221 per discovered site.

### Per library [measured prompts; "scaled" rows use documented site counts]

| repo | source files | candidates | calls: scope + discovery + analysis | prompt tokens | output tokens |
|---|---|---|---|---|---|
| expressjs/express | 7 | 15 | 0 + 1 + 2 | 7k | — |
| spf13/cobra | 19 | 28 | 1 + 1 + 3 | 14k | — |
| filp/whoops | 37 | 21 | 1 + 1 + 2 | 15k | 11k |
| serilog/serilog | 113 | 34 | 1 + 1 + 4 | 21k | 22k |
| clap-rs/clap | 124 | 136 | 1 + 4 + 4 | 36k | 26k |
| xyflow/xyflow | 256 | 16 | 1 + 1 + 2 | 9k | 11k |
| typecho/typecho | 252 | 111 | 1 + 3 + 9 | 78k | 59k |
| rouge-ruby/rouge | 329 | 44 | 1 + 2 + 3 | 15k | 15k |
| exo-explore/exo | 337 | 429 | 1 + 11 + 11 | 117k | 70k |
| tokio-rs/tokio | 487 | 331 | 1 + 9 + 11 | 96k | 69k |
| fastapi/fastapi | 560 | 174 | 1 + 5 + 6 | 48k | 37k |
| nestjs/nest | 1,170 | 306 | 1 + 8 + 12 | 90k | 76k |
| OpenFeign/feign | 308 | 220 | 1 + 6 + ≤22 | ≤108k | — |
| nginx/nginx | 411 | 2,562 | 1 + 65 + ≤257 | ≤1.13M | — |
| apache/dubbo | 2,390 | 2,000 | 1 + 50 + ≤200 | ≤1.09M | — |
| bytebase/bytebase | 3,023 | 6,717 | 1 + 168 + ≤672 | ≤3.25M | — |

Rows with "≤" are upper bounds that treat every candidate as a discovered site;
candidates here are before the model's scope excludes, which cut them further
(110 of fastapi's 174 sit in `docs_src/` and `scripts/`). Source-file count
predicts cost badly — candidates per source file run from 0.06 to 35 — and the
cost is heavy-tailed: one bytebase is worth four hundred express.

Ratios over the ten repos with documented outcomes: 37% of candidates become
discovered sites, 76% of sites become records, and a record costs 0.6–1.8k
prompt tokens and about 0.23 calls.

### Per record, in dollars — the number everything else depends on

Two independent readings, and they disagree:

1. **From the token model [estimate]:** at glm-5.3-flash's metered price
   ($0.15 in, $0.50 out per 1M), counting the agent overhead on every round trip
   and no reasoning tokens: about **$0.001–0.0015 per record**.
2. **From the one bill the repo records [verified figure, estimated scaling]:**
   the 2026-09-10 evaluation spent **$0.36** on OpenCode Go for two fastapi bulk
   runs (42 records) plus two 9-record review passes. Attributing all of it to
   the bulk runs is an upper bound: **$0.0086 per record**.

The gap is most likely reasoning tokens, which are billed as output and which
the token model cannot see, plus agent round trips beyond the two assumed. This
plan uses **$0.001 / $0.003 / $0.009** as low / middle / high and treats
measuring it as the first job.

### What that makes the work cost [estimate]

| work | records | low | middle | high |
|---|---|---|---|---|
| calibration, one bulk config | ~220 | $0.2 | $0.7 | $2 |
| backlog, small | 4,100–9,100 | $4 | $20 | $82 |
| flagship refresh | 11,800 | $12 | $35 | $106 |
| backlog, mid | 17,800–33,200 | $18 | $77 | $300 |
| flagship refresh, large | 9,100 | $9 | $27 | $82 |
| backlog, large | 18,100–38,400 | $18 | $85 | $345 |
| **phases 1–3 together** | ~34,000–54,000 | **$34** | **$132** | **$488** |
| full corpus re-scan | 504,000 | $504 | $1,500 | $4,500 |

For scale: the z.ai drain's last two weeks averaged 52 repos and 12,900 records
a day **[verified from the live dataset's analysis dates; includes cheap
incremental rescans]**.

---

## 4. The two subscriptions

### OpenCode Go

| | | |
|---|---|---|
| price | Go $10/mo; Go Plus $40/mo; Go Teams $20/member | [docs] |
| quota unit | dollars of usage at list token prices, **per model** | [docs] |
| windows | "5-hour — 20% of the monthly limit; weekly — 50%; and monthly — 100%" | [docs] |
| rolling or fixed | not documented; the client names the meters `rolling`, `weekly`, `monthly` | [source] |
| per-minute or concurrency limit | not documented | — |
| at the limit | HTTP 429 `GoUsageLimitError`, `limitName: "5 hour"`, a `retry-after` header; opencode treats it as non-retryable | [source] |
| real-money fallback | "Extra Usage" on the Go page falls back to pay-as-you-go balance; auto-recharge can buy credits. A `$0` workspace budget blocks it. | [docs] |
| remaining quota | console billing drawer; `/usage` in the TUI; per response `usage.opencode.allowance` | [docs] |
| automation | Console API "lets your scripts and integrations call models"; personal keys are "Best for: Your own scripts and harnesses" | [docs] |
| the catch | "designed for OpenCode and other coding agents that produce similar types of requests. Traffic is monitored for abuse"; ToS forbids "unreasonable load" and multiple accounts "to circumvent usage limits" | [docs] |
| privacy | GLM, Qwen: not used for training, 0 days retention. DeepSeek: 0 days under an agreement "valid through November 30, 2026", and needs Regions = Global | [docs] |

The limits that matter, on the Go plan (Go Plus in brackets):

| model | per 1M in / out / cached | monthly | weekly | 5-hour |
|---|---|---|---|---|
| glm-5.3-flash | $0.15 / $0.50 / $0.03 | $60 ($180) | $30 ($90) | $12 ($36) |
| deepseek-v4.1-flash | $0.15 / $0.60 / $0.003, **doubled 01–04 and 06–10 UTC Mon–Fri** | $100 ($200) | $50 ($100) | $20 ($40) |
| qwen3.8-flash | $0.15 / $0.47 / $0.016 | $30 ($90) | $15 ($45) | $6 ($18) |
| glm-5.3 | $1.40 / $4.40 / $0.26 | $15 ($120) | $7.50 ($60) | $3 ($24) |

**The September doc in this repo is out of date on three points [docs]:**
DeepSeek V4.1 Flash is a $100 limit, not $15; there is a weekly window, which the
doc did not mention; and the docs moved to `opencode.ai/docs/console/go/`, with
the base URL now `opencode.ai/inference/go`.

The docs' own request estimates (6,320 requests per 5 hours on glm-5.3-flash,
43,330 on DeepSeek) assume interactive sessions with 55–71k *cached* tokens per
request. A batch of fresh sessions caches far less. Budget from the dollar caps.

The three bulk models are metered separately, so one $10 subscription carries
**$190 a month** of bulk work if all three are used, **$470** on Go Plus.

**Local state [verified]:** the opencode config on this machine defines
`opencode-go`, `opencode-go-2` and `opencode-go-3`, the same endpoint under three
names, and only the first has a stored key. A backup of the credential store is
named `auth.json.bak-20261017-goexpired`. Two readings follow, both to confirm
with Andy: the Go subscription lapsed around 2026-10-17 and may need renewing;
and three Go workspaces were at least considered. Subscriptions are per
workspace and one person can own several **[docs]**, but stacking them to
multiply an allowance is what the multi-account clause is aimed at. This plan
assumes **one** Go subscription.

### ClinePass

| | | |
|---|---|---|
| price | $9.99/mo, one tier, personal accounts only | [docs] |
| quota unit | dollar-equivalent usage at reference token prices — "2-5x the API rate limits of standard access" | [docs] |
| windows | "5-hour rolling window", "Weekly — your usage over the calendar week", "Monthly — … the calendar month" | [docs] |
| **size of any window** | **not published**, in dollars, tokens or requests | — |
| per model or pooled | not documented | — |
| at the limit | "You have reached your 5-hour Clinepass limit. The limit resets in 5h, please try again later." | [source] |
| real-money fallback | none for `cline-pass/` model ids; the same key spends Cline credits only on other model ids | [docs] |
| remaining quota | `app.cline.bot/dashboard/subscription`; no documented API | [docs] |
| automation | "You can use ClinePass models from your own scripts, apps, or automation through the Cline API" | [docs] |
| the catch | ToS §2.2 forbids automated access faster than "a human can reasonably produce … by using a conventional on-line web browser" and "unreasonable or disproportionately large load"; limits may change without notice | [docs] |

The only public evidence of size is one unanswered user report (cline/cline
issue 13707): about 4.5M input tokens on kimi-k3 exhausted the 5-hour *and* the
weekly window, with the monthly at 56%. At kimi-k3's reference price that is
roughly $13 a week and $24 a month. **This is an anecdote, not a limit**; it is
the reason this plan gives ClinePass the low-volume roles and treats its first
bulk session as a measurement.

### What each offers that the repo already evaluated [verified]

Both are checked against `opencode models` on this machine.

| model | on Go | on ClinePass | evaluated for | result |
|---|---|---|---|---|
| glm-5.3-flash | yes | yes | every phase; production since 08-28 | tuned (effort high, batch 10, directive): **22 / 107 / 88** records on fastapi / nest / tokio, against glm-5.2's 18 / 82 / 47. Review at effort low: **7 good / 1 improved / 1 defective**, 2 fields patched, 27 s a record, the safe verdict on the grpc-go record |
| deepseek-v4.1-flash | yes | yes | bulk and review, **fastapi only** | bulk: **19** records from 23 sites, 4 rejects (fewest measured), no failed batch, verify with no gaps, 2.9 min. Review: 2 / 6 / 1, 11 fields patched, 24 s; correct on grpc-go; not adopted |
| qwen3.8-flash | yes | **no** | bulk and review, **fastapi only** | bulk: **23** records from 31 sites, 399 doc chars, 4.2 solutions, 5.0 tags — richest measured — at 9.8 min. Review: **disqualified**, rewrote five fields of a record it had diagnosed as unfixable |
| glm-5.3 | yes | yes | bulk (08-14), review (08-16) | bulk: lost to glm-5.2 (82% defense coverage). Review: 4 / 5 / 0 and rewrote the grpc-go record. Kept only as verify fallback, escalation, curate |
| glm-5.2 | yes | removed | bulk baseline | superseded |

Two things the evaluations did not settle. The Go models were measured on one
repo, and the doc itself says "one repo is a screen, not a decision" and "nest
and tokio should simply be run". And that doc's follow-up called both Go models
"the models we cannot afford" — a judgement made against a $15 DeepSeek limit
that is now $100.

---

## 5. Running it on the two accounts

### What can and cannot be split [verified from code]

- A config routes **roles** to providers: bulk (scope, discovery, analysis,
  verify) to one, and review, verify fallback, escalation and curate to others.
  Two accounts can share one drain that way. One role cannot be split across two
  accounts.
- The provider gate is machine-wide and shared by every provider, and two drains
  on one database is unsafe (each start reclaims the other's running rows). So:
  **one drain at a time, one database, the account chosen per session by config.**
- The spent-window hold is process-wide. If the secondary account's window is
  spent the whole session stops, which is the safe direction.

### The split

| role | account | model | why |
|---|---|---|---|
| bulk | OpenCode Go | one of glm-5.3-flash, deepseek-v4.1-flash, qwen3.8-flash per session | the only place with a known, large allowance; three separately metered pools |
| review | ClinePass | glm-5.3-flash, effort low | the measured review winner; one record a call, small volume |
| verify fallback | ClinePass | glm-5.3-flash, effort high | a fallback on the bulk account shares its spent window |
| escalate, curate | ClinePass | glm-5.3 | production's choice for both; rare |
| bulk, when Go is spent | ClinePass | glm-5.3-flash | same model and recipe as the Go GLM config, so records are one generation |

### The config files [committed, never run]

| file | bulk on | notes |
|---|---|---|
| `configs/restart-go-glm.kdl` | `opencode-go/glm-5.3-flash` | production's recipe on a new vendor. Run this first: it changes one thing. |
| `configs/restart-go-deepseek.kdl` | `opencode-go/deepseek-v4.1-flash` | largest allowance; holds through both peak windows |
| `configs/restart-go-qwen.kdl` | `opencode-go/qwen3.8-flash` | richest output, smallest allowance; bulk only |
| `configs/restart-clinepass.kdl` | `cline-pass/cline-pass/glm-5.3-flash` | verify fallback crosses to Go |

All four start at `provider-max-concurrent 2` (production's 4 was tuned to
z.ai's rate limit and says nothing about these), keep production's batch size,
source window and call facts, and ship the recording proxy **off** with its
upstream filled in. `packages/pipeline/tests/config.test.ts` checks that every
route resolves, that the verify fallback is on the other vendor, that review
never routes to Qwen, and that no proxy block inherits the z.ai upstream.

**[assumption]** in these files: that Go and ClinePass honour
`reasoningEffort` for GLM the way z.ai does; that the doubled model id
`cline-pass/cline-pass/…` is what the pipeline should pass (it is what opencode
lists); that the proxy upstreams are right. Phase 0 checks all three.

### Staying inside the windows

A model's allowance on Go is exactly five 5-hour windows a month, and a week may
use two and a half. So:

- **Pacing rule: no bulk model uses more than 25% of its monthly limit in a
  week.** That lasts the month and stays under the weekly cap with room to spare.
- **Default calendar: one session per model per week**, on different days, so a
  hold on one does not block the next:

  | day (start after 10:00 UTC) | config | budget |
  |---|---|---|
  | Saturday | `restart-go-deepseek.kdl` | up to $20–25 |
  | Monday | `restart-go-glm.kdl` | up to $12–15 |
  | Wednesday | `restart-go-qwen.kdl` | up to $6–7.50 |
  | Thursday, fortnightly at first | `restart-clinepass.kdl` | unknown — read the dashboard before and after |

  DeepSeek goes on Saturday because its weekday peak hours double the meter; the
  config also holds through 01–04 and 06–10 UTC on weekdays by itself.
- **A session ends on whichever comes first:** the list is finished; the account
  refuses a call (the pipeline writes `provider-hold-until` and stops claiming);
  or `max-runtime-minutes` (240). There is no dollar meter in the pipeline. The
  list is the budget: **size each session's list from the measured cost per
  record** so that it comes to about one 5-hour window.
- **After every session, read the console** and write down the dollars each
  model used and the records it produced. That log is the plan's real schedule.

What the default calendar buys per month, on one Go subscription, all three bulk
models, ClinePass on the side roles:

| cost per record | records / month | phases 1–3 (34–54k records) take |
|---|---|---|
| $0.001 | ~165,000 | under two weeks |
| $0.003 | ~55,000 | about a month |
| $0.009 | ~18,000 | two to three months |

On Go Plus multiply the first column by about 2.5.

If the calibration shows a session cannot spend a window in 240 minutes — which
is what the low estimate implies — throughput is the limit, not money: raise
`provider-max-concurrent` one step at a time, watching the 429 share, exactly as
`docs/provider-proxy-2026-09-07.md` describes.

### Guard rails before the first call

1. **Go console:** subscription active; **Extra Usage off**; auto-recharge off,
   or a `$0` budget on the workspace; Regions = Global if DeepSeek will be used.
   This is the only way this plan can spend real money, and the task that
   produced it was told to spend none.
2. **Cline dashboard:** subscription active; note the three usage percentages.
3. **Scan host:** `sudo systemctl stop errlookup-scan.timer` and confirm no
   drain holds the lock. The timer and the watchdog both launch
   `scan-and-export.sh` with the z.ai config and the whole corpus.
4. **Back up the database** (`scripts/backup-db.sh`) before the first session
   that writes to it.

---

## 6. Phases, with the exact commands

All from the repo root on the scan host, with the code from this branch.

### Phase 0 — prove the path and measure the cost (about $2–8)

```sh
# 0a. State of the production queue, before anything changes it.
sqlite3 -readonly packages/pipeline/data/errlookup.db \
  "select status, count(*) from queue group by 1;
   select status, count(*) from repositories group by 1;"

# 0b. One call per account. `ping` prints "ok (Ns)" or the provider's refusal.
ERRLOOKUP_CONFIG=configs/restart-go-glm.kdl \
  pnpm --filter @errlookup/pipeline dev ping --provider bulk
ERRLOOKUP_CONFIG=configs/restart-go-glm.kdl \
  pnpm --filter @errlookup/pipeline dev ping --provider cp-review
# Then check opencode's log (its data dir, ~/.local/share/opencode/log) for the
# bulk call's `model.variant`: it should say high. If it does not, the effort
# pin is not reaching Go.

# 0c. The three comparison repos, into a throwaway database, once per config.
for c in go-glm go-deepseek go-qwen clinepass; do
  ERRLOOKUP_DB=$PWD/packages/pipeline/data/restart-cal-$c.db \
  ERRLOOKUP_LOG_DIR=$HOME/.local/state/errlookup-cal-$c \
    scripts/restart-session.sh configs/restart-$c.kdl docs/restart/00-calibration.txt --force
  # read the console: dollars used on this model -> write it down
done

# 0d. Compare.
for c in go-glm go-deepseek go-qwen clinepass; do
  ERRLOOKUP_DB=$PWD/packages/pipeline/data/restart-cal-$c.db \
    pnpm --filter @errlookup/pipeline dev quality --summary
done
```

Run 0c one config at a time and read the console between runs; the dollar delta
divided by the records produced is the cost per record for that model.

**Gate to pass before a config takes corpus work:**

| check | pass |
|---|---|
| batches | no failed analysis batch; no `UNRESOLVED` records |
| verify | "no gaps — provider calls skipped", or gaps closed in one round |
| records | fastapi ≥ 19, nest ≥ 90, tokio ≥ 75 (within about 15% of tuned flash's 22 / 107 / 88) |
| `quality --summary` | flagged ≤ 10% of records, nothing noindexed for `thin` |
| limit handling | if a window ran out: the log says `provider quota spent — holding relaunches until …`. If it instead shows `FAILED` lines in a row and the breaker, the refusal text was not recognised — stop and fix `usageLimitResetAt` before any further session |
| cost | dollars per record written down |

A config that fails stays out of the rotation. glm-5.3-flash on Go is expected
to pass (same model as production); the other two are the open question.

### Phase 1 — the small backlog

```sh
scripts/restart-session.sh configs/restart-go-deepseek.kdl docs/restart/10-backlog-small.txt
```

Re-run the same command each session. Finished repos are skipped at the cost of
one `git ls-remote` each; the session continues down the list. Use whichever
passing config has the most allowance left that week.

### Phase 2 — the flagship refresh

```sh
scripts/restart-session.sh configs/restart-go-glm.kdl docs/restart/20-refresh-flagship.txt --force
```

`--force` re-analyzes every listed repo each time the command runs, so **trim
finished repos off the top of a copy of the list between sessions** — otherwise
the next session pays for them again. `--force` also bypasses the per-repo phase
checkpoints, so a forced repo that is killed mid-way starts over; that is one
more reason to keep forced lists short and ordered smallest first.

### Phase 3 — the mid backlog

```sh
scripts/restart-session.sh configs/restart-go-qwen.kdl docs/restart/11-backlog-mid.txt
```

### Phase 4 — review what people read

```sh
# needs Cloudflare credentials; prints path<TAB>requests<TAB>class
scripts/report-top-pages.sh 30 200 | cut -f1 \
  | sed 's|^|https://errors.standardbeagle.com|' > /tmp/top-pages.txt
ERRLOOKUP_CONFIG=configs/restart-go-glm.kdl \
  pnpm --filter @errlookup/pipeline dev review --dry-run $(head -20 /tmp/top-pages.txt)
# read the verdicts; then the same without --dry-run, in slices
```

Review routes to ClinePass in every restart config. A `defective` verdict is
never patched; collect those and re-analyze their repos with `--force`.

### Phases 5 and 6

`21-refresh-flagship-large.txt` and `12-backlog-large.txt`, same commands, one
repo at a time for the former. Decide on these after phase 1–3 have produced a
measured cost.

---

## 7. Quality gates and review passes

What already exists and runs without being asked **[verified]**:

- **Validation at assembly.** A record that fails the schema is rejected, and
  the reasons are logged per repo.
- **Verify.** Any record with documentation under 200 characters, no solutions,
  no source or no defense goes back to the model, up to two rounds; what is
  still undocumented gets one pass on full glm-5.3; what survives that is logged
  as `UNRESOLVED` and published noindexed.
- **Indexability.** A page is offered to crawlers only if it is canonical and
  not thin; a repo is admitted to the crawl surface seven days after its first
  publish.
- **`errlookup quality`.** Flags thin, short-doc, no-solutions, generic-slug,
  opaque-slug, duplicate and no-source records, with no model call.

What the restart adds, because mixing three bulk models in one corpus is new:

1. **Per-session quality line.** After each session:
   `pnpm --filter @errlookup/pipeline dev quality --summary`, logged beside the
   dollars. A model whose flagged share drifts above 10% leaves the rotation.
2. **Spot review of each new model's first corpus session.** Twenty records,
   `review --dry-run`, read by a person. The comparison docs judged these models
   on one repo; this is the second data point before they write a tenth of the
   corpus.
3. **The search test set as a coverage check.** `packages/schema/tests` carries
   99 real error strings with the record each should find. After the flagship
   refresh, the libraries listed in section 1 should have records to add to it.
4. **Publish in slices.** Let the publisher ship phase 1 and look at ten new
   repo pages before starting phase 2.

Not on these accounts: `errlookup tags classify` (the family taxonomy) uses the
TypeSafe API and its own key, about $105 for the corpus. New records get a
family only from content rules (about 5%) until it runs. That is decision 6.

---

## 8. Failure handling and resumability

**[verified from code unless marked]**

| what happens | what the pipeline does | what to do |
|---|---|---|
| account window spent | recognises z.ai's wording, and — new, **from vendor source, never seen live** — Go's `GoUsageLimitError` / "OpenCode Go 5 hour usage limit reached" and ClinePass's "reached your 5-hour Clinepass limit … resets in 5h". Stops claiming, writes `provider-hold-until`, exits. | Nothing until the stated time. `restart-session.sh` refuses to start before it. |
| window spent, wording *not* recognised | each repo fails and takes a 24 h cooloff; five in a row trip the breaker and the session ends | Read the log's `FAILED` reason, add the wording to `usageLimitResetAt`, `errlookup reset --failed` is **not** the fix (see below) |
| rate limit (429 text) | 30 s pause, one retry; batches are not split on quota-shaped errors | If it recurs, lower `provider-max-concurrent` |
| a call times out | not retried; discovery and verify halve the batch, analysis halves once | Normal. Many in a row means the model is stalling — stop the session |
| a batch fails | analysis: the batch's sites are dropped and the repo still publishes; discovery: if *every* batch fails the repo is failed, not published empty | Check the funnel line in the log |
| session killed | finished phases and finished discovery/analysis batches are checkpointed per repo and commit; verify progress, the clone and in-flight calls are lost. Under `--force` checkpoints are bypassed and the repo starts over | Re-run the same command |
| repo's HEAD moves between sessions | checkpoints are keyed by commit, so that repo starts over | Unavoidable; small |
| the other account is down | verify falls back to it and fails over; review simply fails | Run review later |
| host out of disk or memory | infra-shaped failures requeue with more of the machine to themselves, then fail | `ERRLOOKUP_MIN_FREE_GB`, default 10 |

Three cautions:

- **`reset --failed` deletes records.** It clears every repo whose status is
  `failed`, and given a repo name it clears that repo even if published. It is
  not a retry button.
- **`--only` parks other queued rows** as `skipped`. The next ordinary seed
  (any run of `scan-and-export.sh`) brings them all back. That is by design, and
  it is also why the timer must stay stopped.
- **Queue attempts are counted and never capped.** A repo that fails every time
  comes back every 24 hours. On a metered account, remove a repeat offender from
  the list by hand.

The watchdog, the hourly probe and the scheduled drain are all z.ai-shaped
(default config, whole corpus). Leave them off for the restart; the session
script replaces them.

---

## 9. Publishing

**[verified from the scripts]** Publishing is separate from scanning and already
automated on the scan host:

1. `scripts/publish-if-changed.sh` (hourly cron, at most one publish per four
   hours) notices that the newest analysis timestamp moved, requires a clean
   `main`, fast-forwards it, and runs:
2. `errlookup export` — the whole dataset, atomically, into versioned static
   JSON. It holds everything in memory: it needed a 16 GB heap at 384k records.
   **Whether 16 GB still suffices at 504k is not known**; the production host
   has 47 GB, this laptop has 30.
3. `scripts/deploy-site.sh` — builds the site, refuses fewer than 1,000 pages,
   deploys to Cloudflare Pages with wrangler, purges the zone cache for the host
   (a failed purge fails the deploy), then runs the smoke test.
4. IndexNow submission and the GSC sitemap sync, both non-fatal.

So after a session the new records ship on their own, **if the publisher's cron
is still installed on the scan host and its Cloudflare credentials still work**.
Neither was checked. To publish by hand: `scripts/publish-if-changed.sh`.

Two things the restart changes for publishing:

- **The search index format gained an optional file and a new tokenization**
  (`search/repos.json`; entries indexed by the head of their template). The site
  and the MCP read both old and new datasets. An export from this branch is what
  turns the new search quality on; until then the site runs the new ranking on
  the old index (see the progress notes for both numbers).
- **Google is still told not to index the host** (commit 5c336ce). The restart
  improves pages Bing and AI crawlers can see; whether to lift the Google
  noindex is decision 5.

The MCP package publishes only from a `mcp-v*` tag, not from a push to `main`.
A push to `main` *does* reach production: the scan unit and the publisher both
pull before they run.

---

## 10. What is verified and what is assumed

**Verified** (read directly during this work)

- Dataset size, dates, per-repo counts; the 281 never-published repos and their
  tree sizes; the missing flagship errors.
- Pipeline behaviour: phases, call formula, retries, splits, checkpoints, queue
  order, breaker, publishing steps and gates — from the code.
- Prompt sizes and candidate counts for 17 repos — measured with the real code.
- The model comparison results — from `docs/`.
- Which models each plan exposes to opencode on this machine, and that both
  credentials exist here.
- The new code: tests cover limit recognition (against the vendors' strings),
  `--only`, peak windows, and the four configs' routing.

**From provider documentation, 2026-11-09** — prices, per-model limits, window
percentages, peak hours, Extra Usage, the automation allowances and the ToS
clauses. "Usage limits may change" is in Go's own docs.

**From vendor source or a single user report, not documentation** — the wording
and status of both plans' limit refusals; that Go's windows are rolling; the
ClinePass window-size anecdote.

**Estimates** — every records, calls, tokens and dollars figure for work not
yet done. The cost per record carries a ninefold range.

**Assumptions that phase 0 tests**

1. opencode can drive both plans headless under `acp --pure` with the stored
   credentials, on the scan host.
2. `reasoningEffort` reaches GLM on Go and ClinePass.
3. The spent-window refusals read as the vendor sources say.
4. glm-5.3-flash behaves on Go and ClinePass as it did on z.ai.
5. A batch workload of this shape is acceptable use under both plans' abuse
   clauses. Both explicitly allow scripts; both reserve the right to throttle.
   Starting at concurrency 2 and one session a day is partly for this.

**Could not determine**

- Why the scanner stopped, and what z.ai cost.
- The production queue: what failed, what is half-done, how old each record is.
- ClinePass's window sizes; either plan's per-minute limits.
- Whether the Go subscription is currently active.
- Export memory at the current corpus size.

---

## 11. Decisions for Andy

1. **Is the z.ai plan gone for good?** If it can be renewed, it is the cheap
   path for the bulk of the corpus and these two plans become the review and
   fallback seats. Everything above assumes it is gone.
2. **Where does the restart run?** On `beagle-ab`, where the database, units and
   Cloudflare credentials are — which needs the two opencode credentials there —
   or on another machine with the database restored from the B2 backup. One
   database, one place.
3. **One Go subscription, Go Plus, or several workspaces?** One Go gives ~$190 a
   month of bulk metering; Go Plus ($40) gives $470 and is the sanctioned way to
   get more. The local config suggests three Go workspaces were considered; the
   ToS clause on multiple accounts "to circumvent usage limits" makes that the
   risky way. Recommendation: one Go for phase 0 and 1, then decide on Plus from
   the measured cost.
4. **Is a mixed-model corpus acceptable?** Using all three Go pools means
   records written by GLM, DeepSeek and Qwen side by side. The alternative —
   glm-5.3-flash only — is one consistent generation at $60 a month plus
   whatever ClinePass allows, a third of the throughput. Recommendation: decide
   after phase 0, on the nest and tokio numbers.
5. **Scope: what is the restart for?** With Google de-indexed since August and
   the corpus unaffordable to refresh in full, the plan above optimises for the
   libraries people paste errors from, and for search and MCP answers rather
   than page count. If the goal is instead to regain Google, the work is
   different (lift the noindex, fix thin pages first) and so is the order.
   Related: phases 5 and 6, and the 2,221 repos this plan never touches.
6. **The unfinished taxonomy work.** `tags classify` (about $105, TypeSafe API)
   was measured and never applied. New records are mostly unclassified until it
   runs. It is independent of these two plans — run it, or leave families as
   they are.

Smaller, but Andy's: confirm Extra Usage and auto-recharge are off before the
first call; and whether the Go models' training and retention terms are fine
given that the scanned code is all public.
