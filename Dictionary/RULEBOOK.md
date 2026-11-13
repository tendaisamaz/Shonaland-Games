# Shona Dictionary Scan Conversion — Rule Book

## 1. Purpose
Standing rules for converting scanned Shona dictionary PDFs into structured data. New batches of scans that arrive later must follow the same rules.

## 2. File classification
| File type | Examples | Treatment |
|---|---|---|
| Word-entry scans | `D1.pdf`, `D2.pdf`, `D3.pdf`, `D4.pdf` | Parse every dictionary entry into a CSV row |
| Informational scans | `Duramazwi info scan.pdf` (front/back matter, preface, how-to-use, abbreviations, grammar notes) | Convert to a well-structured Markdown document — **not** part of the CSV |

## 3. Batching rules
- Default batch size: **5 pages per batch**.
- Up to **10 pages per batch** only if the scans are very clean.
- **Never exceed 10 pages** per batch.
- If one page is blurry or garbled, flag it and redo/rescan **only that page** — never redo the whole batch.

## 4. Quality-control checkpoints
- Pause for proofreading/approval after **every batch** before continuing.
- Maintain **consistent formatting** across all batches.
- Output must stay readable in one review pass; if it gets too long, split into multiple tables/sections.

## 5. Output specifications
### CSV — word entries
- File: `shona_dictionary_entries.csv`
- Encoding: UTF-8 (with BOM for Excel compatibility)
- One row per dictionary entry
- Columns: `headword`, `part_of_speech`, `definition`, `example`, `dialect`, `notes`, `source_page`

### Markdown — informational sections
- File: `dictionary_information.md`
- Preserve headings, paragraphs, lists, and tables from the source.

## 6. OCR approach
- Render pages at 300 DPI with `pdftoppm`.
- OCR with Tesseract (`eng`) using a Shona-relevant character whitelist + post-processing.
- Handle multi-column dictionary layouts correctly.

## 7. Output location
- All final deliverables go to: `/home/tendai/Shonaland Projects/Shonaland Games/Dictionary/Processed/`
