#!/usr/bin/env python3
"""Check a draft against its facts, its draw and the house voice.

Prints "must" for anything that makes the page wrong, dishonest or useless, and exits 1 on those
only. "could" lines are recommendations about style.

check.py --facts facts.md [--draw draw.json] [--others DIR] page.md

--others is a folder of finished pages; a run of words shared with one of them is reported.
"""
import argparse
import json
import pathlib
import re
import sys

BANNED = r"""crucial|robust|seamless\w*|leverag\w+|ensur\w+|simply|essentially|under the hood|silently|gracefully|footgun|gotcha
|delv\w+|pivotal|underscor\w+|landscape|straightforward|key takeaway\w*|in short|in summary|ultimately|in other words|that said
|it's worth noting|worth noting|note that|keep in mind|the (?:real )?culprit|the catch|the kicker|the trick is|here's the thing
|happily|dutifully|sneaky|tricky|subtle|quietly|by contrast|on the other hand|as expected|no magic|full stop|exactly what|the good news
|same story|flat out|just fine|no chance|blows? up|blew up|sounded smart|slides? (?:right )?past|at first glance|the exact same|right away
|the usual suspect|bites?|trips? (?:you |us |people )?up|out of the box|behind the scenes""".replace("\n", "")
GENERIC_HEADING = r"^(why (it|this) happens|the fix|fix|how to fix.*|what (it|this) means|overview|summary|conclusion|cause|the cause|root cause|solution|what we tested|testing|other (inputs|cases).*|related.*|limits|limitations|what (we|our old page) got wrong|where we were wrong)$"
# What may take 's for "is" or "has". On any other noun it reads as a slip.
SHORT = "it that this what who where there here he she how when let one nothing something everything everyone nobody"
# Habits that are fine once and a tic after that.
ONCE = {
    "turns out / ends up": r"\b(?:turn(?:s|ed) out|end(?:s|ed) up)\b",
    "sentences that start with 'Now'": r"(?:^|[.!?]\s+)Now\b",
    "our old page": r"\bour old page\b|\bwe used to\b",
}
VAGUE = r"\b(?:a different (?:message|error|exception)|another (?:message|error))[.,]|\b(?:colou?r(?<=colour)|behaviour|optimis\w+|recognis\w+)"
STAGED = r"\b(?:surpris\w+|funn(?:y|ier|iest)|groan\w*|caught us (?:out|off)|(?:a )?dead end|lousy|clumsy|weird\w*|annoying\w*|that's the whole (?:change|fix)|that's it)\b"


def prose(md):
    md = re.sub(r"```.*?```", "", md, flags=re.S)
    return re.sub(r"(?m)^#+ .*$", "", md)


def squash(s):
    return re.sub(r"[\s'\"“”‘’;]+", "", s).lower()


def shingles(md, n=7):
    w = re.findall(r"[a-z0-9']+", re.sub(r"`[^`]*`", " ", prose(md)).lower())
    return {" ".join(w[i:i + n]) for i in range(len(w) - n + 1)}


def problems(md, facts, drawn=None, others=()):
    """(must, could). `must` is what would make the page wrong, dishonest or useless, and sinks a
    draft. `could` is taste: worth a look by whoever reads the page, and never a reason to reject."""
    err, tip, text = [], [], prose(md)
    plain = re.sub(r"`[^`]*`", "x", text)
    words = max(1, len(plain.split()))
    per100 = lambda pat: 100 * len(re.findall(pat, plain, re.I)) / words

    # Facts. Code and numbers must come from the fact sheet.
    known = squash(facts)
    for c in dict.fromkeys(re.findall(r"`([^`\n]+)`", text)):
        if squash(c).rstrip("(),.") not in known:
            err.append(f"`{c}` is not in the facts; use code that is, or say it in words")
        elif len(c) > 60:
            tip.append(f"`{c[:40]}...` is too long to read inside a sentence; say what it does")
    blocks = re.findall(r"```[^\n]*\n(.*?)```", md, re.S)
    if len(blocks) > 1 or any(len(b.splitlines()) > 8 for b in blocks):
        tip.append("one short code block at most; the page already shows both scripts and all the output")
    for line in "\n".join(blocks).splitlines():
        line = re.sub(r"\s*(//|# ).*$", "", line).strip()
        if len(line) > 3 and squash(line) not in known:
            err.append(f"code line not in the facts: {line}")
    aside_text = (pathlib.Path(__file__).resolve().parent.parent / "bank/asides.json").read_text()
    for n in dict.fromkeys(re.findall(r"\b\d+(?:\.\d+)+\b|\b\d{2,}\b", plain)):
        if n not in facts and n not in aside_text:
            err.append(f"the number {n} is not in the facts")
    if re.search(r"=>|\[[A-Z][\w-]+ [\d.]+\]", text):
        tip.append("don't paste lines of output into a sentence; say what happened")

    # The answer comes first.
    terms = re.search(r"^FIX TERMS: (.*)$", facts, re.M)
    first = re.sub(r"(?m)^#+ .*$", "", md).strip().split("\n\n")[0]
    for t in terms.group(1).split(";") if terms else []:
        if squash(t) not in squash(first):
            err.append(f"the first paragraph doesn't mention {t.strip()}; it has to hold the whole fix")
    if len(first.split()) > 60:
        tip.append("the first paragraph is over 60 words; give the fix and stop")

    # Honesty.
    if re.search(r"\b(I|I'm|I've|I'd|my|me)\b", plain):
        err.append("no 'I': nobody sat down and did this alone; write 'we' for the runs")
    if re.search(r"\b(users|customers|teams|people|developers) (often|report|usually|tell)|\bin production\b|\blast (week|month|year)\b|\bspent (hours|days|an)\b", plain, re.I):
        err.append("this claims an experience that is not in the facts")

    if re.search(r"\b(?:didn't|haven't|did not|have not|never) test", plain, re.I):
        tip.append("drop the sentence about what we didn't test; the page has a line for it")

    # Voice.
    for w in dict.fromkeys(m.group(0).lower() for m in re.finditer(rf"\b(?:{BANNED})\b", plain, re.I)):
        tip.append(f'drop "{w}"')
    for w in dict.fromkeys(m.group(0).lower() for m in re.finditer(STAGED, plain, re.I)):
        tip.append(f'"{w}" is a staged reaction; say what we expected and what happened')
    for m in re.finditer(VAGUE, plain, re.I):
        tip.append(f'"{m.group(0)}": quote the message, and use US spelling')
    if re.search(r"(?<![`\w])(?!NOT\b.*NOT)(?:NOT|STILL|BEFORE|IS|ONLY|NEVER|ALWAYS|NO)(?!\w)", plain):
        tip.append("no capitals for emphasis")
    for name, pat in ONCE.items():
        if len(re.findall(pat, plain, re.I)) > 1:
            tip.append(f"{name}: once is enough")
    for m in re.finditer(r"([\w`]+)['’]s (?:a|an|the|not|been|never|already|just|pretty|\w+ing|\w+ed)\b", text):
        if m.group(1).lower() not in SHORT.split():
            tip.append(f"\"{m.group(0)}\": write 'is' or 'has' after a name or a noun")
    if "—" in text or "–" in text or " - " in plain:
        tip.append("no dashes as punctuation; use a full stop, a comma or 'and'")
    if re.search(r"(?m)^\s*([-*]|\d+\.) ", text) or re.search(r"(?m)^\|", md):
        tip.append("no lists or tables; say it in sentences")
    for h in re.findall(r"(?m)^#+ (.*)$", md):
        if re.match(GENERIC_HEADING, h.strip(" .?").lower()):
            tip.append(f'the heading "{h}" could sit on any page; name what is particular here')
    if re.search(r"(?m)^#", md) and words < 200:
        tip.append("no headings on a page this short")
    if drawn and not 0.6 * drawn["words"] <= words <= 1.6 * drawn["words"]:
        tip.append(f"{words} words, the plan asks for about {drawn['words']}")
    if per100(r"\b\w+['’](?:s|t|re|ve|ll|d)\b") < 0.5:
        tip.append("too few contractions; write it the way you would say it")
    if plain.count(":") > 2:
        tip.append("too many colons; finish the sentence instead of announcing the next bit")
    if plain.count("(") > 1:
        tip.append("too many brackets; say it in the sentence or drop it")
    if plain.count(";") > 1:
        tip.append("too many semicolons")
    if re.search(r"\b(?:is|are|was|were|does|do|did)(?:n't| not) [^.?!]{2,60}[,.;] (?:it|they|that)(?:'s| is| are|'re) ", plain, re.I):
        tip.append("don't use 'it isn't X, it's Y'; just say what it is")
    code = len(re.findall(r"`[^`]+`", text))
    if code > max(8, words / 8):
        tip.append(f"{code} bits of inline code is too many; name things in words after the first time")
    for para in [x for x in plain.split("\n\n") if x.strip()]:
        parts = re.split(r"(?<=[.!?])\s+", para.strip())
        if len(parts) > 1 and len(parts[-1].split()) < 7:
            tip.append(f'"{parts[-1]}" is a punchline; cut it or fold it into the sentence before')
    if re.search(r"\b(?:you'll|you will|you can|you) (?:know|tell)\b", plain, re.I):
        tip.append("drop the line about how the reader can tell; the page shows the working output")
    mine = shingles(md)
    for name, page in others:
        for same in sorted(mine & shingles(page))[:1]:
            tip.append(f'"{same}" is also on {name}; say it another way')
    return err, tip


def folder(d, skip):
    return [(p.stem, p.read_text()) for p in sorted(d.glob("*.md")) if p.resolve() != skip.resolve()] if d else []


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--facts", type=pathlib.Path, required=True)
    ap.add_argument("--draw", type=pathlib.Path)
    ap.add_argument("--others", type=pathlib.Path)
    ap.add_argument("page", type=pathlib.Path)
    a = ap.parse_args()
    must, could = problems(a.page.read_text(), a.facts.read_text(), json.loads(a.draw.read_text()) if a.draw else None, folder(a.others, a.page))
    print("\n".join(["must: " + x for x in must] + ["could: " + x for x in could]) or "ok")
    sys.exit(bool(must))
