# Lexicon pipeline

Tools that build the game's Shona word list from open-licence sources (spec §12.9).

**Chosen path (D3):** Path A, open sources only. Do not use `Dictionary/Processed/` (Duramazwi) here.

## Status (2026-12-30)

| Stage | State | Output |
|---|---|---|
| Download sources | Done for 9 clear-licence corpora + Kaikki. Blocked: Crúbadán, Leipzig | `data/raw/` (gitignored) |
| Stage 0 audit | Done | `output/audit-report.md`, `output/audit-report.json` |
| Stage 1 curator review list | Done | `output/curator-review-glossed.csv`, `output/curator-review-needs-gloss.csv`, `output/curator-review-rejected.csv`, `output/curator-review-report.md` |
| Phase 3 build stages (ingest, tokenise, enrich, derive, tileset, validate, package) | Draft done from both review CSVs (116,777 words); T1–T3 pass | `output/lexicon.sqlite`, `output/tileset.json`, `output/manifest.json`, `output/lexicon-build-report.md` |

Blocked sources: `crubadan.org` and `downloads.wortschatz-leipzig.de` timed out from the build VM. No archived copy of `sna.zip` exists. The Hugging Face `leipzig_corpora_collection` dataset only holds a loader that points back to the same Leipzig host. Drop `sna.zip` or `sna_web_2012_10K.tar.gz` into `data/raw/` and run `make audit` again.

## Sources in `data/raw/`

| File / pattern | Source | Licence | Notes |
|---|---|---|---|
| `kaikki-shona.jsonl` | Kaikki / English Wiktionary | CC BY-SA 3.0 | 554 headword rows; glosses |
| `opus-bible-uedin.en-sn.zip` | OPUS bible-uedin | CC0 1.0 | Shona side |
| `opus-Tatoeba.en-sn.zip` | OPUS Tatoeba | CC BY 2.0 FR | Shona side |
| `opus-translatewiki.en-sn.zip` | OPUS translatewiki | CC BY 3.0 | UI strings |
| `opus-wikimedia.en-sn.zip` | OPUS wikimedia | CC BY-SA 4.0 | UI strings |
| `opus-CCAligned.en-sn.zip` | OPUS CCAligned | follows original web sources — check | Web sentence pairs |
| `snwiki_01_of_01.txt.gz` | Shona Wikipedia plain text | CC BY-SA 4.0 | Article text |
| `madlad-sn-clean.jsonl.gz` | MADLAD-400 clean `sn` | ODC-BY | Web text, 92 MB |
| `c4-sn-00000..00007.json.gz` | mC4 Shona `sn` | ODC-BY | Web text, 8 shards, noisy |
| `shona-speech-manifest.jsonl` | Professor/shona-speech-data | CC BY 4.0 | Speech transcripts |
| `sna.zip` (missing) | Crúbadán | CC BY 4.0 | Word list with counts |
| `sna_*.tar.gz` (missing) | Leipzig Corpora | Leipzig terms | Sentences |

Web dumps are noisy. mC4 includes pages that are not Shona (for example Dutch shoe ads). The audit keeps only forms seen at least 3 times per file for web dumps, and reports how many forms appear in 2 or more independent sources. None of these forms can ship without curator review and an English gloss.

## Run

```sh
cd tools/lexicon-pipeline
make audit        # prints counts, writes output/ (about 3 minutes with web dumps)
make review       # writes the curator review CSVs (about 3 minutes)
make lexicon      # builds the draft lexicon from both review CSVs
make test         # core rules tests + engine tests + pipeline tests
```

`make audit` reads `data/raw/`. Use `node src/audit.ts --raw=<dir> --out=<dir>` to point at other folders. It needs `unzip`, `tar` and `gzip` on the PATH.

`make lexicon` runs the Phase 3 stages: ingest → tokenise → enrich → derive alphabet → generate tileset → validate T1–T3 → package. By default it reads both `output/curator-review-glossed.csv` and `output/curator-review-needs-gloss.csv`. Unglossed review candidates are kept with `review_status = 'needs_gloss'` and an empty `definition_english`; their gloss can be filled in a later review pass. Use `--require-gloss` to enforce the v1 rule that every word must have an English gloss and a part of speech (for example with a curated input file). Use `node src/build.ts --input=<csv[,csv...]> --out=<dir> --version=<v> --build-date=<YYYY-MM-DD> --base-url=<url> [--require-gloss]` for another build. `VERSION` and `BUILD_DATE` in the Makefile make the draft build reproducible.

**Draft build (2026-12-30):** 116,777 words: 407 glossed but unreviewed, and 116,370 `needs_gloss` placeholders from the second review CSV. Derived alphabet: 49 units. Tile set: 98 unit tiles + 2 blanks, vowel share 40.0%, 2.80 vowels per 7-tile rack. T1–T3 pass. This is a working draft, not a shippable v1 lexicon: the word count is above the 5,000–8,000 target, the Shona reviewer has not signed off, 116,370 words have no gloss yet, and the licence note is still a draft.

## Files

- `src/clean.ts` — clean-stage filters from spec §12.2, with reason codes.
- `src/audit.ts` — stage 0 audit. Reads every source, counts usable forms and overlap.
- `src/review.ts` — stage 1 curator review list. Clear-licence forms in 2+ sources, with proper-noun, English and spelling filters; splits words with a Kaikki gloss from words that need a gloss.
- `src/csv.ts` — small CSV reader for the review files.
- `src/ingest.ts` — reads review CSV rows, applies `accept`/`fix`/`reject`/`merge`, keeps unglossed rows as `needs_gloss`, dedupes by `token_key`.
- `src/tokenise.ts` — re-tokenises every word, writes `unrecognised.txt`, fails above 1% failures.
- `src/enrich.ts` — validates glosses (optional for draft placeholders), maps parts of speech to a controlled vocabulary, assigns dense frequency ranks.
- `src/derive.ts` — collects the units used by the lexicon; fails under 35 units.
- `src/tileset.ts` — deterministic tile set generator (spec §5.2).
- `src/validate.ts` — T1, T2, T3 and lexicon data checks.
- `src/package.ts` — writes `lexicon.sqlite`, `tileset.json` and `manifest.json` with version strings and hashes.
- `src/build.ts` — runs all Phase 3 stages and writes the build report.
- `output/audit-report.md` — readable report with numbers, licences and reject samples.
- `output/audit-report.json` — full numbers, file hashes, source URLs.
- `output/kaikki-usable-words.tsv` — usable Kaikki words (word, tokens, POS, gloss).
- `output/corpus-frequent-words.tsv` — top 5,000 clear-licence corpus forms by total count.
- `output/curator-review-glossed.csv` — review candidates that already have a Kaikki gloss (empty reviewer columns).
- `output/curator-review-needs-gloss.csv` — review candidates that need an English gloss (empty reviewer columns).
- `output/curator-review-rejected.csv` — forms dropped by the review filters, with the reason.
- `output/curator-review-report.md` — review list numbers, reject examples and method.
- `output/lexicon.sqlite` — draft lexicon database (`words`, `lexicon_meta`), 116,777 words.
- `output/tileset.json` — draft tile counts and points for the 49 derived units.
- `output/manifest.json` — draft version `0.1.0-draft`, hashes, word count (116,777), licence note and placeholder download URL.
- `output/lexicon-build-report.md` — build numbers, tile table, validation result and draft status.
- `output/unrecognised.txt` — tokenise failures (header only when there are none).
- `REVIEWER_GUIDE.md` — short guide for the Shona reviewer: how to fill the `review_*` columns, with examples of accept, reject, fix and merge.
- `../../packages/core/src/alphabet.ts`, `tokenise.ts` — 49-unit alphabet and longest-match tokeniser.

## Licences

See `ATTRIBUTION.md`. Data files in `data/raw/` are not committed.
