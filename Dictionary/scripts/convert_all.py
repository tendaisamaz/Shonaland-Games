#!/usr/bin/env python3
"""Convert one or more scanned dictionary PDFs into a merged entries CSV.

Usage:
    python3 convert_all.py <out_csv> <label:pdf:start:end> [label:pdf:start:end ...]

For each PDF, renders the given page range, splits columns, OCRs, parses
entries, and appends rows to out_csv (UTF-8 with BOM). If a PDF's label
matches an existing batch dir, that dir is reused.
"""
import csv
import os
import re
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ocr_split import render, split_page, ocr, find_gutter
from parse_entries import process as parse_process

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
CACHE_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".work", "ocr_cache"))
ENTRY_CSV_NAME = "shona_dictionary_entries.csv"
PROVERB_CSV_NAME = "shona_proverbs_tsumo.csv"

FIELDS = ["headword", "part_of_speech", "definition", "example",
          "dialect", "notes", "flag", "source_page"]


def write_rows(out_csv, rows, write_header):
    mode = "w" if write_header else "a"
    with open(out_csv, mode, newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS)
        if write_header:
            w.writeheader()
        w.writerows(rows)


def page_no(path):
    m = re.search(r"-(\d+)\.jpg$", os.path.basename(path))
    return int(m.group(1)) if m else None


def convert_one(pdf, label, start, end, work_dir):
    os.makedirs(work_dir, exist_ok=True)
    base = os.path.splitext(os.path.basename(pdf))[0]
    # Render only the requested page range if not already present.  The
    # range is re-applied after render so a single PDF can be processed in
    # incremental batches without re-parsing pages from earlier batches.
    def existing_pages():
        pages = set()
        for f in os.listdir(work_dir):
            if f.startswith(base + "-") and f.endswith(".jpg"):
                p = page_no(os.path.join(work_dir, f))
                if p is not None and start <= p <= end:
                    pages.add(p)
        return pages

    # Render only the pages in [start, end] that are missing, so partial
    # caches (e.g. a previously OCR'd page 1-2) don't suppress rendering of
    # the rest of the range.
    missing = sorted(set(range(start, end + 1)) - existing_pages())
    if missing:
        # Render contiguous runs of missing pages individually so that
        # already-cached pages are left untouched.
        run_start = missing[0]
        prev = missing[0]
        for p in missing[1:] + [None]:
            if p is None or p != prev + 1:
                render(pdf, run_start, prev, work_dir)
                run_start = p
            prev = p
    imgs = sorted(
        os.path.join(work_dir, f) for f in os.listdir(work_dir)
        if f.startswith(base + "-") and f.endswith(".jpg")
        and page_no(os.path.join(work_dir, f)) is not None
        and start <= page_no(os.path.join(work_dir, f)) <= end
    )

    gutter_frac = None
    from PIL import Image
    first = imgs[0]
    gx = find_gutter(Image.open(first).convert("L"))
    if gx:
        gutter_frac = gx / Image.open(first).size[0]

    import re
    from concurrent.futures import ThreadPoolExecutor
    tasks = []
    for img_path in imgs:
        m = re.search(r"-(\d+)\.jpg$", img_path)
        idx = m.group(1) if m else "00"
        stem = f"{base}_{idx}"
        # Skip OCR if already present.
        if not (os.path.exists(os.path.join(work_dir, f"{stem}_L.txt")) or
                os.path.exists(os.path.join(work_dir, f"{stem}_R.txt"))):
            left, right = split_page(img_path, work_dir, stem, gutter_frac)
            tasks.append((left, os.path.join(work_dir, f"{stem}_L")))
            if right:
                tasks.append((right, os.path.join(work_dir, f"{stem}_R")))
    if tasks:
        with ThreadPoolExecutor(max_workers=3) as ex:
            list(ex.map(lambda t: ocr(t[0], t[1]), tasks))
    # Match OCR files by the PDF filename stem (not the spec label), so
    # labels like "D55 Tsumo" resolve to their "<stem>_NN_L.tsv" cache files.
    return parse_process(work_dir, base, (start, end))


def main():
    out_dir = sys.argv[1]
    specs = sys.argv[2:]
    os.makedirs(out_dir, exist_ok=True)
    os.makedirs(CACHE_DIR, exist_ok=True)
    entry_csv = os.path.join(out_dir, ENTRY_CSV_NAME)
    proverb_csv = os.path.join(out_dir, PROVERB_CSV_NAME)
    write_entry_header = not os.path.exists(entry_csv)
    write_proverb_header = not os.path.exists(proverb_csv)
    total = total_proverbs = 0
    for spec in specs:
        label, pdf, start, end = spec.split(":")
        start, end = int(start), int(end)
        print(f"processing {label}:{start}-{end}", flush=True)
        rows = convert_one(pdf, label, start, end, CACHE_DIR)
        entries = [r for r in rows if r.get("entry_type") != "proverb"]
        proverbs = [r for r in rows if r.get("entry_type") == "proverb"]
        for r in entries:
            r.pop("entry_type", None)
        for r in proverbs:
            r.pop("entry_type", None)
        if entries:
            write_rows(entry_csv, entries, write_entry_header)
            write_entry_header = False
        if proverbs:
            write_rows(proverb_csv, proverbs, write_proverb_header)
            write_proverb_header = False
        total += len(entries)
        total_proverbs += len(proverbs)
        print(f"  {label} -> {len(entries)} entries, {len(proverbs)} proverbs",
              flush=True)
    print(f"TOTAL {total} entries, {total_proverbs} proverbs")


if __name__ == "__main__":
    main()
