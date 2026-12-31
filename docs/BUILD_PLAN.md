# Shona Word Wars — Build Plan

**Version:** 1.0 · 2026-12-29
**Goal:** build the v1.0 app described in `docs/specs/`, phase by phase, with a checkable progress log.
**Stack:** Expo (React Native, TypeScript) · SQLite (`expo-sqlite`) · Supabase (hosted project for sign-in; online play later) · AdMob (boosts, later).

---

## How to use this plan

1. Work one phase at a time, top to bottom.
2. Do not start a phase until the previous phase passes its **exit gate**.
3. Mark a step done by changing `[ ]` to `[x]` and adding the date and commit, for example:
   `- [x] T1/T2/T3 tests pass on the v1 lexicon — 2026-01-10 (a1b2c3d)`
4. Update the **Progress tracker** table in the same commit.
5. Each phase ends with one commit (or pull request) named `phase N: <short name>`.
6. Steps marked **(user)** need a decision or a human action from you or the Shona reviewer. All other steps are for me.

### Progress tracker

| Phase | Name | Status | Started | Finished | Commit |
|---|---|---|---|---|---|
| 0 | Docs and discovery | ✅ Done | 2026-12-29 | 2026-12-29 | docs |
| 1 | Lexicon audit and licensing **(user)** | 🟨 In progress — blocks: Crúbadán and Leipzig downloads; reviewer; D1 | 2026-12-30 | | |
| 2 | Core logic package (tokeniser, board, rules, scoring, lexicon version rules) | 🟨 In progress — alphabet, tokeniser, lexicon lookup, version rules, board, extraction, validation and scoring done (65 tests) | 2026-12-30 | | |
| 3 | Lexicon pipeline and tileset generator | 🟨 In progress — draft stages built from both review CSVs (116,777 words); T1–T3 pass; curator review and v1 bundle pending | 2026-12-30 | | |
| 4 | Turn engine, bag and persistence | ✅ Done — engine, seeded bag, endgame, SQLite store, local lexicon store and tests done (39 tests) | 2026-12-30 | 2026-12-30 | |
| 5 | App shell and "Zambezi & Msasa" visual system | 🟨 In progress — Expo SDK 58 shell restyled to the "Zambezi & Msasa" design system (teal, marigold, terracotta, indigo, cream; bundled Boogaloo/Capriola/Spline Sans Mono and Material Symbols icons), all screens and game overlays restyled, 31 screenshots in `screenshots/` replaced, live Pass & Play turn checked in web preview; native dev build, native font loading and phone test pending | 2026-12-30 | | |
| 6 | Playable board loop (local pass-and-play) | 🟨 In progress — playable in web preview: setup with bot seats/difficulty, first-tap zoom then place, drag with ghost/target, blank picker, recall, exchange, pass, pause, rejection copy, scoring, saving/resume, live results, pinch zoom, double-tap fit and Fit button; phone test pending | 2026-12-30 | | |
| 7 | Local UX completion (handoff, cards, overlays, results) | 🟨 In progress — Post-Play Card (bot collapsed by default), handoff overlay, Quick pass, Tiles Remaining, Results share/boosts, S-30 resume prompt, S-31 version warning, How to Play tour, haptics/sound hooks, score count-up, handoff fade, tile placement pop-in and rack refill animations with Reduce Motion; phone test pending | 2026-12-30 | | |
| 8 | Learning loop (Learn tab, Word Detail, Suggest a Word) | ✅ Done — vocabulary store, Learn search/filters, Word Detail tokens/gloss/toggles, Suggest local save with honest pending upload, Home learned count, board gloss sheet, Stats; web preview checked; no audio clips exist in draft data | 2026-12-30 | 2026-12-30 | |
| 9 | Bot opponent and tileset tuning | 🟨 In progress — trie, anchor generator, difficulty tiers, Easy pass fix, bot setup/turn/post-play done; draft tile set `0.2.0-draft` tuned to 45% vowels and 100-game simulation rerun (100/100 finished, 0 illegal moves, 8.06% scoreless turns, avg 65 ms, max 477 ms); draft tileset not locked; phone timing pending | 2026-12-30 | | |
| 10 | Boosts, wallet, ads (monetisation v1.0) | ⏭️ Skipped by user (2026-12-30) — monetisation and ads not built; shell routes not linked | | | |
| 11 | Polish, stats, settings, accessibility, cross-promo | 🟨 In progress — Settings, About/Licences, hosted Supabase "Sign in or sign up" with 6-digit email codes and saved templates, score preview, Place at… steppers, 44 pt zoom cells, offline banner (web), onboarding/tour, test pass report done; live email inbox test, phone usability test and native offline/sound pending | 2026-12-30 | | |
| 12 | Store release build (v1.0) | ⛔ Blocked — needs signing keys, store accounts and physical phone tests | | | |
| 13 | v1.1: async friend play, purchases, Supporter | ⬜ Later | | | |

**Legend:** ⬜ Not started · 🟨 In progress · ✅ Done · ⏸ Blocked

---

## Phase 0 — Docs and discovery

**Why:** put the three specs in the repo so every later step points to a written rule.

- [x] Transcribe Consolidated Spec v1.1 to `docs/specs/01-consolidated-spec.md`
- [x] Transcribe Monetisation Spec v1.0 to `docs/specs/02-monetisation-spec.md`
- [x] Transcribe Screens & Workflows v1.1 to `docs/specs/03-screens-and-workflows.md`
- [x] Write this build plan and progress tracker
- [x] Write improvement notes and the UI direction
- [ ] **(user)** Read and confirm the suggested changes in `IMPROVEMENTS.md`

**Exit gate:** docs are committed and readable on GitHub.

---

## Phase 1 — Lexicon audit and licensing **(user)**

**Why:** the word list is the foundation. A wrong word list or a wrong licence stops every later phase. The spec's stage 0 audit (§12.2) comes first.

**Decision needed:** the existing `Dictionary/Processed/` CSV is from scanned Duramazwi pages. Duramazwi is proprietary (spec §12.1: "Commercial use: No"). Choose one path:

- **Path A (spec default, D3):** build a new open-licence lexicon from Crúbadán, Kaikki/Wiktionary and Leipzig.
- **Path B:** get written permission from the Duramazwi publisher for the scanned data.
- **Path C:** use the scan data only for internal testing, never in a shipped build.

Steps:

- [x] **(user)** Choose Path A, B or C — Path A chosen on 2026-12-30
- [ ] **(user)** Name the Shona reviewer who signs off the alphabet and the word list
- [ ] **(user)** Confirm D1: is `rw` a unit? Are `ts`, `pf`, `bv` units? Is `nj` a unit?
- [ ] Download Crúbadán (sna) word list and frequencies — blocked: crubadan.org timed out from the build VM on 2026-12-30; no archived copy of `sna.zip` exists. Run `make fetch-crubadan` or drop `sna.zip` in `data/raw/`.
- [x] Download Kaikki Shona entries (definitions, part of speech) — 2026-12-30 (554 rows, sha256 `46c32808…`, in `data/raw/kaikki-shona.jsonl`, gitignored)
- [ ] Check Leipzig terms for Shona — page archived; live site and download host unreachable on 2026-12-30. Listed corpora: `sna_web_2012` (10K, 30K, full), `sna_community_2017` (full).
- [x] Write the audit script: count glossed Kaikki entries, usable Crúbadán/Leipzig words, and the overlap — `tools/lexicon-pipeline/src/audit.ts` (2026-12-30)
- [ ] Set the v1.0 word-count target and floor from the audit — wait for Crúbadán and Leipzig numbers
- [x] Write `ATTRIBUTION.md` and record every source licence — draft at `tools/lexicon-pipeline/ATTRIBUTION.md` (2026-12-30)
- [ ] **(user)** Get a short legal read on CC BY-SA (share-alike) for a bundled database in a proprietary app

> **Update requirement (2026-12-30):** the app must accept new lexicon versions after release. The spec's v1.0 scope said downloadable lexicon updates were out of scope. This is now a must. The design is in `docs/LEXICON_UPDATES.md`; the build steps are added to Phases 3, 4, 5–8 and 12 below.

- [x] Fetch extra open text sources from OPUS and Hugging Face: OPUS (bible-uedin, Tatoeba, translatewiki, wikimedia, CCAligned), Shona Wikipedia, MADLAD-400 clean, mC4, Shona speech transcripts — 2026-12-30. Licences in `tools/lexicon-pipeline/ATTRIBUTION.md`.
- [x] Build the first curator review CSV of candidate headwords — `tools/lexicon-pipeline/src/review.ts`, output in `tools/lexicon-pipeline/output/curator-review-*.csv` (2026-12-30). Clear-licence forms in 2+ sources; proper-noun, English and spelling filters; split by Kaikki gloss status.

**Audit result (2026-12-30):** Kaikki gives 554 entries → **474 usable words**, all with an English gloss. The 9 clear-licence corpus sources give **620,292 raw candidate word forms** (197,218 from non-web sources; 150,493 seen in 2+ sources; 60,735 in 3+). These are word forms, not headwords: they include inflected verbs, names and foreign noise. mC4 is very noisy. Crúbadán and Leipzig are still missing. The real bottleneck is now glosses: 445 of 474 Kaikki words appear in the corpora, but 619,847 corpus forms have no gloss yet. See `tools/lexicon-pipeline/output/audit-report.md`.

**Review list result (2026-12-30):** from the 150,491 clear-licence forms seen in 2+ sources, the review filters drop 33,714 (proper nouns 15,879; foreign/noise 17,418; English 417) and keep **116,777** candidates: **407 already glossed** by Kaikki (`curator-review-glossed.csv`) and **116,370 that need an English gloss** (`curator-review-needs-gloss.csv`). The rejected list with reasons is in `curator-review-rejected.csv`. See `tools/lexicon-pipeline/output/curator-review-report.md`.

**Exit gate:** audit report written, licence path picked, reviewer named, alphabet confirmed. Not met yet: reviewer, D1, and the two corpus sources are open.

---

## Phase 2 — Core logic package (no UI)

**Why:** the spec says do not start UI until rules and scoring are green (§21). This phase is pure TypeScript, testable with no phone.

New folder: `packages/core/`

- [x] Set up the monorepo: `packages/core` (logic), `apps/mobile` (Expo), `tools/lexicon-pipeline` — partial: `packages/core` and `tools/lexicon-pipeline` exist; `apps/mobile` starts in Phase 5 (2026-12-30)
- [x] `alphabet.ts`: the 49 candidate units, normalisation of `'`, `’`, `` ` ``; reject words with `l`, `x`, `q` — done early for the audit (2026-12-30). Reject `l`/`x`/`q` is in `clean.ts`.
- [x] `tokenise.ts`: longest-match-first, 3 → 2 → 1 — done early (2026-12-30)
- [x] `tokenise.test.ts`: all 21 reference words from spec §3.2 pass, plus apostrophe cases — 26 tests pass (2026-12-30)
- [x] `lexicon.ts`: in-memory lookup by `token_key`, duplicate and unplayable-word checks — `packages/core/src/lexicon.ts`, 4 tests pass (2026-12-30)
- [x] `version.ts`: MAJOR/MINOR/PATCH update class, minimum app version check, manifest validation — `packages/core/src/version.ts`, 5 tests pass (2026-12-30). Design in `docs/LEXICON_UPDATES.md`.
- [x] `board.ts`: 15×15 board, premium map, 61 premium squares — `packages/core/src/board.ts` (2026-12-30)
- [x] `board.test.ts`: counts 8/17/12/24, symmetry (H, V, transpose), centre DW, corners TW — 4 tests pass (2026-12-30)
- [x] `words.ts`: `extractWords` (single-tile, main word, cross-words, dedupe) — `packages/core/src/words.ts` and `words.test.ts`, 5 tests pass (2026-12-30)
- [x] `validate.ts`: R1–R7 with reason codes `NO_TILES`, `NOT_IN_LINE`, `GAP`, `OFF_CENTRE`, `DISCONNECTED`, `TOO_SHORT`, `NOT_IN_LEXICON` — `packages/core/src/validate.ts` (2026-12-30)
- [x] `validate.test.ts`: at least 2 cases per reason code, plus the spec's special cases (one-tile extension, bridge play, multi-word play, `mpeni`/`nkuni`/`ntene`) — 16 tests pass (2026-12-30)
- [x] `score.ts`: `computeScore` with DL/TL/DW/TW, stacking, bingo +50, blanks = 0 — `packages/core/src/score.ts` (2026-12-30)
- [x] `score.test.ts`: all spec §20 scoring cases, including the `chikoro` worked example — 7 tests pass (2026-12-30)
- [x] `tileset.ts` types: `Tile`, `PlacedTile`, `TileSet`, `Lexicon` lookup by `token_key` — `packages/core/src/tileset.ts`; lookup is in `lexicon.ts` (2026-12-30)

**Exit gate:** `pnpm test` in `packages/core` is green. Every test in spec §20 ("Board", "Validation", "Scoring") passes.

---

## Phase 3 — Lexicon pipeline and tileset generator

**Why:** turn raw word sources into the bundled database and the tile bag. The spec says the table is generated, not hand-set.

New folder: `tools/lexicon-pipeline/` (spec §12.9)

- [x] `ingest.ts`: read sources, keep provenance, dedupe on normalised form — reads both review CSVs, applies reviewer decisions including merge targets, keeps unglossed rows as `needs_gloss`, dedupes by `token_key` (2026-12-30)
- [x] `clean.ts`: the ordered filters from §12.2 (length 2–15 tokens, no l/x/q, uppercase, stopwords, URLs, repeated chars, unspellable single tokens) — done earlier and reused in ingest (2026-12-30)
- [x] `tokenise` step: log failures to `unrecognised.txt`; fail if failure rate > 1% — `src/tokenise.ts`; 0 failures on the draft input (2026-12-30)
- [x] `derive.ts`: collect the units actually used (expect 40–49; fail under 35) — `src/derive.ts`; the full draft uses all 49 units (2026-12-30)
- [x] `tileset.ts`: the generator (§5.2) — sqrt shares, max 1, cap 14, total 98 + 2 blanks, vowel gate 38–45%, points by cumulative-frequency tier, `n'` = 8 — `src/tileset.ts`; draft `0.2.0-draft`: 98 + 2 tiles, 45.0% vowels, 3.15 vowels per rack after bot-simulation tuning (2026-12-30)
- [x] `validate.ts`: invariants T1, T2, T3; `make lexicon` fails loudly on any failure — `src/validate.ts`; T1–T3 and lexicon checks pass on the draft (2026-12-30)
- [x] `package.ts`: write `lexicon.sqlite`, `tileset.json`, `manifest.json` with version strings and hashes — `src/package.ts`; writes SQLite schema, meta, hashes and manifest (2026-12-30)
- [x] Apply curator CSV decisions: keep `accept` and `fix` rows, apply `merge` targets, drop `reject` rows; record them in the next build — handled in `src/ingest.ts`; merge rows move their gloss and POS to the named target, and drafts keep gloss-only rows for later POS review. The current review CSVs have no decisions yet (2026-12-30)
- [ ] Bump the lexicon version in the manifest: MAJOR for alphabet, tileset or word removal; MINOR for added words; PATCH for metadata only — build accepts `--version`, but automatic bump against the last manifest is not built yet
- [ ] `publish` target: upload the lexicon package and manifest to the stable HTTPS URL; keep old versions for saved games
- [x] Tests for T1–T3 and the generator — `src/pipeline-*.test.ts`; 26 pipeline tests pass (2026-12-30)
- [x] `enrich.ts`: definitions from Kaikki, frequency rank, part of speech vocabulary, examples — `src/enrich.ts`; validates glosses, maps POS to a controlled vocabulary and assigns dense frequency ranks. Draft builds allow unglossed `needs_gloss` placeholders; `--require-gloss` enforces the v1 gloss and POS rule. Examples stay empty because the review CSV has none (2026-12-30)
- [ ] **(user)** Curator review: 200 accepted samples, 100 rejected samples, every flagged entry
- [ ] Choose the curated set: single-word entries first; decide on single-token ideophones (spec rejects them in v1.0)
- [ ] Build the v1 lexicon bundle and commit the output — draft bundle built from both review CSVs (`output/lexicon.sqlite`, 116,777 words, version `0.1.0-draft`; 407 unreviewed glossed words and 116,370 `needs_gloss` placeholders); not a v1 bundle

**Draft build result (2026-12-30):** `make lexicon` reads `output/curator-review-glossed.csv` and `output/curator-review-needs-gloss.csv` and writes `output/lexicon.sqlite` (116,777 words, 16 MB), `output/tileset.json`, `output/manifest.json` (lexicon version `0.1.0-draft`, tile set version `0.2.0-draft`), `output/lexicon-build-report.md` and `output/unrecognised.txt`. The lexicon holds 407 glossed but unreviewed words and 116,370 `needs_gloss` placeholders (empty `definition_english` and `part_of_speech`). The derived alphabet has all 49 candidate units. The tile set has 98 unit tiles + 2 blanks, 45.0% vowels and 3.15 vowels per rack. T1–T3 and lexicon checks pass. The build is deterministic: two runs give the same SQLite, tileset and manifest bytes. Use `--require-gloss` for the final v1 build. The manifest download URL is a placeholder and the licence note is still a draft.

**Exit gate:** `make lexicon` is deterministic. T1–T3 pass. `lexicon.sqlite` is under 2 MB compressed with 5–8k words (or the audited target). Reviewer signs off 300 samples. Not met yet: 116,777 draft words (above target, mostly unglossed), 0 reviewed, reviewer sign-off and licence read open.

> Note: the current `backend/data/` review app can be reused to review the new lexicon CSV, or replaced by a simple CSV workflow.

---

## Phase 4 — Turn engine, bag and persistence

**Why:** a full game must run headless before any UI. Spec §21 steps 5–6.

New folder: `packages/engine/`

- [x] `state.ts`: `GameState`, `Player`, `Move`, actions `PLACE_TILE`, `RECALL_TILES`, `SUBMIT`, `EXCHANGE`, `PASS`, `SHUFFLE_RACK`, `USE_BOOST` (stub) — `packages/engine/src/state.ts`; `USE_BOOST` returns `NOT_IMPLEMENTED` (2026-12-30)
- [x] `bag.ts`: seeded random (seeded PRNG, store seed), draw to 7, exchange, refill when bag is empty — `packages/engine/src/bag.ts`; mulberry32 with saved rng state, deterministic tile ids (2026-12-30)
- [x] `turn.ts`: commit sequence from §7.1, scoreless counter, advance player/turn — `packages/engine/src/turn.ts`; invalid actions leave the state unchanged; pass and exchange count as scoreless turns (2026-12-30)
- [x] `endgame.ts`: end conditions (rack empty + bag empty, 6 scoreless turns), final rack penalties and breakdown — `packages/engine/src/endgame.ts`; standard penalties, optional no-penalty mode, winner ids (2026-12-30)
- [x] `engine.test.ts`: seeded games run to the end; exchange limits; bag invariants; end scoring — `packages/engine/src/engine.test.ts`; 21 tests, including 100 seeded games, a 4-player seeded game, six exchanges ending the game and blank placement (2026-12-30)
- [x] `storage.ts`: SQLite schema (game header, placed tiles, racks/bag, move log, `lexicon_meta`) — `packages/engine/src/storage.ts`; `node:sqlite` driver, one transaction per save, board and pending tile rows, ordered move log. Storage is imported directly, not from the package entry, because React Native cannot load `node:sqlite`. `loadGame` throws when the bag or a rack row is missing (2026-12-30)
- [x] Save after each committed turn and each provisional placement — `applyAndSave(db, state, action, ctx)` applies one action and saves only when it succeeds; `saveGame` stores the full state including pending tiles. Tests cover provisional and committed saves, provisional placements, blanks, a failed save rollback, and reopening after every action (2026-12-30)
- [x] Local lexicon store: bundled baseline plus downloaded file; check manifest at launch; verify SHA-256; atomic swap; keep previous version — `packages/engine/src/lexicon-store.ts`: read-only bundled baseline (manifest + `lexicon.sqlite`), downloaded versions under `storeDir/downloaded/<version>/`, `checkForUpdate`/`checkManifest` check the manifest, app version, update kind and frozen tile set for MINOR/PATCH, `verifyLexiconFile` checks size, SHA-256 and SQLite `schema_version`/version/tile set/word count, and `install` copies to a temp file, checks it, swaps in with an atomic rename and writes `state.json` by atomic rename. The previous version stays available through `getPrevious`/`getVersion`; failed downloads are deleted and leave the active version in place. `getActive`/`getVersion` verify stored files on open and fall back to the baseline if a downloaded file is corrupt. 8 tests in `lexicon-store.test.ts` (2026-12-30)
- [x] Resume with the exact saved lexicon version; if that file is gone and versions differ, show the S-31 version warning; keep last 20 finished games — exact resume is tested in `storage.test.ts`; `checkResumeCompatibility` returns `canResume: false` when the tile set changed (Discard only) and a warning when the word list changed (Continue or Discard); `saveGame` prunes finished games to the latest 20. The S-31 warning screen is built in Phase 7 (2026-12-30)

**Exit gate:** 100 seeded headless games terminate with valid scores. Save → kill → resume → submit gives the same score as an uninterrupted game.

**Engine status (2026-12-30):** `packages/engine` has 39 tests: 21 engine tests (100 seeded games and a 4-player seeded game end with valid integer scores and conserved tiles; exchange limits and no same-turn returns; blank rules; six exchanges end the game; rack-out and scoreless endgames), 10 storage tests (schema; save/reopen round-trip; provisional placement saved then resumed with the same submit score; `applyAndSave`; blank provisional save/resume; failed save rollback; missing rows fail loudly; rng stream kept for a later exchange; a seeded game reopened after every action matches the uninterrupted game; latest 20 finished games kept) and 8 local lexicon store tests (baseline on first launch; manifest check including app version, update kind and frozen tile set; file verification by size, SHA-256, schema version and metadata; install swap with baseline kept as previous; current plus previous downloaded versions kept and older ones removed across a MAJOR update; failed hash, partial, schema and tile-set installs rejected with the active version intact; corrupt active file falls back to baseline; invalid baseline rejected). `make test` runs core (65), engine (39) and pipeline (26) tests, 130 in total. Phase 4 is complete. `storage.ts` and `lexicon-store.ts` use Node builtins and SQLite, so import them directly, not from the package root; a mobile adapter is needed in Phase 5–6. Rule note: an EXCHANGE scores no points, so it counts as a scoreless turn and six exchanges end the game (WF-9); the §7 action table names PASS only. This needs owner confirmation.

---

## Phase 5 — App shell and "Zambezi & Msasa" visual system

**Why:** set the look before the board, so every later screen is consistent. See `UI_DIRECTION.md`.


New folder: `apps/mobile/` (Expo, TypeScript)

- [x] Create the Expo app (development build ready for later native modules: ads) — Expo SDK 58 app in `apps/mobile/`, with `expo-dev-client` and an `eas.json` development profile; the native dev build is not compiled yet (2026-12-30)
- [x] Theme tokens: colours, spacing, radii, shadows, tile styles, fonts — `src/theme/theme.ts` and `src/theme/board.ts`; restyled to the Zambezi & Msasa palette and bundled fonts (Boogaloo, Capriola, Spline Sans Mono, Material Symbols) in `apps/mobile/assets/fonts/` with `LICENSES.txt`; no new npm packages (2026-12-31)
- [x] Reusable pieces: `Tile`, `Board`, `PremiumSquare`, `Button`, `Sheet`, `Toast`, `ScoreChip`, `Avatar` — `src/components/ui/`, plus `Card`, `ListRow`, `BrandMark`, `OfflineBanner`, `OverlayBackground`, `Icon` and `ChevronRibbon` (2026-12-30, restyled 2026-12-31)
- [x] Restyle every screen and game overlay to "Zambezi & Msasa", replace the old screenshots in `screenshots/` with the same 31 names, and replay a full Pass & Play turn in the web preview — typecheck passes; 31 routes opened at 390×844 with no console errors or horizontal overflow; live turn checked rejection toast ("Words need at least 2 tiles"), accepted word `suga` (+14), Post-Play Card, handoff overlay and next turn; 31 new screenshots saved (four live-turn shots at 384×659, the rest 390×844); `31-sign-in-code.png` captured with a mocked OTP request (UI only) (2026-12-31)
- [x] Assets: app icon, splash, tile textures, board texture — all original, made for this app — generated PNGs in `apps/mobile/assets/images/` (2026-12-30)
- [x] Navigation (Expo Router): routes for every v1.0 screen in spec §2 — 28 v1.0 routes in `src/app/`, plus an `active-games` placeholder linked from Home; screens that belong to later phases are visual shells (2026-12-30)
- [x] S-01 Splash, S-04 Home (silent guest, placeholder Play) — `src/app/index.tsx` and `src/app/home.tsx` (2026-12-30)
- [x] Settings / About: show lexicon version and offer "Update word list" when a compatible update exists — `src/app/settings.tsx`, `src/app/about.tsx` and `src/components/LexiconUpdateCard.tsx`; the check uses a placeholder manifest URL until a lexicon package is published, and the download button is a shell until the mobile store adapter is wired (2026-12-30)
- [x] Show the app on a phone simulator or preview — Expo web preview checked at Home, Settings and the S-11 sample Game Board; the cloud VM has no phone simulator (2026-12-30)

**Phase 5 status (2026-12-31):** `apps/mobile` typechecks with `npx tsc --noEmit`. Expo web bundles and renders. On 2026-12-31 the shell was restyled from the earlier green-felt pass to the **Zambezi & Msasa** design system: teal headers and ChevronRibbon, marigold main actions, terracotta and indigo accents, soapstone cream pages, white cards, carved cream tiles, Material Symbols icons, and bundled Boogaloo, Capriola and Spline Sans Mono fonts. Every screen and game overlay uses the new parts. The 31 screenshots in `screenshots/` were replaced and a full Pass & Play turn was played in the web preview (rejection toast, accepted word, Post-Play Card, handoff overlay, ready, next turn). Not checked: native iOS/Android dev build, native font loading (`useFonts`), phone layout and touch input. Earlier shell pass (2026-12-30): original Shona Word Wars app icon and splash mark. App name, slug, scheme, bundle identifiers and Android package now use Shona Word Wars. All shell routes were opened in the preview: Splash, Home, Play, Setup, Game Board, Results, Learn, Word Detail, Suggest a Word, Stats, Settings, About, Wallet, Consent, Active Games, How to Play, Handoff, Exchange, Pause, Blank Picker, Post-Play, Boosts, Boost Offer, Hint & Spy, Tiles Remaining, Resume, Version Warning, Offline and Rejection Toast. Contrast fixes were made to switch tracks, Exchange check circles, disabled buttons and Post-Play chips. Manifest evaluation was checked for compatible, up-to-date, breaking, changed tile set, blocked app version and invalid manifest cases. The exit gate stays open until the app starts on a phone with the new fonts.

**Exit gate:** the app starts on a phone, Home looks like the target style, and there is no dependency on another app.

---

## Phase 6 — Playable board loop (local pass-and-play)

**Why:** the core loop. Spec §21 step 7 and screens build order steps 2–3.

- [x] S-07 Player Selection: pick 2–4 local players, including Muku, with search and difficulty Easy/Medium/Hard (default Medium); Boosts controls hidden (2026-12-30)
- [x] S-11 Game Board: scoreboard header, board view, 7-slot rack, action bar (Recall, Exchange, Shuffle, Boosts when on, Submit/Pass ▾) — 2026-12-30 (web preview)
- [x] Board tap input: tap rack tile, tap board; first tap zooms around the square, next tap places — web preview checked (2026-12-30)
- [x] Board drag input: ghost tile 48 pt above finger, target highlight, auto-pan — drag and drop checked in web preview; zoom auto-pan code untested on phone (2026-12-30)
- [x] Pinch to zoom, double-tap or fit button — 2× zoom (44 px cells), pinch zoom (up to 2.4×, min 44 px cells), double-tap fit and Fit button work; web preview checked (2026-12-30)
- [x] S-15 Blank Picker: grouped units, preview, confirm places the blank — 2026-12-30 (web preview)
- [x] Provisional tile recall: tap or long-press a placed tile, Recall all — 2026-12-30 (tap pick-up and Recall tested; long-press handler wired)
- [x] S-33 Rejection Toast with the six copy strings from WF-7 and amber outline on the failing word — 2026-12-30 (web preview; Suggest this word opens S-24 prefilled)
- [x] S-13 Exchange Sheet and Pass confirm — 2026-12-30 (web preview; scoreless-turn hints included)
- [x] S-14 Pause Menu (Resume, Tiles Remaining, Exchange, Pass, How to Play, Settings, Abandon with confirm) — 2026-12-30 (web preview)

**Phase 6 status (2026-12-30):** the local Pass & Play loop is playable in the Expo web preview. The app bundles the draft lexicon (`src/data/lexicon-words.json`, 116,777 words) and tile set (`src/data/tileset.json`); Metro watches the shared core and engine packages. `setup.tsx` handles 2–4 players, editable default names, Boosts toggle and the saved-game guard. `game.tsx` runs the real engine loop: tap a rack tile then a square, recall one or all provisional tiles, shuffle, submit with a live score preview, blank picker, exchange, pass confirm, pause, tiles remaining, rejection copy, 2× zoom with Fit, save after every action, and go to Results when the game ends. Home shows Continue saved game; Results shows final scores, rack penalties and words played. Typecheck passes. Web preview checks covered a 2-player game (ago for 10, agona with a blank for 6), both tested rejections and amber outline, exchange, pass, pause, tiles remaining (counts summed to the bag), zoom, six scoreless turns to Results, reload persistence, 4-player setup display and the discard-and-start-new prompt. At that point not checked: phone/native build, drag, pinch, double-tap, first-tap zoom, bot setup and difficulty, and the long-press gesture. See the Phase 6/7 update below for what was added later. Saving on the app uses AsyncStorage JSON snapshots (web and native) rather than `expo-sqlite`; the Node SQLite store stays in the engine.

**Phase 6/7 update (2026-12-30):** the web preview now covers first-tap zoom then place, drag with ghost and target highlight, Muku bot setup and difficulty, bot turns that continue without a tap, handoff overlay on pass/exchange/next human, S-30 launch resume prompt, S-31 discard-only prompt for an older tile set, Results Share and Play Again rematch, How to Play tour and first-run offer. Welcome screen, Home sections and bottom tabs, New Game and Player Selection were restyled to the reference layout. New shared stores: settings, flags, vocabulary, stats, suggestions, sound/haptics, reduce motion and online status; new components: DraggableRackTile, PostPlayCard, HandoffOverlay, OfflineBanner, BottomTabs, PopIn. Typecheck passes. Added later: pinch zoom, double-tap fit, and tile placement/rack refill animations that respect Reduce Motion; web preview checked. Still not done or not verified: long-press gesture test on a phone, native build and phone usability.

**Exit gate:** two people can play a full game on one phone: place, submit, reject, exchange, pass, see scores.

---

## Phase 7 — Local UX completion

**Why:** close the game loop and match the target feel.

- [x] S-16 Post-Play Card: main word with gloss, cross-word chips, Add to vocabulary, collapse to a mini bar — bot plays start collapsed; expanded human sheet checked (2026-12-30)
- [x] S-12 Handoff overlay ("Pass the device to [Name]"), Quick pass mode option — overlay checked in web preview; Quick pass skips overlay and auto-continues after 3 s (2026-12-30)
- [x] S-20 Tiles Remaining — counts exclude board and rack, checked earlier (2026-12-30)
- [x] S-21 Results: winner, rack-penalty breakdown, words played, Share (web clipboard fallback), Play Again rematch with the same setup, Home (2026-12-30)
- [x] S-30 Resume Prompt and S-31 Version warning — launch sheet with Resume/Later/Discard, discard-only for tile-set change, word-list warning sheet in Game (2026-12-30)
- [x] S-02 How to Play tour (one minute) — 5 steps, Back/Next/Skip, first-run offer on Play (2026-12-30)
- [x] Score animation, tile placement animation, refill animation; respect Reduce Motion — Results score count-up and handoff fade respect Reduce Motion; board tile pop-in and rack refill animations respect Reduce Motion; checked in web preview (2026-12-30)
- [x] Haptics (optional setting) — Settings toggle wired; phones only, not verified in cloud VM (2026-12-30)

**Exit gate:** the local pass-and-play game is complete, including handoff, post-play card and results.

---

## Phase 8 — Learning loop

**Why:** learning is what makes this different from a clone. Spec §16 and WF-12.

- [x] Save every played word to a local "My vocabulary" table (played / mastered / favourite) — automatic on submit, including bot plays; queue deadlock fixed and checked (2026-12-30)
- [x] S-22 Learn tab: search, filter chips (All / Played / Mastered / Favourites), empty state, favourites sorted first (2026-12-30)
- [x] S-23 Word Detail: word, tokens, part of speech, definition, example, mastered/favourite toggles; audio only when available (no audio clips in draft data, honest note if a reference exists) (2026-12-30)
- [x] S-24 Suggest a Word: saves locally, shows pending count; curator upload endpoint is not connected and the screen says so (2026-12-30)
- [x] Home words-learned count — live vocabulary count; Stats shortcut shows finished games (2026-12-30)
- [x] Tap any word on the board to show its gloss sheet with honest missing-meaning line (2026-12-30)
- [x] S-25 Stats — Games, Pass & Play Player 1 win rate, Best play, Words learned, words played; bot games excluded from win rate (2026-12-30)

**Exit gate:** words from a finished game appear in the Learn tab; Suggest a Word saves and confirms.

---

## Phase 9 — Bot opponent and tileset tuning

**Why:** solo play, and the data needed to lock the tile bag. Spec §13.

- [x] Token-level prefix trie built from the lexicon — background chunked build starts on Home and bot setup; full build is about 650 ms (2026-12-30)
- [x] Anchor-based move generator (`enumeratePlays(state, rack)`, 500 ms cap) — 100-game simulation max 483.5 ms, average 39.9 ms (2026-12-30)
- [x] Cross-check sets for perpendicular words; blank branches over all units — blank branches built; perpendicular words are checked by filtering through `validatePlacement` rather than explicit prefix cross-check sets (2026-12-30)
- [x] Difficulty tiers: Easy (top 5, 20% pass), Medium (top 30% by frequency), Hard (greedy) — Easy pass roll returns PASS when moves exist and has a regression test (2026-12-30)
- [x] `bot.test.ts`: every bot move passes the same `validatePlacement` as human moves — 8 bot tests pass (2026-12-30)
- [x] S-05 with bot setup; bot turn and its post-play words — setup seats, difficulty, hidden bot rack, thinking state, collapsed post-play mini bar checked in web preview (2026-12-30)
- [x] Bot-vs-bot simulation (100+ games): pass/exchange rate, stuck-rack rate — 100 Hard games on tile set `0.2.0-draft`, 3,708 turns, 0 failures, report in `docs/BOT_SIMULATION.md` (2026-12-30)
- [x] Tune tile counts or vowel gate if pass/exchange is above 15% or under 5%; rebuild tileset — vowel target raised from 40% to 45% (within the 38–45% gate), rebuilt tile set `0.2.0-draft` with 12 a, 8 e, 10 i, 7 o, 8 u; scoreless rate fell from 15.54% to 8.06% (2026-12-30)

**Exit gate:** bot plays legal moves in under 500 ms on a mid-range phone; simulation results recorded; final tileset locked.

---

## Phase 10 — Boosts, wallet, ads (monetisation v1.0)

**Why:** the monetisation spec defines v1.0 boosts and tokens. Spec §14.

**Skipped by user on 2026-12-30.** Do not implement boosts, wallet, ads or monetisation in this build. Boosts toggle stays in setup as a harmless placeholder; wallet/ad-consent shell routes are not linked.

- [ ] SQLite `wallet` and `boost_ledger` tables; wallet cap 20
- [ ] `USE_BOOST` action in the turn engine with ledger writes in the same transaction
- [ ] Earn rules: welcome 3, daily 1, learning 1 per 10 words (max 3/day)
- [ ] Hint (median-score play, gloss first, Show where), Quick Word (separate seeded RNG), Word Spy (bot only, disabled in pass-and-play), Swap a Tile (save before show)
- [ ] Caps per player per game; 1 free Hint per player per game
- [ ] S-17 Boost Tray, S-18 Boost Offer, S-19 Hint & Spy Reveal
- [ ] S-28 Wallet
- [ ] AdMob rewarded ads in a development build, test ad units first; preload next ad; pending-reward recovery
- [ ] S-36 Ad Consent (Google UMP); Wi-Fi-only videos setting
- [ ] Remote config with bundled fallback defaults and a kill switch per boost
- [ ] Boosts On/Off toggle in setup; hide boost UI when Off
- [ ] Analytics events from the monetisation spec §12

**Exit gate:** every boost test in the monetisation spec §14 passes; ads show only in test builds with test units; no ad before eligibility check.

---

## Phase 11 — Polish, settings, accessibility, cross-promo

**Why:** finish the edges before release.

- [x] S-26 Settings, S-27 About / Licences (public attribution credits from `ATTRIBUTION.md`), S-32 Offline banner — Settings, About and sign-in checked in web preview; offline banner works on web events only (2026-12-30)
- [x] Screen-reader labels for tiles and cells; "Place at…" accessible placement with row/column steppers — sheet and 44 pt steppers built (2026-12-30)
- [x] Colour is never the only signal; text scaling; 44 pt targets — rejection uses text plus outline; main controls raised to 44 pt and zoom cells are 44 px; text scaling not verified on a phone (2026-12-30)
- [x] Sound effects (optional setting) — web tones wired to the toggle; native audio clips are not bundled yet and the Settings text says so (2026-12-30)
- [x] Score preview setting (default off) — setting persists; preview uses placement points without the word-list check so it does not reveal validity (2026-12-30)
- [x] Cross-promotion: "Learn more Shona" link to the Shonaland GitHub (About + Home banner); deep link scheme declared in app config; deep link flow not device-tested (2026-12-30)
- [x] Onboarding card and first-run flag; S-03 "Sign in or sign up" with one-time email code (Supabase client, secure session storage on phones) — Home tour card, Play first-run tour offer, "Sign in or sign up" and Play as Guest checked in web preview, including a mock-endpoint code flow, session restore and sign-out. The app now uses the hosted Supabase project (`ykzkjvlipalrccrhbvks`) with a 6-digit email code, custom SMTP and templates saved in `supabase/templates/` and declared in `supabase/config.jsonc` (2026-12-31); the hosted settings were checked through the Management API. Real email delivery to an inbox was not tested, and native SecureStore was not phone-tested (2026-12-30)
- [x] Full test pass against spec §20 — recorded in `docs/TEST_REPORT.md`; automated tests pass; web preview checks done; phone and native items stay blocked

**Phase 11 status (2026-12-31):** settings, About/Licences, hosted Supabase "Sign in or sign up" with 6-digit email codes, saved email templates in `supabase/templates/`, score preview, Place at… steppers, 44 pt zoom cells and main targets, offline banner (web), onboarding/tour and the §20 test report are done. The ship-gate report is in `docs/TEST_REPORT.md`. Still open: test a real sign-in email in an inbox, native SecureStore test, native offline detection, native sound assets, and the small-phone usability test.

**Exit gate:** the ship-gate test plan passes. A small usability test on a small phone with 3–5 people is done.

---

## Phase 12 — Store release build (v1.0)

**Blocked (2026-12-30):** signing keys, App Store and Google Play accounts and physical phone tests are not available in the cloud VM.

- [ ] Production build with real AdMob ad units (after M6 age rating is decided)
- [ ] Privacy policy, licence screen, store listings, screenshots
- [ ] App size check: under 60 MB total, lexicon under 5 MB
- [ ] Test on a physical iPhone and Android phone
- [ ] Submit to App Store and Google Play

**Exit gate:** v1.0 is live, or submitted and waiting for review.

---

## Phase 13 — v1.1 and later (after launch)

Only start when v1.0 is live and stable.

- [ ] v1.1: Supabase async friend play and cloud save (S-08, S-09, S-10, S-06, S-34, S-35) if D4 says build it now; sign-in client and session storage started (S-03)
- [ ] v1.1: server-side validation using the shared `packages/core` logic
- [ ] v1.1: Supporter unlock, token packs, online boosts with server ledger
- [ ] v1.2: cosmetic themes, daily puzzle with streak freeze
- [ ] Tier 2 account linking with the Learning App (S-29)

---

## Risk list (check at each phase)

| Risk | Effect | Control |
|---|---|---|
| Lexicon licence | Cannot ship | Phase 1 decision. Do not bundle data without a written licence. |
| Reviewer availability | Alphabet or words frozen wrong | Name the reviewer in Phase 1; sign-off in Phase 3 |
| Lexicon quality (OCR damage) | Wrong words accepted or rejected | Curator review; Suggest a Word; versioned lexicon |
| Tile bag balance | Too many passes or exchanges | Bot-vs-bot simulation in Phase 9 before lock |
| Board input on small phones | Board hard to use | Tap-and-drag prototypes tested early in Phase 6 |
| Ad SDK in Expo | Needs a development build | Create the dev build in Phase 5, before Phase 10 |
| Scope creep | v1.0 late | Async play and purchases stay in Phase 13 |
| Lexicon update breaks saved games | Player loses a game after a word-list change | Version the lexicon from day one; save the version in each game; keep the previous lexicon file; warn on a major change (`docs/LEXICON_UPDATES.md`) |
