#!/usr/bin/env python3
"""Decide a page's shape with the operating system's random source, so the model doesn't.

draw.py --facts facts.md --out draw.json [--ledger ledger.jsonl] [--tags async,types]
draw.py --show draw.json

Every draw is saved, so a page can be rebuilt from its draw. The ledger keeps the last pages'
choices, and a choice used recently is less likely to come up again.
"""
import argparse
import json
import pathlib
import re
import secrets

HERE = pathlib.Path(__file__).resolve().parent.parent
RNG = secrets.SystemRandom()

OPENINGS = {
    "change-this": "Open with the change to make, as an instruction.",
    "what-you-passed": "Open with what the reader most likely wrote, and what it needs to be instead.",
    "message-misleads": "Open with what is really wrong, in the reader's terms and not the message's. The fix is in the second sentence.",
    "it-was-this": "Open in the past tense with what we ran and what turned out to be wrong with it. The fix is in the second sentence.",
    "short-answer": "Open with the fix in one sentence of under twelve words.",
    "check-first": "Open with the one thing to look at in the reader's own code, and what to change if they find it.",
}
# Who the writer is talking to. It moves the rhythm more than any list of habits does.
FRAMES = {
    "colleague": "an email to a colleague who ran into this error and asked about it. You know them, so skip the background they already have",
    "mailing-list": "a reply on the project's mailing list to someone who posted this error and nothing else, so you have to guess a little at their code",
    "notebook": "your own work notes, tidied up just enough that somebody else can follow them",
    "blog": "a post on a personal programming blog, written the same evening you worked it out",
    "forum": "a forum answer, typed in one go",
}
def recent(ledger, key, n=4):
    if not ledger or not ledger.exists():
        return []
    rows = [json.loads(x) for x in ledger.read_text().splitlines() if x.strip()]
    out = []
    for row in rows[-n:]:
        v = row.get(key)
        out += v if isinstance(v, list) else [v]
    return out


def pick(options, used):
    """One option; each recent use makes it four times less likely."""
    options = list(options)
    return RNG.choices(options, [0.25 ** used.count(o) for o in options])[0]


def sample(options, k, used):
    options, out = list(options), []
    while options and len(out) < k:
        o = pick(options, used)
        out.append(o)
        options.remove(o)
    return out


def section(facts, name):
    m = re.search(rf"^{name}[^\n]*:\n(.*?)(?=\n\n+[A-Z][A-Z ,']+(?:\([^)]*\))?:|\Z)", facts, re.S | re.M)
    return m.group(1).strip() if m else ""


def stories(facts):
    """The observations in notes.md, one a line. Each has to make sense without the others."""
    return [x[2:] for x in section(facts, "STORIES").splitlines() if x.startswith("- ")]


def draw(facts, ledger, tags, asides_on=False):
    asides = [a for a in json.loads((HERE / "bank/asides.json").read_text())["asides"] if {"any", *tags} & set(a["tags"])]
    names = sorted(p.stem for p in (HERE / "samples").glob("*.txt"))
    pool = stories(facts)
    told = RNG.sample(range(len(pool)), min(len(pool), RNG.choices([1, 2], [3, 2])[0]))
    return {
        "frame": pick(FRAMES, recent(ledger, "frame")),
        "opening": pick(OPENINGS, recent(ledger, "opening")),
        "stories": told,
        "story_first": RNG.random() < 0.3,
        "words": RNG.randrange(60, 100) + 45 * (len(told) - 1),
        "aside": pick([a["id"] for a in asides], recent(ledger, "aside", 12)) if asides_on and asides and RNG.random() < 0.3 else None,
        "samples": sample(names, 4, recent(ledger, "samples", 4)),
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--facts", type=pathlib.Path)
    ap.add_argument("--out", type=pathlib.Path)
    ap.add_argument("--ledger", type=pathlib.Path)
    ap.add_argument("--tags", default="")
    ap.add_argument("--asides", action="store_true", help="let about three pages in ten carry a true aside about the authors")
    ap.add_argument("--show", type=pathlib.Path)
    a = ap.parse_args()
    if a.show:
        print(a.show.read_text())
        return
    if not a.facts or not a.out:
        ap.error("--facts and --out are needed")
    d = draw(a.facts.read_text(), a.ledger, [t for t in a.tags.split(",") if t], a.asides)
    a.out.write_text(json.dumps(d, indent=2) + "\n")
    if a.ledger:
        with a.ledger.open("a") as f:
            f.write(json.dumps({"page": a.facts.stem, **d}) + "\n")
    print(json.dumps(d))


if __name__ == "__main__":
    main()
