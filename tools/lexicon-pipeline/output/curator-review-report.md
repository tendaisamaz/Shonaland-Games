# Curator Review — Candidate Headwords (first pass)

Generated: 2026-12-30T03:44:03.805Z

## Scope

- Clear-licence corpus sources only. Sources with licence status "check" (CCAligned, Leipzig) are not used.
- Words must appear in **2 or more** clear-licence sources (source = one of the corpora below, not one file).
- Filters from `clean.ts` (spec §12.2) were applied when the corpus was scanned.
- Extra review filters: proper nouns, English leaks and non-Shona spelling. See Method.
- This is a review list, not a final lexicon. Every row needs reviewer sign-off and an English gloss before v1.0.

## Results

- Clear-licence forms seen in 2+ sources before review filters: **150491**
- After filters — already has a Kaikki gloss: **407** → `output/curator-review-glossed.csv`
- After filters — needs a gloss: **116370** → `output/curator-review-needs-gloss.csv`
- Rejected by review filters: **33714** → `output/curator-review-rejected.csv`
- Forms seen in only 1 clear source (not in review list): **469799**

### Reject reasons

- foreign_ending: **17418** — examples: `munun`, `mukadz`, `naaron`, `wan`, `wais`, `nen`, `pam`, `mar`, `joh`, `bar`
- proper_noun: **15879** — examples: `mwari`, `wamwari`, `muedheni`, `jehovha`, `kweasiria`, `weedheni`, `najehovha`, `samwari`, `rajehovha`, `pajehovha`
- english_word: **417** — examples: `demo`, `version`, `password`, `start`, `time`, `search`, `page`, `edit`, `https`, `org`

### Top glossed candidates

gore, mwedzi, mu, ku, na, vanhu, nguva, munhu, zvinhu, pasi, chinhu, pa, zuva, imba, va, nyama, mbudzi, nzira, mari, ka, nyaya, simba, baba, mwaka, mwana, mukadzi, mvura, gumi, ma, muviri, musoro, simbi, nhoroondo, ndi, bhuku, refu, mwoyo, kuverenga, mafuta, vakadzi, musikana, moto, moyo, ruoko, zhinji, ona, mukomana, shoma, ropa, svondo

### Top candidates that need a gloss

ari, kwazvo, kuenda, pano, yangu, rose, wose, uye, kuti, kana, asi, wa, iri, kubva, iyi, pane, uyu, izvi, pamusoro, imwe, kuita, mune, yako, ane, izvo, vari, basa, saka, sei, nzvimbo, kuva, zviri, mumwe, pakati, unogona, kusvika, vamwe, ichi, uri, ne, iye, mamwe, panguva, muna, zvimwe, zvese, kuna, rimwe, ruzivo, makore

## CSV columns

| Column | Meaning |
|---|---|
| `word` | Normalised word form (tone marks removed, lowercase). |
| `tokens` | Alphabet units, split by spaces. |
| `source_count` | Number of clear-licence corpora where the word appears. |
| `sources` | Corpus ids, separated by `;`. |
| `corpus_count` | Total occurrences in the clear-licence corpora. |
| `upper_mid` | Times the word was capitalized in the middle of a sentence (name signal). |
| `lower` | Times the word was lowercase. |
| `kaikki_pos` | Part of speech from Kaikki/Wiktionary (glossed file only). |
| `kaikki_gloss` | English gloss from Kaikki/Wiktionary (glossed file only). |
| `review_decision` | Blank for the reviewer: `accept`, `reject`, `fix`, or `merge`. |
| `review_pos` | Blank for the reviewer: part of speech. |
| `review_gloss` | Blank for the reviewer: English gloss. |
| `review_note` | Blank for the reviewer: notes. |

Rows are sorted by `source_count` (high to low), then `corpus_count` (high to low), then word.

## Method

- Corpus scan keeps case evidence. A word is flagged `proper_noun` when it was capitalized in the middle of a sentence at least 5 times and at least 80% of its non-sentence-start occurrences are capitalized (95% when only web sources have case evidence). A capital only counts as name evidence when the word follows a plain space: capitals at sentence starts and after punctuation (comma, colon, quote, heading) are ignored, because Shona direct speech and headlines use capitals. Web dumps (MADLAD, mC4) title-case many words, so non-web sources (OPUS, Wikipedia, speech) give the casing evidence when they have at least 5 cased occurrences; web evidence is the fallback. A word with a Kaikki gloss is never dropped as a proper noun.
- `english_word` uses a list of common English words and web/UI terms that are not already English stopwords (`free` was a top corpus word).
- `foreign_ending`: Shona words end in a vowel. Forms that end in a consonant are dropped as foreign words or noise. No usable Kaikki word ends in a consonant.
- `foreign_c`: in Shona, `c` only appears in `ch`. Forms with another `c` are dropped. No usable Kaikki word has another `c`.
- Web dumps (MADLAD, mC4) still keep only forms seen at least 3 times in one file, as in the audit.
- Kaikki words are joined on `token_key`. `curator-review-glossed.csv` holds rows with a non-empty Kaikki gloss; all other rows are in `curator-review-needs-gloss.csv`.

## Clear-licence sources used

| Source id | Name | Licence |
|---|---|---|
| opus-bible-uedin | OPUS bible-uedin (en–sn) | CC0 1.0 |
| opus-tatoeba | OPUS Tatoeba (en–sn) | CC BY 2.0 FR |
| opus-translatewiki | OPUS translatewiki (en–sn) | CC BY 3.0 |
| opus-wikimedia | OPUS wikimedia (en–sn) | CC BY-SA 4.0 |
| wikipedia-shona | Shona Wikipedia plain-text dump | CC BY-SA 4.0 (Wikimedia text) |
| madlad-sn-clean | MADLAD-400 clean Shona (sn) | ODC-BY |
| mc4-sn | mC4 Shona (sn) | ODC-BY |
| shona-speech | Shona speech transcripts (Professor/shona-speech-data) | CC BY 4.0 |
