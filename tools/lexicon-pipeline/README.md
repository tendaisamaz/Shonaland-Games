# Lexicon pipeline

Tools that build the game's Shona word list from open-licence sources (spec §12.9).

**Chosen path (D3):** Path A, open sources only. Do not use `Dictionary/Processed/` (Duramazwi) here.

## Status (2026-12-30)

| Stage | State | Output |
|---|---|---|
| Download sources | Done for 9 clear-licence corpora + Kaikki. Blocked: Crúbadán, Leipzig | `data/raw/` (gitignored) |
| Stage 0 audit | Done | `output/audit-report.md`, `output/audit-report.json` |
| Stage 1 curator review list | Done | `output/curator-review-glossed.csv`, `output/curator-review-needs-gloss.csv`, `output/curator-review-rejected.csv`, `output/curator-review-report.md` |
| Clean, tokenise, derive, tileset, package | Not started | Phase 3 |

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
make test         # tokeniser tests in packages/core
make audit        # prints counts, writes output/ (about 3 minutes with web dumps)
make review       # writes the curator review CSVs (about 3 minutes)
```

`make audit` reads `data/raw/`. Use `node src/audit.ts --raw=<dir> --out=<dir>` to point at other folders. It needs `unzip`, `tar` and `gzip` on the PATH.

## Files

- `src/clean.ts` — clean-stage filters from spec §12.2, with reason codes.
- `src/audit.ts` — stage 0 audit. Reads every source, counts usable forms and overlap.
- `src/review.ts` — stage 1 curator review list. Clear-licence forms in 2+ sources, with proper-noun, English and spelling filters; splits words with a Kaikki gloss from words that need a gloss.
- `output/audit-report.md` — readable report with numbers, licences and reject samples.
- `output/audit-report.json` — full numbers, file hashes, source URLs.
- `output/kaikki-usable-words.tsv` — usable Kaikki words (word, tokens, POS, gloss).
- `output/corpus-frequent-words.tsv` — top 5,000 clear-licence corpus forms by total count.
- `output/curator-review-glossed.csv` — review candidates that already have a Kaikki gloss (empty reviewer columns).
- `output/curator-review-needs-gloss.csv` — review candidates that need an English gloss (empty reviewer columns).
- `output/curator-review-rejected.csv` — forms dropped by the review filters, with the reason.
- `output/curator-review-report.md` — review list numbers, reject examples and method.
- `REVIEWER_GUIDE.md` — short guide for the Shona reviewer: how to fill the `review_*` columns, with examples of accept, reject, fix and merge.
- `../../packages/core/src/alphabet.ts`, `tokenise.ts` — 49-unit alphabet and longest-match tokeniser.

## Licences

See `ATTRIBUTION.md`. Data files in `data/raw/` are not committed.
