#!/usr/bin/env python3
"""Parse column OCR TSV output into structured dictionary entries.

Usage:
    python3 parse_entries.py <batch_dir> <pdf_label> <output_csv>

Reads <stem>_L.tsv / <stem>_R.tsv files produced by ocr_split.py, stitches
them in reading order (page -> left column -> right column), detects entry
boundaries, and writes one CSV row per entry.
"""
import csv
import glob
import os
import re
import sys
from collections import defaultdict

POS_RE = (
    r"[zZ]+\s+[0-9A-Za-z]+(?:[>/][0-9A-Za-z]+)*"
    r"|kanu|itik|it|bvunz|ny|VS|vs|V|dc|pr|rp|rk|ts|kr|dimik"
    r"|ndor|saz|bat|isw|vak|vakis|mwene|rebes|manje|nzv|vm|mw|om|vp|rm|rn"
    r"|nhanha|nyadzo|tuko|rupawo|wand|vereng"
)

ENTRY_START = re.compile(
    r"^(.*?)\s+(" + POS_RE + r")\s*[.,:]\s*(.*)$",
    re.IGNORECASE,
)

TONE_TOK = re.compile(r"^[«»KkDdPpBbXxVv][«»KkDdPpBbXxVv.+\-_]*$")
TONE_LIKE = re.compile(r"^[KkDdPpBbXxVvEeno§/+:.\-]+$")
VARIANT_RE = re.compile(r"^(?:=\s*)?(\[[^\]]*\])")

# Cross-reference markers seen in the dictionary (ONA = see, FAN = compare,
# TAR = look at).
XREF_RE = re.compile(
    r"\b(ONA|oNA|ona|FAN|TAR)\s+([A-Za-z’'\-–—=]+(?:\s+[A-Za-z’'\-–—=]+)*?)\s*\d*\s*[ab]?[.,]?",
    re.IGNORECASE,
)

# Characters that never occur in Shona dictionary text: their presence means
# the OCR produced garbage (accented Latin, currency/math/typographic symbols).
GARBLED_CHARS = set(
    "éèêëáàâäíìîïóòôöúùûüãñõç"
    "€©®™¥§¶¢¤µ²³½¾…→←↔"
)

# Stray punctuation that signals an OCR artifact in a definition line.
GARBLED_PAT = re.compile(r"[{|}~^@#&*]")

# A digit sandwiched between letters ("é4vemagetsi", "a4ra") is a misread.
DIGIT_IN_WORD = re.compile(r"[A-Za-z]\d[A-Za-z]")

# Valid noun-class marker, e.g. 1a, 5>6, 9>10/6, 2b, 17a, 5/9>10.
CLASS_RE = re.compile(r"^[0-9]{1,2}[ab]?(?:[>/][0-9]{1,2}[ab]?)*$")

# Tesseract word confidence below this is treated as uncertain.
CONF_LOW = 60

PROVERB_POS = {"ts", "kr"}


def min_conf(words):
    vals = []
    for w in words:
        try:
            c = int(w.get("conf", ""))
            if c >= 0:
                vals.append(c)
        except (TypeError, ValueError):
            pass
    return min(vals) if vals else 100


def flag_reasons(text, conf):
    """Return a set of OCR-uncertainty reasons for one line of text."""
    reasons = set()
    if conf is not None and conf < CONF_LOW:
        reasons.add("low_confidence")
    for ch in text:
        if ch in GARBLED_CHARS:
            reasons.add("garbled")
            break
    if GARBLED_PAT.search(text) or DIGIT_IN_WORD.search(text):
        reasons.add("garbled")
    return reasons


def normalize_brackets(text):
    """Repair OCR artifacts in bracket glyphs.

    `{`/`}` and `|` frequently appear where `[`/`]` were scanned.  We decide
    each `|` by bracket balance: an opening if nothing is open, otherwise a
    closing bracket.
    """
    text = text.replace("{", "[").replace("}", "]")
    out = []
    open_b = 0
    for ch in text:
        if ch == "|":
            if open_b <= 0:
                out.append("[")
                open_b += 1
            else:
                out.append("]")
                open_b -= 1
        else:
            if ch == "[":
                open_b += 1
            elif ch == "]":
                open_b -= 1
            out.append(ch)
    return "".join(out)


def lines_of(tsv_path):
    rows = [r for r in csv.DictReader(open(tsv_path, encoding="utf-8"),
                                      delimiter="\t")
            if r.get("text", "").strip()]
    groups = defaultdict(list)
    for r in rows:
        groups[(r["block_num"], r["par_num"], r["line_num"])].append(r)
    raw = []
    for key in sorted(groups, key=lambda k: (int(k[0]), int(k[1]), int(k[2]))):
        ws = sorted(groups[key], key=lambda r: int(r["left"]))
        raw.append({
            "left": int(ws[0]["left"]),
            "top": int(ws[0]["top"]),
            "text": " ".join(w["text"] for w in
                             sorted(groups[key], key=lambda r: int(r["left"]))),
            "conf": min_conf(ws),
        })
    # Join hyphen-wrapped lines before entry detection so that headwords and
    # variants split across two OCR lines are reconstructed as one unit.  Only
    # join lines that are vertically adjacent (a blank line between them means
    # the trailing hyphen is not a word wrap).
    def adjacent(a, b):
        return (b["top"] - a["top"]) <= 300

    merged = []
    i = 0
    while i < len(raw):
        line = raw[i]
        text = line["text"]
        conf = line["conf"]
        while (text.rstrip().endswith("-") and i + 1 < len(raw)
               and adjacent(raw[i], raw[i + 1])):
            i += 1
            text = text.rstrip()[:-1] + raw[i]["text"]
            conf = min(conf, raw[i]["conf"])
        merged.append({"left": line["left"], "top": line["top"],
                       "text": normalize_brackets(text), "conf": conf})
        i += 1
    # Second pass: join a line with an unclosed `[` to the next line when the
    # next line opens with a token ending in `]` (a variant tail split across
    # lines without a hyphen, e.g. "bherengende [vherengende, vere-" /
    # "ngende] k- ny.").
    final = []
    i = 0
    while i < len(merged):
        line = merged[i]
        text = line["text"]
        conf = line["conf"]
        while (text.count("[") > text.count("]") and i + 1 < len(merged)
               and adjacent(merged[i], merged[i + 1])
               and re.match(r"^\S*\]", merged[i + 1]["text"])):
            i += 1
            text = text + " " + merged[i]["text"]
            conf = min(conf, merged[i]["conf"])
        final.append({"left": line["left"], "top": line["top"],
                      "text": normalize_brackets(text), "conf": conf})
        i += 1
    return final


def column_tsv_pairs(batch_dir, label):
    pairs = []
    for tsv in sorted(glob.glob(os.path.join(batch_dir, f"{label}_*.tsv"))):
        base = tsv.rsplit(".", 1)[0]
        if base.endswith("_L") or base.endswith("_R"):
            if os.path.exists(base + ".txt"):
                pairs.append((base, "L" if base.endswith("_L") else "R"))
    # Sort by page number then column.
    def key(p):
        stem = os.path.basename(p[0])
        m = re.search(r"_(\d+)_([LR])$", stem)
        return (int(m.group(1)), 0 if m.group(2) == "L" else 1)
    return [p[0] for p in sorted(pairs, key=key)]


def _page_of(base):
    m = re.search(r"_(\d+)_[LR]$", base)
    return int(m.group(1)) if m else None


def parse_start(line):
    m = ENTRY_START.match(line)
    if not m:
        return None
    prefix, pos, body = m.group(1), m.group(2), m.group(3)
    # Parentheses are OCR misreads of the variant brackets in the headword
    # portion (bodies legitimately contain parentheses, so only prefix here).
    prefix = prefix.replace("(", "[").replace(")", "]")
    # Repair variant brackets where the closing `]` was scanned as `l`/`1`.
    prefix = re.sub(r"\[([^\[\]]*?)[l1](?=\s|$)", r"[\1]", prefix)
    variant = ""
    vm = re.search(r"(?:=\s*)?\[[^\]]*\]", prefix)
    if vm:
        variant = vm.group(0).lstrip("=").strip()
        prefix = (prefix[:vm.start()] + " " + prefix[vm.end():]).strip()
    toks = prefix.split()
    i = len(toks)
    while i > 0 and TONE_TOK.match(toks[i - 1]):
        i -= 1
    headword = " ".join(toks[:i]).strip()
    tone = " ".join(toks[i:]).strip()
    if not headword:
        return None
    # Strip leading OCR noise (digits, underscores, quotes, guillemets, stray
    # brackets) while preserving letters, apostrophes and the verb-stem hyphen.
    headword = re.sub(r"^[^A-Za-z\u00C0-\u024F\u2019'\-]+", "", headword)
    # Strip trailing OCR noise (stray brackets, guillemets, plus signs, etc.).
    headword = re.sub(r"[\s\[\]«»()|{}*+=_]+$", "", headword)
    # Remove stray quote/guillemet glyphs and re-attach hyphenated stems.
    headword = headword.replace("\u201c", "").replace("\u201d", "") \
                       .replace('"', "").replace("\u00ab", "").replace("\u00bb", "")
    headword = re.sub(r"-\s+", "-", headword)
    headword = re.sub(r"\s{2,}", " ", headword).strip()
    if not headword:
        return None
    # A trailing token made only of tone-code glyphs (K/D and their OCR
    # variants p, b, x, v, n, o, E, plus punctuation) is the tone pattern,
    # not part of the headword.  Skip it when it repeats the preceding token
    # so reduplicated ideophones like "bo bo bo" are preserved.
    toks = headword.split()
    if len(toks) > 1 and TONE_LIKE.match(toks[-1]) \
            and toks[-1].lower() != toks[-2].lower():
        headword = " ".join(toks[:-1])
    # A stray single-letter token before the real headword is OCR noise.
    toks = headword.split()
    if len(toks) > 1 and len(toks[0]) == 1:
        headword = " ".join(toks[1:])
    # Plain transitive/intransitive verb headwords are single stems; anything
    # after the first token is OCR noise in the tone position.
    if pos.lower() in ("it", "itik") and " " in headword:
        first = headword.split()[0]
        if first.startswith("-"):
            headword = first
    return {"headword": headword, "tone": tone, "pos": pos,
            "variant": variant, "body": body}


ABBREV = {
    "z": "noun",
    "it": "transitive verb",
    "itik": "intransitive verb",
    "kanu": "interjective",
    "bvunz": "interrogative",
    "ny": "ideophone",
    "dc": "adverb",
    "pr": "adjective",
    "dimik": "idiom",
    "kr": "pithy saying",
    "ts": "proverb",
    "rp": "demonstrative (near)",
    "rk": "demonstrative (far)",
    "vs": "prefix",
    "vp": "infix",
    "ndor": "copulative",
    "saz": "pronoun",
    "rm": "subject concord",
    "rn": "tense sign",
    "nan": "selector",
    "nan'": "selector",
    "v": "letter/vowel",
    "a": "letter",
    "bat": "combining form",
    "om": "auxiliary verb",
    "isw": "affix",
    "manje": "colloquial",
    "pik": "antonym",
    "fan": "synonym",
    "tar": "compare",
    "ona": "see",
    "nzv": "consonant",
    "nhanha": "baby talk",
    "nyadzo": "taboo word",
    "tuko": "offensive word",
    "rupawo": "trademark",
    "wand": "quantitative",
    "vereng": "enumerative",
    "mw": "defective verb",
    "mwene": "possessive",
    "rebes": "extension",
    "vak": "morpheme",
    "vakis": "formative",
    "vm": "vowel",
}


def decode_pos(pos):
    m = re.match(r"^[zZ]+\s*(.*)$", pos)
    if m:
        cls = re.sub(r"\bla\b", "1a", m.group(1).strip(), flags=re.IGNORECASE)
        return f"noun (class {cls})" if cls else "noun"
    key = pos.lower().strip().rstrip(".")
    if key in ABBREV:
        return ABBREV[key]
    return pos


def join_body(texts):
    """Join wrapped lines, undoing end-of-line hyphenation."""
    out = []
    for t in texts:
        t = t.strip()
        if not t:
            continue
        if out and out[-1].endswith("-"):
            out[-1] = out[-1][:-1] + t
        else:
            out.append(t)
    return " ".join(out)


def extract_xrefs(text):
    refs = []
    for m in XREF_RE.finditer(text):
        refs.append((m.group(1).upper(), m.group(2).strip()))
    return refs


def process(batch_dir, label, page_range):
    """Return list of entry dicts in reading order.

    When page_range is (start, end), only pages in that range are parsed so
    a single PDF can be processed in incremental batches.
    """
    bases = column_tsv_pairs(batch_dir, label)
    if page_range:
        lo, hi = page_range
        bases = [b for b in bases
                 if _page_of(b) is not None and lo <= _page_of(b) <= hi]
    entries = []
    current = None  # open entry (carried across columns/pages)

    for base in bases:
        lines = lines_of(base + ".tsv")
        for ln in lines:
            left, top, text, conf = (ln["left"], ln["top"], ln["text"],
                                     ln.get("conf", 100))
            parsed = parse_start(text)
            if parsed:
                if current:
                    entries.append(current)
                current = {
                    "headword": parsed["headword"],
                    "tone": parsed["tone"],
                    "pos": parsed["pos"],
                    "variant": parsed["variant"],
                    "body": [parsed["body"]],
                    "page": None,
                    "flags": flag_reasons(text, conf),
                }
                # Determine page number from the tsv stem.
                m = re.search(r"_(\d+)_[LR]$", os.path.basename(base))
                if m:
                    current["page"] = int(m.group(1))
                continue
            # Non-entry line: apply noise filters, else attach as body.
            if left < 20 or left > 1500:
                continue
            if top < 500 or top > 12700:
                continue
            # Running headword: bare single token near column top.
            if current is None and len(text.split()) == 1 and top < 1500:
                continue
            if current is not None:
                current["body"].append(text)
                current["flags"] |= flag_reasons(text, conf)
    if current:
        entries.append(current)

    rows = []
    for e in entries:
        body = join_body(e["body"])
        xrefs = extract_xrefs(body)
        # Strip cross-reference tail markers from the definition body.
        definition = XREF_RE.sub("", body)
        definition = re.sub(r"\s{2,}", " ", definition).strip()
        flags = set(e["flags"])
        pos_key = e["pos"].strip().rstrip(".").lower()
        if pos_key.startswith("z"):
            cls = re.sub(r"^[zZ]+", "", e["pos"].strip()).strip()
            if cls and not CLASS_RE.match(cls):
                flags.add("garbled_class")
        notes = []
        notes.append(f"pos: {e['pos']}")
        if e["variant"]:
            notes.append(f"variant: {e['variant']}")
        if e["tone"]:
            notes.append(f"tone: {e['tone']}")
        for kind, target in xrefs:
            notes.append(f"{kind}: {target}")
        rows.append({
            "headword": e["headword"],
            "part_of_speech": decode_pos(e["pos"]),
            "definition": definition,
            "example": "",
            "dialect": "",
            "notes": "; ".join(notes),
            "flag": "; ".join(sorted(flags)),
            "entry_type": ("proverb" if pos_key in PROVERB_POS else "entry"),
            "source_page": f"{label} p.{e['page']}" if e["page"] else label,
        })
    return rows


def main():
    batch_dir = sys.argv[1]
    label = sys.argv[2]
    out_csv = sys.argv[3]
    rows = process(batch_dir, label, None)
    with open(out_csv, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=[
            "headword", "part_of_speech", "definition", "example",
            "dialect", "notes", "source_page"])
        w.writeheader()
        w.writerows(rows)
    print(f"wrote {len(rows)} entries to {out_csv}")


if __name__ == "__main__":
    main()
