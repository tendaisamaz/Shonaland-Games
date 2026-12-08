#!/usr/bin/env python3
"""Render, column-split and OCR scanned dictionary pages.

Usage:
    python3 ocr_split.py <pdf_path> <start_page> <end_page> <out_dir>

Renders pages at 300 DPI (grayscale JPEG), detects the two-column gutter,
splits each page into left/right columns, and OCRs each column with
Tesseract PSM 4. Outputs per column: <stem>_L.txt / <stem>_R.txt plus the
word-level TSV <stem>_L.tsv / <stem>_R.tsv.
"""
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

from PIL import Image

# These are our own high-resolution scans, not untrusted uploads, so the
# default decompression-bomb guard would wrongly reject some large pages.
Image.MAX_IMAGE_PIXELS = None

TESS_PSM = "4"
TESS_LANG = "eng"


def run(cmd):
    subprocess.run(cmd, check=True)


def render(pdf, start, end, out_dir):
    stem = os.path.join(out_dir, os.path.splitext(os.path.basename(pdf))[0])
    run(["pdftoppm", "-r", "300", "-f", str(start), "-l", str(end),
         "-gray", "-jpeg", "-jpegopt", "quality=90", pdf, stem])
    files = []
    pat = re.compile(re.escape(os.path.basename(stem)) + r"-\d+\.jpg$")
    for f in sorted(os.listdir(out_dir)):
        if pat.match(f):
            files.append(os.path.join(out_dir, f))
    return files


def find_gutter(gray, tw=1000):
    """Return x (full-res) of the column gutter, or None if single column."""
    W, H = gray.size
    th = max(1, int(H * tw / W))
    small = gray.resize((tw, th))
    px = list(small.getdata())
    colsum = [0] * tw
    for y in range(th):
        row = px[y * tw:(y + 1) * tw]
        for x in range(tw):
            if row[x] < 160:
                colsum[x] += 1
    lo, hi = int(0.25 * tw), int(0.75 * tw)
    mid = colsum[lo:hi]
    if not mid:
        return None
    mn = min(mid)
    if max(mid) == 0 or mn > 0.15 * max(mid):
        return None
    gx_scaled = mid.index(mn) + lo
    return gx_scaled * W / tw


def split_page(img_path, out_dir, stem, gutter_frac):
    img = Image.open(img_path).convert("L")
    W, H = img.size
    gx = find_gutter(img)
    if gx is None and gutter_frac:
        gx = int(gutter_frac * W)
    left_path = right_path = None
    if gx:
        pad = int(W * 0.006)
        left = img.crop((0, 0, min(gx + pad, W), H))
        right = img.crop((max(gx - pad, 0), 0, W, H))
        left_path = os.path.join(out_dir, f"{stem}_L.jpg")
        right_path = os.path.join(out_dir, f"{stem}_R.jpg")
        left.save(left_path, quality=90)
        right.save(right_path, quality=90)
    else:
        left_path = img_path
    return left_path, right_path


def ocr(img_path, out_stem):
    run(["tesseract", img_path, out_stem, "--psm", TESS_PSM,
         "-l", TESS_LANG, "txt", "tsv"])


def main():
    pdf = sys.argv[1]
    start, end = int(sys.argv[2]), int(sys.argv[3])
    out_dir = sys.argv[4]
    os.makedirs(out_dir, exist_ok=True)
    base = os.path.splitext(os.path.basename(pdf))[0]
    imgs = render(pdf, start, end, out_dir)

    gutter_frac = None
    if imgs:
        first = Image.open(imgs[0]).convert("L")
        gx = find_gutter(first)
        if gx:
            gutter_frac = gx / first.size[0]

    tasks = []
    for img_path in imgs:
        m = re.search(r"-(\d+)\.jpg$", img_path)
        idx = m.group(1) if m else "00"
        stem = f"{base}_{idx}"
        left, right = split_page(img_path, out_dir, stem, gutter_frac)
        tasks.append((left, os.path.join(out_dir, f"{stem}_L")))
        if right:
            tasks.append((right, os.path.join(out_dir, f"{stem}_R")))
    with ThreadPoolExecutor(max_workers=4) as ex:
        list(ex.map(lambda t: ocr(t[0], t[1]), tasks))
    print(f"done: {len(tasks)} columns OCR'd")


if __name__ == "__main__":
    main()
