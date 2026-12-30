# Test Pass Report — Phase 11 (spec §20)

Date: 2026-12-30
Branch: `freebuff/0025cf14b71e68406fc8cf55`

This report records what was checked in the cloud VM and what stays blocked. It is honest about gaps. No phone or native build was available.

## Automated checks

| Check | Command | Result |
|---|---|---|
| Mobile typecheck | `cd apps/mobile && npx tsc --noEmit` | Pass, exit 0 |
| Core tests | `cd tools/lexicon-pipeline && make test` | 65 passed, 0 failed |
| Engine tests (incl. 8 bot tests) | `cd tools/lexicon-pipeline && make test` | 47 passed, 0 failed |
| Lexicon pipeline tests | `cd tools/lexicon-pipeline && make test` | 26 passed, 0 failed |
| Bot-vs-bot simulation | `node tools/bot-sim/simulate.ts 100 hard` | 100/100 games finished; 4,201 turns; 0 illegal moves; see `docs/BOT_SIMULATION.md` |

### Spec §20 coverage from automated tests

- **Tokeniser:** T1–T3 tests in `packages/core` and `tools/lexicon-pipeline` pass. Draft lexicon has 116,777 words; 407 words have English glosses.
- **Board:** premium counts, symmetry, centre DW and corner TW tests pass.
- **Validation:** reason-code tests, single-tile extension, bridging, off-centre, disconnected, multi-word and multi-token word cases pass.
- **Scoring:** single word, premium combinations, shared-tile premium, bingo +50, blank on TL, existing tile premium non-retrigger and tileset-derived `chikoro` tests pass.
- **Integration:** seeded bot-vs-bot simulation terminates; save/resume tests in the engine pass. Bot test checks every generated move through `validatePlacement`. Bot action test now checks Easy's 20% pass roll returns `PASS`.
- **Online:** not in this build; sign-in is a placeholder. No online round-trip tests.

## Web preview checks (Expo web, Chromium)

Checked in the browser preview on the final bundle:

- Home launch resume prompt (S-30): shows saved game summary with Resume game, Discard saved game and Later.
- Pass & Play first-run tour offer, Skip, and tour return to Play.
- vs Bot setup: Player 2 is a bot, difficulty Easy/Medium/Hard, Boosts default On for bot mode; Start Game works.
- Game: tap rack tile, first tap on the full board zooms around the square, second tap places the tile.
- Game: drag a rack tile to the board with ghost tile and target drop; tile lands on the square.
- Bot turn: bot finds and plays a legal move, score updates, rack stays hidden, post-play mini bar shows word and Continue.
- Handoff overlay appears on Pass after the turn passes to the next human player (S-12).
- Board gloss sheet opens on a committed tile and shows an honest missing-meaning line for unglossed words.
- Vocabulary: Add to vocabulary on Word Detail writes the vocabulary store; Learn tab then lists the word (queue deadlock fixed).
- Suggest a Word saves locally and reports pending upload honestly.
- Settings switches persist; Score preview defaults off.
- About/Licences shows app, word list and tile set versions and the public attribution credits; Shonaland link button present.
- Sign-in placeholder explains that accounts arrive in v1.1.
- Playwright check that earlier passed: `validatePlacement`-based rejection and amber outline, exchange, pass, pause, tiles remaining, zoom, results after six scoreless turns, 4-player compact score row, reload persistence, and blank placement.

## Not verified or not built

- **No phone or native build:** iOS/Android layout, touch drag, pinch, long-press, haptics, performance, store build and a small-phone usability test (3–5 people) were not done. These stay blocked.
- **Pinch and double-tap fit:** not built. The Fit button closes zoom.
- **Animations:** score count-up on Results and handoff fade respect Reduce Motion. Tile placement and rack refill animations are not built.
- **Native sound and offline detection:** sound tones work on web only; the Offline banner uses browser online/offline events. Native is treated as online and silent. Native audio assets and a connectivity library are still needed.
- **Tileset tuning:** the 100-game Hard simulation shows 15.54% scoreless turns, slightly above the 5–15% target. The draft tileset was not tuned or locked because the lexicon review, Shona reviewer and licence decisions are still open.
- **Bot cross-check sets:** the generator filters candidates through `validatePlacement` instead of explicit prefix cross-check sets. Moves are legal, but crowded boards may hit the 500 ms budget sooner.
- **Lexicon and licensing:** 116,370 words have no English meaning; Crúbadán/Leipzig files, Shona reviewer sign-off and the CC BY-SA legal read remain open.
- **Monetisation and ads (Phase 10):** skipped by user. Wallet and ad-consent shell routes are not linked in Settings or Home.
- **Store release (Phase 12):** blocked by signing keys, store accounts and phone testing.
