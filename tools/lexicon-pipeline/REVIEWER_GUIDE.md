# Reviewer Guide — Curator Review CSV

This guide is for the Shona reviewer.
It explains how to fill the empty `review_*` columns in:

- `output/curator-review-glossed.csv` — words that already have a Kaikki/Wiktionary gloss.
- `output/curator-review-needs-gloss.csv` — words that need an English gloss.

Do not change the other columns. They hold the corpus evidence.
Do not add or delete rows in the middle of the file. Add new rows at the end if you must.
Save the file as CSV (UTF-8). Keep the header row.

## What each empty column is for

| Column | How to fill it |
|---|---|
| `review_decision` | Put one of: `accept`, `reject`, `fix`, `merge`. Use lowercase. |
| `review_pos` | Part of speech. Use a short tag: `noun`, `verb`, `adj`, `adv`, `pron`, `prefix`, `infix`, `intj`. |
| `review_gloss` | Short English meaning. Use lowercase. No full stop at the end. Put a comma between meanings. |
| `review_note` | Short reason for your choice. For `merge`, name the row to keep. |

Rules for the columns:

- `accept`: fill `review_pos` and `review_gloss` if they are empty. Leave `review_note` empty unless you want to add a hint.
- `reject`: leave `review_pos` and `review_gloss` empty. Write the reason in `review_note`.
- `fix`: write the correct `review_pos` and `review_gloss`. Write what you changed in `review_note`.
- `merge`: write `merge into <word>` in `review_note`. Fill `review_pos` and `review_gloss` only if the kept row needs them.

## The four decisions

**accept** — The word is a correct Shona word and the part of speech and gloss are right.
For a row in `curator-review-needs-gloss.csv`, add the part of speech and the gloss.
For a row in `curator-review-glossed.csv`, check the Kaikki gloss and keep it. If it is right, you can leave `review_pos` and `review_gloss` empty, or copy the Kaikki values into them.

**reject** — The word must not ship. It is not a Shona headword, or it is noise.
Examples: an English word, a name, a typing error, or a broken form.
Write the reason in `review_note`. Leave the POS and gloss empty.

**fix** — The word is a correct Shona word, but the Kaikki POS or gloss is wrong, too narrow, or not clear.
Write the corrected values in `review_pos` and `review_gloss`.
Explain the change in `review_note`.

**merge** — Two rows are the same word in different spelling or form. Keep one row and merge the other.
Write `merge into <word>` in `review_note`, where `<word>` is the row to keep.
If the kept row has no gloss, add the POS and gloss on the kept row.

## Examples

These examples use real rows from the two CSV files. Blank cells are shown as empty.

| File | word | kaikki_pos | kaikki_gloss | review_decision | review_pos | review_gloss | review_note |
|---|---|---|---|---|---|---|---|
| glossed | `bhachi` | noun | jacket | accept | | | |
| needs-gloss | `nhau` | | | accept | noun | news, story | |
| glossed | `mwedzi` | noun | moon | fix | noun | moon, month | Kaikki gloss is too narrow. |
| needs-gloss | `memo` | | | reject | | | English word. Not Shona. |
| glossed | `bhatye` | noun | alternative form of bhachi | merge | | | merge into bhachi |

Notes on the examples:

- `bhachi` is correct as it is. The decision is `accept`. The Kaikki gloss stays.
- `nhau` has no gloss yet. The reviewer adds `noun` and `news, story`.
- `mwedzi` also means "month". The reviewer marks `fix` and gives the fuller gloss.
- `memo` is an English word that came in from web text. The reviewer marks `reject` and gives the reason.
- `bhatye` is another form of `bhachi`. The reviewer marks `merge` and names `bhachi` as the row to keep.

## Gloss style

- Use short, plain English: `year`, not `a period of twelve months`.
- Use lowercase. Do not end with a full stop.
- Put a comma between meanings: `moon, month`.
- Do not write "alternative form of ..." as a gloss. Use `merge` for that.
- If you are not sure of a word, mark it `reject` and write `unsure` and your question in `review_note`.
