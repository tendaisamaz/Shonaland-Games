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
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ocr_split import render, split_page, ocr, find_gutter
from parse_entries import process as parse_process

FIELDS = ["headword", "part_of_speech", "definition", "example",
          "dialect", "notes", "source_page"]


def write_rows(out_csv, rows, write_header):
    mode = "w" if write_header else "a"
    with open(out_csv, mode, newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS)
        if write_header:
            w.writeheader()
        w.writerows(rows)


def convert_one(pdf, label, start, end, work_dir):
    os.makedirs(work_dir, exist_ok=True)
    base = os.path.splitext(os.path.basename(pdf))[0]
    # Render only if the page images are not already present.
    imgs = []
    for f in sorted(os.listdir(work_dir)):
        if f.startswith(base + "-") and f.endswith(".jpg"):
            imgs.append(os.path.join(work_dir, f))
    if not imgs:
        imgs = render(pdf, start, end, work_dir)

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
    return parse_process(work_dir, label, None)


def main():
    out_csv = sys.argv[1]
    specs = sys.argv[2:]
    write_header = True
    total = 0
    for spec in specs:
        label, pdf, start, end = spec.split(":")
        start, end = int(start), int(end)
        work_dir = os.path.join(os.path.dirname(out_csv), f".work_{label}")
        print(f"processing {label}:{start}-{end}", flush=True)
        rows = convert_one(pdf, label, start, end, work_dir)
        write_rows(out_csv, rows, write_header)
        write_header = False
        total += len(rows)
        print(f"  {label} -> {len(rows)} entries", flush=True)
    print(f"TOTAL {total} entries -> {out_csv}")


if __name__ == "__main__":
    main()
