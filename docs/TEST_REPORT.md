# Test Pass Report — Phase 11 (spec §20)

Date: 2026-12-31 (updated after the Zambezi & Msasa redesign)
Branch: `freebuff/0025cf14b71e68406fc8cf55`

This report records what was checked in the cloud VM and what stays blocked. It is honest about gaps. No phone or native build was available.

## Automated checks

| Check | Command | Result |
|---|---|---|
| Mobile typecheck | `cd apps/mobile && npx tsc --noEmit` | Pass, exit 0 |
| Core tests | `cd tools/lexicon-pipeline && make test` | 65 passed, 0 failed |
| Engine tests (incl. 8 bot tests) | `cd tools/lexicon-pipeline && make test` | 47 passed, 0 failed |
| Lexicon pipeline tests | `cd tools/lexicon-pipeline && make test` | 26 passed, 0 failed |
| Bot-vs-bot simulation | `node tools/bot-sim/simulate.ts 100 hard` | 100/100 games finished; 3,708 turns; 8.06% scoreless turns; 0 illegal moves; see `docs/BOT_SIMULATION.md` |
| Online play Phase 1 to 6 local tests | `cd supabase/tests && npm test` | 293 + 596 + 210 checks pass, exit 0, on throwaway local Postgres 17 (embedded; not the hosted project). Phase 1, 4, 5: tables, access rules, create/join/start, lobby preview and host cancel, invite-code rate limits, `list_my_games` and `push_tokens`. Phase 2, 3, 6: real dealing, shared move logic, `commit_move`, retries, concurrency, endgames, permissions, `get_online_game` and the 3-player forfeit skip. Phase 6 jobs: expiry, forfeit rules, cleanup, account deletion, move limit and function rights. See `docs/ONLINE_PLAY_PLAN.md` and `docs/RATE_LIMITS_AND_CAPTCHA_AUDIT.md` |
| Online play Phase 3 to 6 app helpers | `node apps/mobile/src/lib/online-core.test.mjs` | Pass, exit 0: move ids, move request shape, server state to `GameState`, move log, error copy, invite code cleaning, share link and expiry text, game list helpers, forfeit and move-limit copy, deleted player seat |
| Online play Phase 2 Edge Function type-check | `npx -y deno@2.5.0 check supabase/functions/submit-move/index.ts` | Pass, exit 0 (type-check only; not served over HTTP) |
| Lexicon loader | `DATABASE_URL=... node supabase/tests/load-lexicon.mjs` on a throwaway local Postgres 17 | Loaded 116,777 word keys for `0.1.0-draft`; `suga` key present |

### Spec §20 coverage from automated tests

- **Tokeniser:** T1–T3 tests in `packages/core` and `tools/lexicon-pipeline` pass. Draft lexicon has 116,777 words; 407 words have English glosses.
- **Board:** premium counts, symmetry, centre DW and corner TW tests pass.
- **Validation:** reason-code tests, single-tile extension, bridging, off-centre, disconnected, multi-word and multi-token word cases pass.
- **Scoring:** single word, premium combinations, shared-tile premium, bingo +50, blank on TL, existing tile premium non-retrigger and tileset-derived `chikoro` tests pass.
- **Integration:** seeded bot-vs-bot simulation terminates; save/resume tests in the engine pass. Bot test checks every generated move through `validatePlacement`. Bot action test now checks Easy's 20% pass roll returns `PASS`.
- **Online:** phase 1 database tables, access rules, create/join/start functions and invite-code rate limits exist in `supabase/migrations/20261231070000_create_online_play.sql` and pass local tests. Phase 2 (move server) exists in `supabase/migrations/20261231080000_online_play_move_server.sql`, `supabase/functions/_shared/online-move.ts` and `supabase/functions/submit-move/index.ts`; real dealing, validation, scoring, `commit_move`, retries, concurrency, endgames and permissions pass local tests, and the Edge Function type-checks with Deno. Phase 3 connects the app: `apps/mobile/src/lib/online.ts` and `online-core.ts` handle silent guest sign-in, game loading, Submit / Pass / Exchange through `submit-move`, conflict reload and offline retry with the same move id; `game.tsx` takes an online game with `/game?gameId=<uuid>` and keeps local games on the local save file. Migration `20261231090000_online_play_app_state.sql` adds `bag_count` and `get_online_game`. Mobile typecheck and the helper test pass; the local game flow still starts in the web preview. Phase 4 adds the invite and lobby screens: Friend Game and Join with Code rows in New Game (`play.tsx`), online setup with 2–4 seats (`online-setup.tsx`), the Lobby with code, share link, Share button, joined seats, host Start and Cancel and expiry (`lobby.tsx`), and Join with Code with a game preview (`components/online/JoinGameScreen.tsx`, routes `/join` and `/join/CODE`). Migration `20261231100000_online_play_lobby.sql` adds `preview_game` and `cancel_game`; local Phase 1 tests grow from 206 to 245 checks. Phase 5 adds online game lists, turn notices and the add-email prompt: migration `20261231110000_online_play_home_push.sql` (`push_tokens` with own-row reads, `register_push_token`, `remove_push_token`, `list_my_games`), `supabase/functions/_shared/turn-push.ts` with the send call in `submit-move`, `apps/mobile/src/lib/push.ts`, online games on Home and Active Games with turn badges and pull to refresh, and the add-email sheet on Results for guests after a finished online game. Local Phase 1 tests grow from 245 to 293 checks and `run-push-notice-tests.mjs` passes; mobile typecheck, the helper test and the Deno type-check pass. Phase 6 adds release hardening: migration `20261231120000_online_play_release.sql` with `delete_my_account` (forfeits active games, keeps seats as "Deleted player", removes profile, racks, tokens and login), job RPCs `expire_lobbies`, `process_forfeits` (7-day forfeit rule for 2-player and 3–4 player games, turn skip, rack back to bag) and `cleanup_online` (ended games and stale guests after 30 days), optional `pg_cron` schedules, and the move submit limit `claim_move_slot` (30 per minute) called by `submit-move`. The move server skips forfeited and deleted seats. Settings has a Delete account button with a confirm sheet; Results shows "Forfeit". Phase 6 follow-up migration `20261231130000_online_play_end_push.sql` adds ended-game push notices: a trigger queues `push_notices` rows when a game ends by forfeit or a lobby expires, and `deliver_push_notices()` sends them through Expo push with `pg_net` when available, scheduled every minute by `pg_cron`. Local tests: 293 + 596 + 210 checks, 0 failed. This follow-up migration is not yet applied to hosted. The rate limit and CAPTCHA audit is in `docs/RATE_LIMITS_AND_CAPTCHA_AUDIT.md` (CAPTCHA and anonymous sign-in limits are Supabase dashboard settings, not enabled from this repo). On 2026-12-31 the owner approved applying the Phase 1 to 6 migrations and deploying `submit-move` to the hosted project (`ykzkjvlipalrccrhbvks`); both are live. A hosted account deletion test with a temporary test user passed (`delete_my_account` returned ok, profile removed, old token refused, auth user gone, sign-in failed). Anonymous sign-ins are on in the hosted project and the bundled word list (116,777 keys for `0.1.0-draft`) is loaded; a hosted guest sign-in and `create_game` lobby check passed, then the test guest was deleted. Not yet checked: a real push notice on a phone, the add-email upgrade against a real inbox, the online lists against a server, the two-browser online game, and the two-account create / share code / join / start flow in the web preview, because they need the migrations and the Edge Function deployed (hosted needs your OK; this VM has no Supabase stack), the Edge Function HTTP wrapper, and a real guest sign-in. Supabase email-code sign-in and session storage are in place. The app is connected to the hosted Supabase project (`ykzkjvlipalrccrhbvks`). Sign-in is labelled "Sign in or sign up" and uses a 6-digit email code. The live email send and verify path was not tested from this VM; the UI flow was checked in the web preview up to the code step, and earlier against a temporary mock endpoint.

## UI redesign check — "Zambezi & Msasa" (2026-12-31)

- The app UI was restyled to the "Zambezi & Msasa" design system (see `docs/UI_DIRECTION.md`): Zambezi teal `#0F5C5E`, marigold `#FFB703`, Msasa terracotta `#C84B31`, Matobo indigo `#4338CA`, soapstone cream `#FAF6F0`, white cards and carved cream tiles.
- Fonts are bundled in `apps/mobile/assets/fonts/`: Boogaloo (display), Capriola (body), Spline Sans Mono SemiBold (numbers and labels) and Material Symbols / Material Symbols Filled (icons), with `LICENSES.txt`. No new npm packages were added. On web the app loads them with `fetch` + `FontFace` in `src/theme/use-app-fonts.ts`; native uses `useFonts` in `_layout.tsx` (not phone-tested).
- All screens and game overlays were restyled: welcome, home, sign-in, play, setup, settings, learn, stats, about, how-to-play, suggest, wallet, active-games, consent, offline, version-warning, results, word detail, game board, pause, exchange, blank picker, boosts, boost offer, hint/spy, tiles remaining, handoff, resume, post-play card and rejection toast.
- `cd apps/mobile && npx tsc --noEmit` passes (exit 0) after the redesign.
- All 31 screenshot routes were opened in the web preview at 390×844 with no console errors and no horizontal overflow.
- A full turn was played live in the web preview on the saved Pass & Play game "You vs Tendai" (Turn 1) using the new bundle:
  - Placed one tile at the centre square and tapped `Submit word`: the dark rejection toast showed "Words need at least 2 tiles" with a dismiss X.
  - Recalled the tile and placed `s`, `u`, `g`, `a` across row 8 through the centre (row 8, columns 7–10). An earlier attempt with `s h u g a` was rejected as not in the word list: `sh` is one tile unit in this tile set, so separate `s` and `h` tiles do not spell the word-list entry `shuga`. `suga` was accepted.
  - Submit opened the Post-Play Card: "NICE PLAY!", "You · +14 points", tiles `s u g a`, word "suga", "No English meaning in this draft word list yet.", `+14`, "Open word detail ›", the note that the card stays until `Pass to Tendai` and folds to a mini bar after 6 seconds, `Add to vocabulary`, `Pass to Tendai` and `Hide to mini bar`.
  - Tapped `Pass to Tendai`: the handoff overlay covered the board and rack with "PASS THE DEVICE TO", "Tendai", "Player 2 · Turn 2" and `I'm Tendai, ready`.
  - Tapped `I'm Tendai, ready`: the overlay closed. The header showed "Tendai's turn", scores read You 14 · Tendai 0, the board kept `suga` and the rack refilled to `i zh pf k f o e`.
- `screenshots/` was updated with new captures of the same 31 screens (390×844 each, except the four live-turn screens `11-game`, `23-post-play`, `24-handoff` and `26-rejection-toast` at 384×659). `screenshots/31-sign-in-code.png` was captured with a mocked `/auth/v1/otp` response to reach the code step; no email was sent and no code was verified.

## Web preview checks (Expo web, Chromium)

> Unless marked, the checks in this section were done before the redesign. They cover flows, input and logic; the redesign changed look and shared parts. On the new bundle, the 31-route smoke check and the live Pass & Play turn in the section above were run.

Checked in the browser preview on the final bundle:

- Splash → Welcome screen → Sign In → Play as Guest → Home; the saved guest choice skips Welcome on later launches.
- Home: Guest top bar, marigold NEW GAME, Your Turn, Not Your Turn, Game Invitations, Others, and bottom tabs (Home, Learn, Stats, Settings).
- Home launch resume prompt (S-30): shows saved game summary with Resume game, Discard saved game and Later.
- New Game: search filter, Practice with Muku, Pass & Play, and Others rows; online placeholders removed.
- Player Selection: selected player circles with remove buttons and Add Player, Muku difficulty card, player search, Select buttons, and Start Match. Practice with Muku starts You vs Muku; Pass & Play starts You, Tendai and Rudo.
- Bot-vs-bot game ran 7 moves with no human tap. Results Play Again started a rematch with the same players and difficulty.
- Pass & Exchange are disabled while tiles are placed; Boosts controls are not shown.
- Pass & Play first-run tour offer, Skip, and Start playing returns to New Game.
- Game: tap rack tile, first tap on the full board zooms around the square, second tap places the tile.
- Game: zoomed board pinch shrinks or grows cells (checked 45 px to 76 px); double-tap fit returns to the full board; Fit button also returns to the full board.
- Game: a placed tile plays a short pop-in animation; new rack tiles after a refill play a short slide-in animation; Reduce Motion skips both animations.
- Game: drag a rack tile to the board with ghost tile and target drop; tile lands on the square.
- Bot turn: bot finds and plays a legal move, score updates, rack stays hidden, post-play mini bar shows word and Continue.
- Handoff overlay appears on Pass after the turn passes to the next human player (S-12).
- Board gloss sheet opens on a committed tile and shows an honest missing-meaning line for unglossed words.
- Vocabulary: Add to vocabulary on Word Detail writes the vocabulary store; Learn tab then lists the word (queue deadlock fixed).
- Suggest a Word saves locally and reports pending upload honestly.
- Settings switches persist; Score preview defaults off.
- About/Licences shows app, word list and tile set versions and the public attribution credits; Shonaland link button present.
- Welcome offers "Sign in or sign up" and Play as Guest. Play as Guest goes to Home with the Guest profile. The app reads the hosted Supabase project URL and publishable key from `apps/mobile/.env`. Without those values, "Sign in or sign up" shows a setup-needed card.
- "Sign in or sign up" with a mock Supabase endpoint: bad email shows an error, a valid email sends the code request, Verify waits for 6 digits, and verify saves the session. Home then shows the email and Signed in. Settings shows the account row. Reload goes straight to Home with the same session. Sign out clears the session and returns to the Guest profile.
- "Sign in or sign up" with the hosted project: typing an email and tapping Send code moved to the code step. The request showed no error. Real email delivery was not checked.
- Playwright check that earlier passed: `validatePlacement`-based rejection and amber outline, exchange, pass, pause, tiles remaining, zoom, results after six scoreless turns, 4-player compact score row, reload persistence, and blank placement.

## Not verified or not built

- **Supabase sign-in:** the hosted project is set up. The remote auth config was checked through the Supabase Management API: code length is 6 digits, code expiry is 3600 seconds, and custom SMTP is live (Hostinger, sender `admin@shonaland.com`, rate limit 30 emails per hour). The two email templates are saved in `supabase/templates/` and declared in `supabase/config.jsonc` (Magic link or OTP and Confirm sign up). Both use `{{ .Token }}` and match the remote templates byte for byte. Live email delivery to a real inbox was not tested from this VM; test it in the app. Session storage on web uses localStorage. Native SecureStore chunking was not tested on a phone.
- **No phone or native build:** iOS/Android layout, touch drag, pinch, long-press, haptics, performance, store build and a small-phone usability test (3–5 people) were not done. These stay blocked. Pinch, double-tap, placement and refill animation were checked in the web preview with mouse and synthetic touch only. Native font loading (`useFonts` with the bundled Boogaloo, Capriola, Spline Sans Mono and Material Symbols files) was not tested on a device; on web the fonts were checked visually in the preview.
- **Native sound and offline detection:** sound tones work on web only; the Offline banner uses browser online/offline events. Native is treated as online and silent. Native audio assets and a connectivity library are still needed.
- **Tileset tuning:** the vowel target was raised from 40% to 45% and tile set `0.2.0-draft` was rebuilt (12 a, 8 e, 10 i, 7 o, 8 u). The 100-game Hard simulation now shows 8.06% scoreless turns, inside the 5–15% target (3,708 turns, avg 65 ms, max 477 ms). The tileset stays draft until the lexicon review, Shona reviewer and licence decisions are done.
- **Bot cross-check sets:** the generator filters candidates through `validatePlacement` instead of explicit prefix cross-check sets. Moves are legal, but crowded boards may hit the 500 ms budget sooner.
- **Lexicon and licensing:** 116,370 words have no English meaning; Crúbadán/Leipzig files, Shona reviewer sign-off and the CC BY-SA legal read remain open.
- **Monetisation and ads (Phase 10):** skipped by user. Wallet and ad-consent shell routes are not linked in Settings or Home.
- **Store release (Phase 12):** blocked by signing keys, store accounts and phone testing.
