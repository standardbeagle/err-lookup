---
name: errscout-voice
description: Write or rewrite an ErrScout error page in the house voice (early curvatureofthemind.com and Standard Beagle posts) with DeepSeek V4.1 Flash or Gemini Helium. Use when drafting launch articles.
---

# ErrScout voice

The pages are written by AI and say so. The voice is there so they're a pleasure to read, not so they pass for something else. What makes a page worth indexing is the run behind it.

One page, one error, one voice. The facts come from a real run. The shape comes from a real random draw. The model only writes the sentences.

## Steps

Paths are relative to this folder. `REPRO` is the page's folder under `site/errscout/launch/repro/`.

0. **Check that people hit it.** Search GitHub issues and Stack Overflow for the message. Open what you find and make sure it's this error and not only the same words. Put one to three links in `seen` in the article's JSON. If you find none, pick another error, however good the reproduction is; `errscout check` lists the pages without a link. An error whose message already says everything rarely needs a page either.
1. **Run it.** `pnpm errscout run <slug>` in `site/` runs the failing and the working script in a clean container and saves the output. No run, no page. Readers will run these scripts on their own machines, so a script only touches what it made: no `flushdb`, no emptying folders, no server left behind. What a run can't record goes in `REPRO/notes.md`: the terms the fix needs, the cause, and a list of observations worth telling, each complete without the others and written as scraps, so the model has to make its own sentences. Anything a reader must not miss, such as a side effect of the fix, goes under CAUSE, because every draft gets all of that and only some of the observations.
2. **Facts.** `python3 scripts/facts.py REPRO > facts.md`. Never edit the result; fix the run or the notes instead. Nothing goes on the page that is not in this file.
3. **Draw.** `python3 scripts/draw.py --facts facts.md --out draw.json --ledger ledger.jsonl`. It picks who the page is addressed to, how it opens, which two or three observations from the notes it tells, in what order, roughly how long it is and which sample passages the model sees. It uses the operating system's random source, because a model asked for variety gives every page the same variety. `--asides` lets about three pages in ten carry a true aside about the authors. It is off by default: judges took those asides for invented ones.
4. **Draft.** `python3 scripts/draft.py --model deepseek|helium --facts facts.md --draw draw.json --others articles/ --out page.md`. The other model reads the draft against the notes. A draft that says something untrue or lacks the fix is thrown away and written again, up to six times.
5. **Check.** `python3 scripts/check.py --facts facts.md --draw draw.json --others articles/ page.md`. `must` lines have to be fixed. `could` lines are recommendations about style; use the ones that make the page better.
6. **Pick what leads.** Set `lead` in the article's JSON by what the reader needs first, not by what the last page did:
   - `diff` when the fix is a line or two
   - `table` when many inputs give this error and the reader has to find theirs: the diff, then the table
   - `code` otherwise: both scripts, one after the other

   Code comes before the explanation on every page. Four judges out of four asked for that when it didn't.
7. **List the fixes.** When the page offers more than one way out, put each in `fixes` in the article's JSON: a `title` that says when it is the right one, the `code` alone and ready to paste, and `shownBy`, the working script's file name or the call from the run that shows it. A fix the run doesn't show needs a new call in the run first.
8. **Hold back what isn't settled.** Nobody reads every page before it goes up, so a draft that `draft.py` exits 1 on is not published. Fix the notes or leave the page out.

## What is essential

- **True.** Code, numbers, messages and causes come from the run and the notes, and nothing else does.
- **Useful first.** The first paragraph has the whole fix.
- **Honest.** Nobody claims an experience they didn't have. Runs are "we". Personal asides come only from `bank/asides.json`. No typos, fake dates or fake doubt, and the "Written by AI" line stays on the page.

Everything else here, in `references/` and in the checker's `could` lines, is a recommendation.

Don't write for AI detectors. The one we tried flagged 11 of 16 original Standard Beagle posts and none of 12 raw model drafts.
