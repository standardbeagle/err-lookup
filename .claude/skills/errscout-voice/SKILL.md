---
name: errscout-voice
description: Write or rewrite an ErrScout error page in the house voice (early curvatureofthemind.com and Standard Beagle posts) with DeepSeek V4.1 Flash or Gemini Helium. Use when drafting launch articles.
---

# ErrScout voice

One page, one error, one voice. The facts come from a real run. The shape comes from a real random draw. The model only writes the sentences.

## Steps

Paths are relative to this folder. `REPRO` is the page's folder under `site/errscout/launch/repro/`.

1. **Run it.** `pnpm errscout run <slug>` in `site/` runs the failing and the working script in a clean container and saves the output. No run, no page. What a run can't record goes in `REPRO/notes.md`: the terms the fix needs, the cause, and a list of observations worth telling, each complete without the others and written as scraps, so the model has to make its own sentences.
2. **Facts.** `python3 scripts/facts.py REPRO > facts.md`. Never edit the result; fix the run or the notes instead. Nothing goes on the page that is not in this file.
3. **Draw.** `python3 scripts/draw.py --facts facts.md --out draw.json --ledger ledger.jsonl`. It picks who the page is addressed to, how it opens, which one or two observations from the notes it tells, in what order, roughly how long it is and which sample passages the model sees. It uses the operating system's random source, because a model asked for variety gives every page the same variety. `--asides` lets about three pages in ten carry a true aside about the authors. It is off by default: judges took those asides for invented ones.
4. **Draft.** `python3 scripts/draft.py --model deepseek|helium --facts facts.md --draw draw.json --others articles/ --out page.md`. The other model reads the draft against the notes. A draft that says something untrue or lacks the fix is thrown away and written again, up to six times.
5. **Check.** `python3 scripts/check.py --facts facts.md --draw draw.json --others articles/ page.md`. `must` lines have to be fixed. `could` lines are recommendations about style; use the ones that make the page better.
6. **Read it.** The check can't tell whether a sentence is true, only whether its code and numbers are in the facts. A person compares every claim with the run before a page is published. An author aside (`"kind": "author"`) needs Andy's yes.

## What is essential

- **True.** Code, numbers, messages and causes come from the run and the notes, and nothing else does.
- **Useful first.** The first paragraph has the whole fix.
- **Honest.** Nobody claims an experience they didn't have. Runs are "we". Personal asides come only from `bank/asides.json`. No typos, fake dates or fake doubt to look human, and the "Written with AI assistance" line stays on the page.

Everything else here, in `references/` and in the checker's `could` lines, is a recommendation.

A detector score is a hint about dull prose. It is not proof of anything, and it is not a promise about Google.
