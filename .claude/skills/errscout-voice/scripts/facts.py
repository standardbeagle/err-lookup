#!/usr/bin/env python3
"""Turn a page's run into the fact sheet the writer works from.

facts.py launch/repro/<owner>/<repo>/<slug> > facts.md

Reads repro.json, files/, run.json (the run) and notes.md (what a person or agent read in the
source, where we were wrong, what was not tested). Nothing else may reach the page.
"""
import json
import pathlib
import re
import sys

d = pathlib.Path(sys.argv[1])
spec, run = (json.loads((d / f).read_text()) for f in ("repro.json", "run.json"))
code = lambda k: (d / "files" / spec[k]["file"]).read_text().strip()
notes = (d / "notes.md").read_text().strip()
terms, notes = notes.split("\n", 1)
errors = [x for x in run["fails"]["output"].splitlines() if re.match(r"^[\w./:]*(Error|Exception|Schema)\b.*:|.*: ERROR: ", x)]
print(f"""PROJECT: {'/'.join(d.parts[-3:-1])}
RAN ON: {', '.join(run['versions'])}
{terms}

FAILS ({spec['fails']['file']}):
{code('fails')}

IT PRINTS:
{re.sub(r'^/\S+:\d+:\d+: ', '', errors[-1]) if errors else run['fails']['output'].strip()[-300:]}

WORKS ({spec['works']['file']}):
{code('works')}

IT PRINTS:
{run['works']['output'].strip()[:600]}
""")
if run["cases"]:
    print("OTHER CALLS WE RAN:")
    for c in run["cases"]:
        print(f"[{c['on']}] {c['call']} gave {c['result']}")
    print()
print(notes)
