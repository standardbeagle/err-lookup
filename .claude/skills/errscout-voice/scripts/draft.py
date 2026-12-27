#!/usr/bin/env python3
"""Draft one page with DeepSeek V4.1 Flash or Gemini Helium from facts and a draw.

draft.py --model deepseek|helium --facts facts.md --draw draw.json --out page.md [--others DIR] [--print-prompt]
"""
import argparse
import json
import os
import pathlib
import re
import subprocess
import sys
import tempfile

HERE = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE / "scripts"))
import check  # noqa: E402
import draw as d  # noqa: E402

GUIDE = {"deepseek": "deepseek-v4.1-flash.md", "helium": "gemini-helium.md"}


def ask(model, prompt, least=50):
    """One answer from the model, run in an empty folder so it can't read or change anything."""
    if model == "deepseek":
        cmd = ["opencode", "run", "--pure", "-m", "opencode-go/deepseek-v4.1-flash", prompt]
    else:
        cmd = ["agy", "--model", "gemini-helium-medium", "-p", prompt]
    env = {k: v for k, v in os.environ.items() if not (model == "helium" and k.startswith("SSH_") and "AUTH" not in k)}
    why = ""
    for _ in range(3):
        with tempfile.TemporaryDirectory() as tmp:
            try:
                r = subprocess.run(cmd, cwd=tmp, env=env, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=300)
            except subprocess.TimeoutExpired:
                why = "no answer in 300 seconds"
                continue
        out = re.sub(r"\x1b\[[0-9;]*[A-Za-z]", "", r.stdout)
        out = "\n".join(x for x in out.splitlines() if not x.startswith("> build")).strip()
        out = re.sub(r"\A```(?:markdown|md)?\n(.*)\n```\Z", r"\1", out, flags=re.S)
        if len(out.split()) > least:
            return out + "\n"
        why = r.stderr[-300:] or f"only {len(out.split())} words"
    raise SystemExit(f"{model} gave no usable answer: {why}")


def prompt(model, facts, w):
    asides = {a["id"]: a["fact"] for a in json.loads((HERE / "bank/asides.json").read_text())["asides"]}
    samples = "\n\n".join((HERE / "samples" / (s + ".txt")).read_text().strip() for s in w["samples"])
    own = (HERE / "references/models" / GUIDE[model]).read_text().split("\n", 1)[1].strip()
    told = [d.stories(facts)[i] for i in w["stories"]]
    parts = [f"CAUSE\n{d.section(facts, 'CAUSE')}", *(f"ALSO\n{s}" for s in told)]
    if w["story_first"]:
        parts = parts[1:] + parts[:1]
    if w["aside"]:
        parts.append(f"OFF THE SUBJECT, one sentence, true, add nothing to it\n{asides[w['aside']]}")
    notes = "\n\n".join(parts)
    return f"""These were written by two people who run a small software company. Read them for how they talk.

{samples}

---

Now they are writing {d.FRAMES[w['frame']]}. Somebody hit the error below. The failing script and the working one are printed right under the first paragraph, so the text doesn't have to show code.

Below are their notes. Turn them into about {w['words']} words of plain prose, in their voice. It shouldn't read like documentation. They like this stuff, and it shows in what they linger on, in plain opinions about how a thing was designed, and in picking the concrete verb over the abstract noun. Leave the reader to notice that something is odd: don't label it, and don't report a reaction the notes don't have. Put full sentences where the notes have scraps, and say it your own way, but keep every fact, name, number and quoted message as it is and add none.

{d.OPENINGS[w['opening']]} Give the whole fix in the first paragraph. After that the notes are roughly in order, but tell it the way that makes sense.

ERROR
{d.section(facts, 'IT PRINTS')}

FIX
{d.section(facts, 'THE FIX IN WORDS')}

{notes}

{own}

Say "we" about the tests and not "I", because no one person ran them. If the notes under CAUSE warn about something, the warning goes in. Plain paragraphs with backticks around code suit a page like this, and the site uses US spelling. Output only the text, use no tools."""


VERIFY = """NOTES are true and complete. TEXT was written from them. Look for sentences in TEXT that say something the notes and code don't: a cause that isn't given as one, an event that isn't there, a result put on the wrong input, a rule made out of one result, a fix that wouldn't work. Different wording is fine. General knowledge a programmer has is fine.

NOTES
{facts}

TEXT
{page}

Answer with the single word OK, or with one line for each wrong sentence: the sentence, then why. Use no tools."""


def untrue(model, facts, page):
    """The other model reads the draft against the notes. A model is a poor judge of its own mistakes."""
    other = "helium" if model == "deepseek" else "deepseek"
    said = ask(other, VERIFY.format(facts=facts, page=page), 0).strip()
    return [] if re.match(r"\W*OK\b", said) else ["not in the notes: " + x.strip() for x in said.splitlines() if x.strip()][:6]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", choices=GUIDE, required=True)
    ap.add_argument("--facts", type=pathlib.Path, required=True)
    ap.add_argument("--draw", type=pathlib.Path, required=True)
    ap.add_argument("--out", type=pathlib.Path, required=True)
    ap.add_argument("--others", type=pathlib.Path, help="folder of finished pages this one must not repeat")
    ap.add_argument("--tries", type=int, default=6)
    ap.add_argument("--print-prompt", action="store_true")
    a = ap.parse_args()
    facts, w = a.facts.read_text(), json.loads(a.draw.read_text())
    p = prompt(a.model, facts, w)
    if a.print_prompt:
        print(p)
        return
    # A draft that says something untrue, or lacks the fix, is thrown away and not patched: every
    # patch leaves a seam. Style never sinks a draft; it is printed for whoever reads the page.
    best = None
    for turn in range(1, a.tries + 1):
        page = ask(a.model, p, 35)
        must, could = check.problems(page, facts, w, check.folder(a.others, a.out))
        must = must or untrue(a.model, facts, page)
        if best is None or len(must) < len(best[1]):
            best = (page, must, could)
            a.out.write_text(page)
        if not must:
            break
    print(f"{a.out.name}: {turn} draft(s), {len(best[1])} problem(s) left" + "".join("\n  must: " + x for x in best[1]) + "".join("\n  could: " + x for x in best[2]))
    sys.exit(bool(best[1]))


if __name__ == "__main__":
    main()
