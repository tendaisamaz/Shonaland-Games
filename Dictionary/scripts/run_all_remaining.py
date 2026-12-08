#!/usr/bin/env python3
"""Process all remaining dictionary books into the entries/proverbs CSVs.

Resumable: a book is skipped when its label already appears in the target
CSV's source_page column, so re-running after an interruption continues
where it left off without duplicating rows.
"""
import csv
import os
import subprocess
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(SCRIPT_DIR)
PROC = os.path.join(REPO, "Processed")
ENTRY_CSV = os.path.join(PROC, "shona_dictionary_entries.csv")
PROVERB_CSV = os.path.join(PROC, "shona_proverbs_tsumo.csv")
SRC = os.path.join(REPO, "Source", "Shona Dictionary")


def done_labels(csv_path):
    """Return the set of book labels already present in a CSV."""
    if not os.path.exists(csv_path):
        return set()
    labels = set()
    with open(csv_path, encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            labels.add(r.get("source_page", "").split(" p.")[0].strip())
    return labels


def page_count(pdf):
    out = subprocess.run(["pdfinfo", pdf], capture_output=True,
                         text=True, check=True).stdout
    for line in out.splitlines():
        if line.startswith("Pages:"):
            return int(line.split(":", 1)[1].strip())
    raise RuntimeError(f"no Pages line for {pdf}")


def main():
    books = []
    for n in range(9, 55):  # D9..D54 word entries
        books.append((f"D{n}", os.path.join(SRC, f"D{n}.pdf"), "entries"))
    for n in range(55, 58):  # D55..D57 proverbs
        label = f"D{n} Tsumo"
        books.append((label, os.path.join(SRC, f"{label}.pdf"), "proverbs"))

    for label, pdf, kind in books:
        target = ENTRY_CSV if kind == "entries" else PROVERB_CSV
        if label in done_labels(target):
            print(f"skip {label} (already present)", flush=True)
            continue
        pages = page_count(pdf)
        spec = f"{label}:{pdf}:1:{pages}"
        print(f"=== {label} ({pages} pages) ===", flush=True)
        subprocess.run([sys.executable, os.path.join(SCRIPT_DIR, "convert_all.py"),
                        PROC, spec], check=True)
    print("ALL DONE", flush=True)


if __name__ == "__main__":
    main()
