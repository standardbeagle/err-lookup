# ErrScout

[errscout.com](https://errscout.com) is a small site of error pages, each resting on a run or on a reading of
the project's source. It lives in `site/errscout/` and is built and released apart from ErrLookup
(errors.standardbeagle.com). `site/errscout/launch.ts` describes the files behind a page, and the
`errscout-voice` skill in `.claude/skills/` describes how one is written.

## Changing a page

Text on the site is conversational, down to the headings and the search box. The `errscout-voice` skill says how.

1. Edit the article in `site/errscout/launch/articles/`, or the code in `launch/repro/` followed by
   `pnpm errscout run <slug>`. Commands run from `site/`.
2. `pnpm errscout stamp <slug>` records that the content changed. The build refuses an edit without it.
3. `pnpm errscout check`, then `pnpm build:errscout`.

A page with a run that has several ways out lists them in `fixes`, each with a copy button. `shownBy` names what
proves the fix: the working script, or a call from the run word for word. The check refuses a fix whose call
isn't in the run or still gives the error. A page read from the source has `causes` instead, and their working
code gets the same button.

## Releasing

`scripts/deploy-errscout.sh production`, by hand. Nothing schedules it, and the ErrLookup publisher must not
call it. Look at the test run's own exit code and test count before you merge: a run that never started also
reports no failures.

After a production release the script tells IndexNow which pages are new or changed, compared with the sitemap
that was live before. Unchanged pages are not sent. Google doesn't take part in IndexNow.

## DNS records to keep

- a TXT record that proves the domain to Google Search Console
- a CNAME record that proves it to Bing Webmaster Tools

Removing either one ends the verification.
