# Shona Word Wars — Improvement Notes

These are suggested changes and risks I found while reading the three specs and the repository. None are applied yet. Each one needs your decision.

## 1. Dictionary licence is the top blocker (must fix)

The existing `Dictionary/Processed/shona_dictionary_entries.csv` (32,527 rows) was built from scanned pages of **Duramazwi**. The consolidated spec (§12.1) lists Duramazwi as **proprietary, commercial use: No**, and the confirmed decision D3 says to use the **open-licence path** (Crúbadán, Kaikki/Wiktionary, Leipzig).

So the current CSV cannot be bundled in a shipped app as it is.

**Status (2026-12-30):** Path A was chosen. Open text corpora are now downloaded (OPUS pairs, Shona Wikipedia, MADLAD-400, mC4, speech transcripts) and audited in `tools/lexicon-pipeline/`. Crúbadán and Leipzig are still blocked by network timeouts. The top blocker is now **glosses**: Kaikki has only 474 usable glossed words, while the corpora hold 620,292 raw word forms (mostly inflected, names or noise). Every word that ships needs a gloss and curator review.

**Suggestion:** treat the current CSV as a review prototype only. Pick one path:

- Build the v1 lexicon from open sources (Crúbadán + Kaikki + Leipzig), as D3 says.
- Or get written permission from the Duramazwi publisher.
- Or keep the CSV for internal tests and never ship it.

## 2. The existing data does not match the spec schema

The current CSV has no English glosses, no frequency ranks, and no part-of-speech vocabulary, and about 1,800 rows are flagged as damaged OCR. The spec needs `definition_english`, `frequency_rank`, `token_key`, and a curated word list with headwords only. The current per-row `notes`/`flag` format is a review log, not the game format.

**Suggestion:** keep the current `backend/` review app as the curator tool (or as an example), and add the new `tools/lexicon-pipeline/` that outputs `lexicon.sqlite`, `tileset.json` and `manifest.json` as the spec says.

**Note on web dumps:** mC4 Shona includes pages that are not Shona (for example Dutch shoe ads), and Wikipedia text includes names such as `rwanda`. The first curator review list (`tools/lexicon-pipeline/output/curator-review-*.csv`, 2026-12-30) already applies 2+ source overlap, web frequency ≥ 3, a casing rule for names, an English word list and Shona spelling rules. It still needs the Shona reviewer to check the rows. OPUS CCAligned has no single clear licence; check it before shipping.

## 3. The current alphabet script differs from the spec

`backend/src/letters.js` uses 36 graphemes (it has `mh`, `nh` but not `bv`, `pf`, `dy`, `dzv`, `mb`, `nd`, `ng`, `nj`, `nz`, `nzv`, `rw`, `sv`, `ts`, `tsv` and `n'` is written as `n'` in a different order). The spec has **49 units**.

**Suggestion:** move tokenisation into `packages/core/alphabet.ts` and use it everywhere. Delete the old `letters.js` logic or make it call the new tokeniser. `tsv` and `dzv` are three characters — oldest code handles them, but check the full list.

## 4. Blank letter value: clarify scoring

Spec §10 says a blank scores 0 even on DL/TL ("blank on DL/TL = 0, no error"). That is clear. But the spec should also say if the **7-tile bonus** counts a blank as one of the 7 tiles. The text says "They still count toward the 7-tile bonus", so yes. Keep this as a test case.

## 5. Word Spy needs your confirmation (M1)

The monetisation spec marks Word Spy as "assumed meaning". It reveals 3 random tiles of one opponent for the rest of your turn. Please confirm this is what you want. This is also a privacy-sensitive feature for online games, so it must return only those 3 tiles from the server.

## 6. Age rating and ads (M6) — decide early

AdMob changes the design a lot if the app targets children under 13. Decide the age rating before Phase 10 (ads). If under-13 is a target, boosts should be token-only or use child-safe ad settings.

## 7. Scrabble Go look: inspiration, not copying

"Mimic Scrabble Go UI / UX" is a good direction for feel: tactile 3D tiles, wooden board, clear premium squares, satisfying tile drop, a simple scoreboard and a bottom rack. But do **not** copy Scrabble Go's assets, logo, board art, fonts, sounds or exact layout. Scrabble is a trademark of Hasbro and Mattel, and Scrabble Go is owned by Scopely. A clone that copies protected assets or branding can be blocked from the stores.

**Suggestion:** follow the interaction patterns and polish, but use original art, original sounds and the name "Shona Word Wars". Check the name before store submission. See `UI_DIRECTION.md`.

**Status (2026-12-31):** the app now uses an original "Zambezi & Msasa" design system with bundled open-licence fonts (Boogaloo, Capriola, Spline Sans Mono, Material Symbols) and original shapes and colours. No Scrabble Go assets are used.

## 8. Use a shared TypeScript logic package

The specs assume the same rules run on the phone, in the bot, in the tooling and later on the server (spec §14.2). Put all rules in `packages/core` (pure, no React Native imports) and import it everywhere. This makes tests fast and server validation a copy-paste later.

## 9. Board rendering performance

A 15×15 board with 225 cells and tile effects can be slow in plain React Native views. Suggestion: draw the board with `@shopify/react-native-skia` (or a single canvas) and keep tile state in a small store (`zustand`). Test on a low-end Android phone in Phase 5.

## 10. Tile text for multi-letter units

Tiles like `dzv`, `nzv`, `tsv` are wide. The spec says use a condensed font with a corner point value. Suggestion: render the unit in small caps style (for example `Dzv` or `DZV` with a smaller first letter) and test all 49 units on one screen at the smallest phone width (320 pt) in Phase 5.

## 11. Offline-first and the ads note

The app should work fully offline. Rewarded ads do not work offline; the token route stays. Make sure the offer sheet shows the "video uses mobile data" note and a Wi-Fi-only setting (it is already in WF-16). Good.

## 12. Suggest a Word upload needs a backend

v1.0 saves suggestions locally and "uploads them when online". That needs a small server endpoint (Supabase function or similar), even without full async play. Suggestion: use a simple insert-only Supabase table with rate limit; it can ship in v1.0 without the full online game feature.

## 13. Analytics needs a provider

The monetisation spec lists analytics events but no provider. Suggestion: choose a privacy-friendly provider before Phase 10, and let the user turn it off in Settings (also helps with child privacy).

## 14. The repo has no game code yet

Right now the repo holds only the dictionary pipeline and the review backend. The game will be new code in `apps/mobile/` and `packages/`. The existing `backend/` review app can stay as a tool. Consider moving `backend/` to `tools/review-backend/` and `Dictionary/` to `dictionary-archive/` later, so the root stays clear. This is optional and can wait.

## 15. Test first, UI later

The spec's own instruction is strong: "Do not start the board UI until validation and scoring are green." The plan follows this. It saves rework.
