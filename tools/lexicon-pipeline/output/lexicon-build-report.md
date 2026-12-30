# Lexicon Build Report — 0.1.0-draft

Build date: 2026-12-30

## Result

- Words in lexicon: **116777** (reviewed: 0, unreviewed: 407, needs gloss: 116370).
- Rows read: 116777; duplicates merged: 0.
- Without English gloss (kept as needs_gloss): 116370; without part of speech: 116370.
- Dropped: clean rejects 0.
- Review decisions skipped: none.
- Tokenise failures: 0 (0.00%). See `unrecognised.txt`.
- Derived alphabet: **49 units**.
- Derivation warnings: none.
- Validation: **PASS** (T1 0 errors, T2 0, T3 0, lexicon 0).

## Status

- This build has 116777 words, above the spec v1.0 target of 5,000–8,000. It is a working draft from the review lists; the v1 bundle will select reviewed, glossed words.
- 407 words are unreviewed. This is a draft bundle, not a shippable v1 lexicon.
- 116370 words have no English gloss yet. They are kept for later review and marked `needs_gloss`; their `definition_english` is empty.

## Tile set

- Version: 0.2.0-draft
- Unit tiles: 98; blanks: 2; total: 100.
- Vowel share: 45.0%; vowels per 7-tile rack: 3.15.
- Alphabet hash: `6fba4d01ba571991c4b57711344be16324621a6a59905412f933edda71a434f1`
- Tileset hash: `843cdca297706ca2044fdf4e4072b67a0b3a77d2cbe979f986a27d76801fd91e`

| Unit | Tiles | Points | Token weight |
|---|---|---|---|
| `a` | 12 | 1 | 49543861 |
| `b` | 1 | 3 | 2451100 |
| `bh` | 1 | 4 | 430752 |
| `bv` | 1 | 4 | 482349 |
| `ch` | 1 | 3 | 3410033 |
| `d` | 1 | 3 | 1559976 |
| `dh` | 1 | 6 | 296610 |
| `dy` | 1 | 6 | 111466 |
| `dz` | 1 | 3 | 3236447 |
| `dzv` | 1 | 6 | 20062 |
| `e` | 8 | 1 | 19163904 |
| `f` | 1 | 4 | 975733 |
| `g` | 1 | 3 | 2141774 |
| `h` | 1 | 3 | 1751434 |
| `i` | 10 | 1 | 29802465 |
| `j` | 1 | 6 | 264025 |
| `k` | 3 | 1 | 19296243 |
| `m` | 2 | 2 | 11265661 |
| `mb` | 1 | 3 | 1841481 |
| `mh` | 1 | 6 | 310636 |
| `n` | 2 | 2 | 12356095 |
| `n'` | 1 | 8 | 16499 |
| `nd` | 1 | 3 | 2842830 |
| `ng` | 1 | 3 | 3277645 |
| `nh` | 1 | 4 | 1027310 |
| `nj` | 1 | 6 | 219451 |
| `ny` | 1 | 4 | 1533062 |
| `nz` | 1 | 4 | 774349 |
| `nzv` | 1 | 6 | 213886 |
| `o` | 7 | 1 | 16216954 |
| `p` | 1 | 2 | 3529845 |
| `pf` | 1 | 6 | 270274 |
| `r` | 3 | 1 | 14076398 |
| `rw` | 1 | 4 | 1028673 |
| `s` | 2 | 2 | 6115297 |
| `sh` | 1 | 4 | 1390037 |
| `sv` | 1 | 6 | 225626 |
| `t` | 2 | 2 | 7582698 |
| `ts` | 1 | 4 | 558968 |
| `tsv` | 1 | 6 | 192861 |
| `ty` | 1 | 6 | 61087 |
| `u` | 8 | 1 | 23620107 |
| `v` | 1 | 2 | 5147738 |
| `vh` | 1 | 6 | 217445 |
| `w` | 2 | 2 | 6670634 |
| `y` | 1 | 2 | 5599351 |
| `z` | 1 | 4 | 1366333 |
| `zh` | 1 | 6 | 149184 |
| `zv` | 1 | 3 | 3469871 |

## Sources and files

- Input: `output/curator-review-glossed.csv`
- Input: `output/curator-review-needs-gloss.csv`
- `lexicon.sqlite` — sha256 `bd726661c53b24cc7867f36c033700696a4c2e6ec0539f868519bf50bbc46197`, 15765504 bytes.
- `tileset.json` — tile counts and points for every derived unit.
- `manifest.json` — version, hashes, download URL and licence note.
- `unrecognised.txt` — tokenise failures (header only when there are none).
- Sources and licences: see `ATTRIBUTION.md` and `docs/LEXICON_UPDATES.md`.
