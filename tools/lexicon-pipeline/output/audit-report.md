# Lexicon Audit — Stage 0

Generated: 2026-12-30T02:50:17.323Z

## Verdict

- Usable words from Kaikki (each with an English gloss): **474**.
- Raw candidate word forms from clear-licence corpus sources: **620292** (8 sources). This is not a headword count: it includes inflected verbs, names and foreign noise.
- Of those, seen in 2 or more clear sources: **150493**; in 3 or more: **60735**.
- Clear-licence non-web sources only (OPUS, Wikipedia, speech): **197218** forms.
- Including sources whose licence needs a check: **635642** forms.
- Kaikki words seen in clear-licence corpora: **445** of 474.
- Clear-licence corpus forms with no Kaikki gloss yet: **619847**. These need a gloss and curator review before v1.0.
- v1.0 target from the spec: 5000–8000 words.

## Sources

| Source | Licence | Status | Raw input | Distinct forms | Candidate forms | Notes |
|---|---|---|---|---|---|---|
| Kaikki / Wiktionary (Shona) | CC BY-SA 3.0 | ok | 554 entries | 474 | 474 (474 glossed) | Headword rows from the English Wiktionary extract (Kaikki). Non-headword forms were not counted. |
| Crúbadán (sna) word list | CC BY 4.0 | missing | 0 entries | — | 0 | Not downloaded: crubadan.org timed out from the build VM on 2026-12-30; no archived copy of sna.zip exists. Save the zip as data/raw/sna.zip and rerun. |
| Leipzig Corpora Collection (Shona) | Leipzig terms (check current terms) **(check)** | missing | 0 docs/lines | — | 0 | Not downloaded: downloads.wortschatz-leipzig.de timed out from the build VM, and the Hugging Face Leipzig loader points back to that same host. Save a Shona corpus as data/raw/sna_*.tar.gz (or its *-sentences.txt) and rerun. |
| OPUS bible-uedin (en–sn) | CC0 1.0 | ok | 62049 pairs (Shona side) | 62390 | 62390 | Shona side of the aligned Bible sentences. |
| OPUS Tatoeba (en–sn) | CC BY 2.0 FR | ok | 42 pairs (Shona side) | 84 | 84 | Shona side of Tatoeba example sentences. |
| OPUS translatewiki (en–sn) | CC BY 3.0 | ok | 1678 pairs (Shona side) | 1837 | 1837 | Shona side of software interface strings (short phrases, few full words). |
| OPUS wikimedia (en–sn) | CC BY-SA 4.0 | ok | 1374 pairs (Shona side) | 9150 | 9150 | Shona side of Wikimedia interface strings. |
| OPUS CCAligned (en–sn) | Web sources; OPUS says "same licence as the original sources" **(check)** | ok | 86867 pairs (Shona side) | 82881 | 82881 | Shona side of web-crawled sentence pairs. Check source licences before shipping a shipped build that uses these words. |
| Shona Wikipedia plain-text dump | CC BY-SA 4.0 (Wikimedia text) | ok | 24452 docs/lines | 120217 | 120217 | Plain text of sn.wikipedia.org articles (CC BY-SA). Web text: many inflected forms and names. |
| MADLAD-400 clean Shona (sn) | ODC-BY | ok | 60196 docs/lines | 890661 | 289296 (count ≥ 3) | Clean, document-level web text from Common Crawl. Contains ads, foreign text and inflected forms. Counts only word forms seen at least 3 times in the file. |
| mC4 Shona (sn) | ODC-BY | ok | 326392 docs/lines | 4268588 | 339577 (count ≥ 3) | Web-crawl text. Noisy: many pages are not Shona. Counts only word forms seen at least 3 times in one shard; treat them as raw, not reviewed. |
| Shona speech transcripts (Professor/shona-speech-data) | CC BY 4.0 | ok | 14809 docs/lines | 36453 | 36453 | Human-written transcripts of spoken prompts (descriptions of images). Spoken style, not dictionary headwords. |

## Corpus sources in detail

| Source | File size | Word tokens read | Top words | Rejected forms (by reason) | Missing note |
|---|---|---|---|---|---|
| crubadan | — | — | — | — | Not downloaded: crubadan.org timed out from the build VM on 2026-12-30; no archived copy of sna.zip exists. Save the zip as data/raw/sna.zip and rerun. |
| leipzig | — | — | — | — | Not downloaded: downloads.wortschatz-leipzig.de timed out from the build VM, and the Hugging Face Leipzig loader points back to that same host. Save a Shona corpus as data/raw/sna_*.tar.gz (or its *-sentences.txt) and rerun. |
| opus-bible-uedin | 4.89 MB | 912847 | kuti (11672), zvino (10994), kana (10055), nokuti (9786), asi (8890), jehovha (8318), akati (7422), mwari (5305), mwanakomana (4277), iye (4246) | too_long 467, lxq 81, untokenisable 11, stopword 7, too_short 3 |  |
| opus-tatoeba | 0.01 MB | 103 | nyama (3), dovi (3), parafini (3), kuguta (3), imba (3), kuenda (2), anoda (2), ndinozogara (2), pano (2), chitoro (2) | lxq 3 |  |
| opus-translatewiki | 0.04 MB | 5840 | zanhi (143), ye (84), strong (82), mazanhi (77), kuti (55), ringa (53), gender (53), mushandisi (49), kana (47), hapana (42) | lxq 50, untokenisable 24, stopword 8, too_long 4, too_short 3 |  |
| opus-wikimedia | 0.18 MB | 27680 | uye (652), muna (362), kuti (256), kubva (131), kana (102), zimbabwe (92), empty (89), rake (85), basa (78), yake (78) | lxq 1006, untokenisable 472, stopword 51, too_short 22, too_long 12 |  |
| opus-ccaligned | 8.71 MB | 1191582 | uye (36008), kuti (17177), kana (11727), pamusoro (6389), kubva (5733), iwe (4890), kune (3416), pamwe (3368), iyo (3271), asi (3193) | lxq 16120, untokenisable 7387, too_long 440, stopword 85, too_short 40, repeated 38 |  |
| wikipedia-shona | 3.09 MB | 1360382 | vanoti (26861), kureva (26339), kana (17979), mazwi (15505), mitauro (15137), inoti (13426), ari (11380), iri (11130), mazita (10999), zita (10091) | lxq 24135, untokenisable 7317, too_long 459, stopword 85, too_short 47, repeated 16 |  |
| madlad-sn-clean | 92.47 MB | 32512919 | uye (791732), kuti (526351), kana (341512), iyo (217935), kune (158985), iwe (157459), kubva (130481), asi (127843), iri (97928), pane (96751) | lxq 306035, untokenisable 156091, too_long 19236, repeated 939, stopword 765, too_short 392 |  |
| mc4-sn | 231.14 MB | 64257997 | mu (1028530), ko (511011), ku (375008), kuti (343729), muri (305028), uye (294813), na (251188), rwanda (233885), wa (202892), ari (197317) | lxq 1205565, untokenisable 884173, too_long 98712, repeated 6856, stopword 2719, too_short 1444 |  |
| shona-speech | 6.26 MB | 342618 | kuti (7397), pane (6969), ruvara (5374), uye (4853), ine (4065), vanhu (3365), kune (2670), iri (2184), iyi (2167), mune (2055) | lxq 345, untokenisable 245, too_long 174, stopword 17, too_short 15 |  |

## Kaikki breakdown

- Rows: 554; unique usable token keys: 474.
- With an English gloss: 474.
- File: `data/raw/kaikki-shona.jsonl` (sha256 `46c328088fea60c1c41e4f93df4ab1a2972b901408d631322e1f4c0949998c39`).
- Usable words by part of speech (before dedupe):
  - noun: 381
  - verb: 59
  - adj: 30
  - prefix: 14
  - adv: 3
  - pron: 2
  - infix: 2
  - intj: 1
- Rejected candidates:
  - uppercase: 51 — examples: `A`, `China`, `Zimbabwe`, `Simba`, `Sv`, `chiShona`, `Harare`, `Josefa`
  - too_short: 6 — examples: `u-`, `sv`, `vh`, `zv`, `dzv`, `tsv`
  - characters: 4 — examples: `ɀ`, `ȿ`, `dɀ`, `tȿ`
  - stopword: 1 — examples: `-i`
  - untokenisable: 1 — examples: `muzvcazi`

## Method

- Alphabet: 49 candidate units from spec §2.2. Longest-match tokeniser (3 → 2 → 1).
- Filters from spec §12.2: uppercase in the original (Kaikki and Crúbadán only), l/x/q, non a-z/ apostrophe characters, URL/HTML, repeated runs over 3, English stopwords, failed tokenisation, fewer than 2 or more than 15 tokens.
- Text corpora are lowercased first, because sentences start with a capital letter.
- Tone marks are removed before checking ("fá" → "fa"). Headwords are split on spaces and hyphens.
- Dedupe by `token_key` (tokens joined by U+001F).
- Corpus counts count word forms, not dictionary headwords. Web dumps (MADLAD, mC4) keep only forms seen at least 3 times in one file, to cut single-use noise and memory use.

## Files

- `output/audit-report.json` — full numbers, licences, file hashes.
- `output/kaikki-usable-words.tsv` — every usable Kaikki word with tokens, POS and gloss.
- `output/corpus-frequent-words.tsv` — top 5,000 clear-licence corpus word forms by total count.
