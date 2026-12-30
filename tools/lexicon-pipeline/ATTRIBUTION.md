# Lexicon Attribution (draft)

This file records the sources and licences for the Shona Word Wars lexicon.
It is a draft for Phase 1. The final list is locked in Phase 3.

## Sources

| Source | What we use | Licence | Commercial use | Status (2026-12-30) |
|---|---|---|---|---|
| Kaikki / Wiktionary (English), Shona extract | Headwords, English glosses, part of speech | CC BY-SA 3.0 | Yes, share-alike and credit | Downloaded: 554 entries → 474 usable headwords |
| Crúbadán (sna), Kevin Scannell | Shona word list with frequencies | CC BY 4.0 | Yes, with credit | Not fetched: crubadan.org timed out; no archived copy |
| Leipzig Corpora Collection (Shona) | Sentence examples and frequencies | Leipzig terms (check current terms) | Yes, with attribution | Not fetched: downloads host timed out; HF Leipzig loader points back to it |
| OPUS bible-uedin (en–sn) | Shona sentences | CC0 1.0 | Yes | Downloaded |
| OPUS Tatoeba (en–sn) | Shona example sentences | CC BY 2.0 FR | Yes, with credit | Downloaded |
| OPUS translatewiki (en–sn) | Shona interface strings | CC BY 3.0 | Yes, with credit | Downloaded |
| OPUS wikimedia (en–sn) | Shona interface strings | CC BY-SA 4.0 | Yes, share-alike and credit | Downloaded |
| OPUS CCAligned (en–sn) | Shona web sentence pairs | OPUS says "same licence as the original sources" | **Check before use** | Downloaded; do not ship until the source licence is checked |
| Shona Wikipedia plain-text dump (ffatty/plaintext-wikipedia-full-shona) | Shona article text | CC BY-SA 4.0 (Wikimedia text) | Yes, share-alike and credit | Downloaded |
| MADLAD-400 clean Shona (sn), Allen AI | Web text | ODC-BY | Yes, with attribution | Downloaded (1 file, 92 MB) |
| mC4 Shona (sn), Allen AI | Web text | ODC-BY | Yes, with attribution | Downloaded (8 shards, 231 MB). Very noisy |
| Shona speech transcripts (Professor/shona-speech-data) | Spoken sentences | CC BY 4.0 | Yes, with credit | Downloaded (manifest, 14,809 transcripts) |
| Curated words (Suggest a Word) | Words added by reviewers | To be set by the project owner | Yes | Not started |

## Required credit text (for the in-app Licences screen and store listing)

- **Crúbadán:** Kevin Scannell, The Crúbadán Project, https://crubadan.org/ — CC BY 4.0 (only if used).
- **Wiktionary / Kaikki:** Based on Wiktionary data extracted via Wiktextract, https://kaikki.org/ and https://www.wiktionary.org/ — CC BY-SA 3.0.
- **OPUS:** J. Tiedemann, OPUS — Parallel Data, Tools and Interfaces in LREC 2012, https://opus.nlpl.eu/. Each corpus keeps its own licence (see table).
  - bible-uedin — CC0 1.0.
  - Tatoeba — CC BY 2.0 FR, https://tatoeba.org/.
  - translatewiki — CC BY 3.0, https://translatewiki.net/.
  - wikimedia — CC BY-SA 4.0.
  - CCAligned — El-Kishky et al., EMNLP 2020; licence follows original web sources.
- **Wikipedia:** Shona Wikipedia contributors, https://sn.wikipedia.org/ — CC BY-SA 4.0.
- **MADLAD-400:** Kudugunta et al., 2023, Allen Institute for AI, https://huggingface.co/datasets/allenai/MADLAD-400 — ODC-BY.
- **mC4:** Xue et al., 2021, Allen Institute for AI, https://huggingface.co/datasets/allenai/c4 — ODC-BY.
- **Shona speech transcripts:** Professor/shona-speech-data, https://huggingface.co/datasets/Professor/shona-speech-data — CC BY 4.0.
- **Leipzig Corpora Collection:** Leipzig University, https://wortschatz.uni-leipzig.de/ — per Leipzig terms (only if used).

## Open items

- [ ] Get the Crúbadán and Leipzig files, then record their version, download date and sha256 in `output/audit-report.json`.
- [ ] Decide if CCAligned is acceptable. OPUS does not give one clear licence.
- [ ] Get a short legal read on CC BY-SA share-alike (and ODC-BY) for a derived database bundled in a closed-source app (spec D3).
- [ ] Confirm how the derived lexicon is licensed (spec recommends CC BY-SA for the data, proprietary for the app code).
- [ ] Do not ship raw web-dump word forms. They must pass curator review and have a gloss.
