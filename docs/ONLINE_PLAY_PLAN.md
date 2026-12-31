# Online Play and Invitations — Plan

**Status:** Approved plan. Phases 1 to 6 are built. Local Postgres tests cover the database, move server, jobs and account deletion; the app passes type checks and helper checks. On 2026-12-31 the owner approved applying migrations `20261231070000` to `20261231120000` and deploying `submit-move` to the hosted project (`ykzkjvlipalrccrhbvks`); both are live there. Anonymous sign-ins are now turned on for the hosted project, and the bundled word list (116,777 keys for `0.1.0-draft`) is loaded into `lexicon_words`. A hosted guest sign-in and create-game check passed. The app's live online game against the server is still untested. Saved 2026-12-31.

This plan adds online friend games to Shona Word Wars, starting from the existing Supabase sign-in. Local games (Pass & Play and Practice with Muku) stay offline and never touch the server.

## 0. Approved decisions

- **The server owns the game.** The Supabase server holds the tile bag and each rack. The app sends move requests and shows results. The server checks every move, scores it and keeps the score.
- **Silent guest account for online play.** A player who taps Play Online gets a real Supabase anonymous user ID behind the scenes, with no form. We ask for a display name at most. Local games never need an account.
- **Upgrade later, not before.** After a finished game we prompt the guest to add an email. Supabase keeps the same user ID, so the games stay.
- **Invites use a 6-character code and a share link only.** No email invites and no direct in-app invites in the first release. Email lookup can reveal who has an account.
- **"Your turn" push notices are required for release**, not optional.
- **Guests are warned:** if they delete the app or lose the phone, their online games and progress are gone unless they add an email.
- **Account deletion** ships before release, as app stores require it for apps with sign-up.
- **Hosted project rule:** every change that reaches the hosted Supabase project (`ykzkjvlipalrccrhbvks`) is described plainly first, then applied only after your OK. Phases 1–3 run on local Postgres only.

## 1. Backend tables

| Table | Holds | Who can read it |
|---|---|---|
| `profiles` | User id, display name, created date, guest flag | Signed-in player reads own row; other players see display names through game functions only |
| `games` | Status (lobby, active, finished, cancelled, expired), seat count, host, turn number, current seat, invite code, invite expiry, word-list and tile-set versions, board, last move time, finished reason | Players in that game (through a read view or function) |
| `game_players` | Game id, user id, seat, display name, score, forfeited flag | Players in that game |
| `racks` | Game id, user id, current tiles | Only that player (row-level security, "RLS", hides each row from other users). Server functions can read all rows |
| `bags` | Game id, tile bag, random seed | No app access. Server only |
| `moves` | Game id, move id (unique), turn number, player, move type, placed tiles, words formed, score, time | Players in that game. Append-only. **Never stores exchanged tile letters** |
| `lexicon_words` | Word-list version and word key | Server only, for checks |
| `push_tokens` | User id, Expo push token, platform, updated time | Own row only. Server reads all |
| `join_attempts` | Account id, time, code tried (failed tries only) | Server only. Feeds the invite-code rate limit |

Push and account cleanup tables can ship in the phase that uses them, but the table names are fixed now.

Database rules (RLS) block all direct writes from the app. Players change a game only through server functions. Hidden data (other racks, bag, seed, word list) never reaches the app.

## 2. Invite flow (code and share link only)

1. A guest taps Play Online. The app silently creates an anonymous account (Supabase anonymous sign-in) and asks for a display name at most. No email form.
2. The host picks 2–4 seats and taps Create game. The server makes a game in "lobby" and a 6-character code from letters and digits that are easy to read and say.
3. The Lobby screen shows the code, a share link, a Share button (phone share sheet to WhatsApp or SMS), who has joined, a 72-hour expiry, Start (host only, after 2 players join) and Cancel.
4. A friend opens the link or enters the code in Join with Code. The preview shows the host, filled seats and that boosts are off.
5. Join claims a free seat on the server in one step. If the joiner has no account yet, the app silently creates one first.
6. The game starts when all seats are full, or when the host taps Start. The server then builds the bag and deals each rack.
7. An unused lobby expires after 72 hours. Expiry cancels the game and frees nothing else (players keep their accounts).
8. **Abuse limits are built in phase 1:** join attempts are limited per account and per network address (for example 10 tries per 15 minutes, then backoff). Failed tries are logged in `join_attempts`. This stops people guessing codes. Codes are random and long enough that guessing stays hard even within the limit.

Join errors: code not found, game full, invite expired, game already started, too many tries.

## 3. Turn sync

- When the player opens a game, the app fetches the public game state (board, scores, turn, players) and its own rack. No other rack or bag data arrives.
- On the player's turn, Submit, Pass and Exchange call the server. The server returns the new state and the app shows it.
- **Each move has a unique move id.** The commit function checks the move id **before** the turn number:
  - If the move id already exists in this game for the same player, return the stored result. A retry after a lost reply is a success, not a conflict.
  - A move id that belongs to another player or game is rejected.
- **Validation and commit are separate:**
  - The Edge Function checks the caller's login token (never trusts a user id sent in the body), reads the game state for the expected turn, and validates and scores the move in TypeScript using `packages/core`.
  - Then the Postgres commit function runs one transaction: it locks the game row (`FOR UPDATE`), checks the move id, rechecks the turn number, current seat, game status and rack ownership, and writes board, rack, bag, score, turn, move log and end-of-game in one step.
  - If the lock finds the turn has moved on, the commit returns a conflict. Any change to the board, rack or bag always comes with a new turn number, so a move validated on the old turn can never commit.
  - Only the server can call the commit function. Execute rights are taken away from `public`, `anon` and `authenticated`; only the service role (inside the Edge Function) can run it.
- **Conflict:** the app shows "Updating game…", refetches, checks the pending move again, and resends it with the same move id if it is still valid.
- **Offline:** online games do not use the local save file. The server state is the only truth. If the player is offline, the app keeps the tiles placed and retries the send with the same move id when the connection returns.
- **Live updates:** the other player gets the update by Supabase Realtime or a fresh fetch on focus and pull-to-refresh.
- **Push notices (required):** after a move commits, the server sends an Expo push notice to the next player ("Your turn" plus the game name). Tapping it opens the game. Tokens live in `push_tokens` and are removed when they fail. Native push needs a development build and a phone to test; the web preview cannot show real push.
- **Pass and Exchange records:** a Pass move stores type `pass` only. An Exchange move stores type `exchange` and the number of tiles only. **Exchanged tile letters are never written to `moves`** and never shown to any player. The server updates the rack and bag itself.
- **Forfeit (no move for 7 days):**
  - **2-player game:** the game ends at once. The other player wins.
  - **3–4 player game:** the forfeited player is marked and skipped on every turn. Their rack returns to the bag. Words they already played stay on the board and their score stays. The game continues among the active players. When one active player remains, that player wins. If no active player remains, the highest score wins.
  - A scheduled server job finds idle games and applies this rule. The app shows an ended notice (S-35) with the reason.
- **Finished games:** the app shows Results and offers Rematch (later step) and Home.

## 4. Server-side word checks

- One Edge Function, `submit-move`, uses the shared TypeScript rules package (`packages/core`): tokenise, placement validation, word extraction and scoring. One rule set, one set of tests.
- Checks: caller is a player in the game, game is active, caller is the current player, turn number matches, each placed tile sits in the caller's rack, placement rules pass, every word formed is in `lexicon_words` for the game's word-list version, blank rules pass, exchange count fits the bag, pass is allowed.
- The function computes the score, then the commit function draws replacement tiles from the bag, advances the turn, skips forfeited seats, updates scores and checks end conditions.
- The game stores its word-list and tile-set versions, so a mid-game update never changes rules.
- `lexicon_words` is loaded from the bundled draft list for each version, so the server and app agree.

## 5. Accounts, abuse and cleanup

- **Guest account:** created silently on the first online action (Supabase anonymous sign-in). Display name only. A guest who never plays online gets no account.
- **Warning:** before the first online game and in Settings, tell guests that deleting the app or losing the phone loses their online games unless they add an email.
- **Upgrade:** after a finished online game, prompt the guest to add an email. Supabase confirms a 6-digit code and keeps the same user ID, so the ID, stats and games stay. Do not prompt before play.
- **Abuse limits:**
  - Supabase Auth rate limits on anonymous sign-ins, plus CAPTCHA (Cloudflare Turnstile or hCaptcha; Supabase supports both).
  - Invite-code join limits from phase 1 (section 2).
  - Move submit limits per account.
- **Cleanup job (scheduled):** delete guest accounts with no games and 30 days idle; delete guest accounts 30 days after their last game ended or was forfeited; delete finished, cancelled and expired games 30 days after they end (moves, racks and bag rows follow). This stays inside the free Supabase limits.
- **Account deletion (required before release):** a Settings button deletes the account. The server first applies the forfeit rule to active games, then deletes the profile, racks, tokens and login. Games stay visible to the other players with the name kept as "Deleted player" or the display name.

## 6. Phased plan

| Phase | Work | Done when |
|---|---|---|
| 0. Decisions | This plan, approved | Approved and saved |
| 1. Database and invite limits (local Supabase only) | Tables, database rules, create/join functions, anonymous-account trigger for profiles, invite-code rate limit and `join_attempts`. No direct writes from the app | Local tests pass: create and join, full/expired/started errors, rate limit blocks guessing. Leak tests cannot read hidden racks, bag or seed |
| 2. Move server | `submit-move` Edge Function using `packages/core`; commit function with row lock, move-id check before turn check, recheck of turn and state; execute rights limited to the service role; exchange stored without tile letters | Local tests pass: valid and invalid moves, retry returns the same success, concurrent moves give one success and one conflict, no leaked data in `moves` |
| 3. App connection | `src/lib/online.ts`, silent guest account and display name, online mode in `game.tsx` (Submit, Pass, Exchange call the server), conflict and ended handling, offline retry with the same move id, guest warning | Two browsers with two accounts finish a short online game in the web preview |
| 4. Invite and lobby screens | Friend Game and Join with Code rows in New Game, online setup with seats, Lobby screen (code, share link, Share button, joined list, Start, Cancel, expiry), Join preview, `/join/CODE` link | Two accounts create, share a code, join and start in the web preview |
| 5. Home, Active Games and turn notices | Online games in Your Turn / Not Your Turn, Active Games screen with pull to refresh, turn badge; **Expo push notices** with `push_tokens`, send on turn change, deep link to the game; guest warning; add-email prompt after a finished game | Online lists real data. A push notice arrives on a test phone and opens the game. Email upgrade keeps the same user ID and games |
| 6. Release hardening | Account deletion button and server function; forfeit, expiry and cleanup jobs; rate limits and CAPTCHA audit; full server tests; two-phone game; docs and screenshots update; then apply migrations to the hosted project after your OK | Store-release checklist passes on a phone |

Phases 1 and 2 must both finish before phase 3. Phase 4 needs phase 3. Phase 5 needs phase 4.

### Phase 1 status (2026-12-31)

Phase 1 is built and tested on local Postgres only. Nothing is applied to the hosted project.

- Migration: `supabase/migrations/20261231070000_create_online_play.sql`.
- Tables: `profiles`, `games`, `game_players`, `racks`, `bags`, `moves`, `lexicon_words`, `join_attempts`. Scores live on `game_players` (one row per seat), not as a separate scores copy on `games`.
- Careful: the app never writes these tables directly. All access goes through the RPC functions. Internal helpers are not callable by `anon` or `authenticated`.
- RPCs: `create_game`, `join_game`, `start_game`, `set_display_name`. They return `{"ok": true, ...}` or `{"ok": false, "error": "CODE"}`.
- Invite-code limits: 10 failed tries per account and 30 per network address in 15 minutes, checked before any code lookup. Only failed tries are saved, so they persist when a call returns an error.
- Auth trigger: creates a `profiles` row for each new user (guest flag set for anonymous users) and clears the guest flag when a guest adds an email.
- Automatic start: when the last seat fills, `join_game` starts the game. `start_game_locked` writes the bag and rack rows with empty tiles and a random seed; phase 2 replaces that with the real dealt bag and racks from the tile set.
- Tests: `cd supabase/tests && npm test` runs 206 checks on a throwaway embedded Postgres 17 and passes (see phase 2 below for the second suite). See `supabase/tests/README.md`. The VM has no Docker or Supabase CLI, so the test uses `supabase/tests/local-shim.sql` for the Supabase roles and a minimal `auth` schema.
- Open: the full local Supabase stack (`supabase start`) and the hosted project were not used. Push tokens and cleanup jobs are not built yet.

### Phase 2 status (2026-12-31)

Phase 2 is built and tested on local Postgres only. Nothing is applied to the hosted project, and the app does not call it yet.

- Migration: `supabase/migrations/20261231080000_online_play_move_server.sql`.
- `games` gained `scoreless_turns`, `rng_state` and `endgame`. Server-only `tilesets` table seeded with `0.2.0-draft` from the app tile set. `game_state_json` now also returns `scoreless_turns` and `endgame`, and still never returns `bag`, `racks`, `seed` or `rng_state`.
- `start_game_locked` now deals the real bag: 100 tiles from the game's tile set in random order, 7 per joined player, plus a random seed and `rng_state`.
- `commit_move(game_id, user_id, move_id, expected_turn, move, result)` is executable only by `service_role`. It locks the game row, checks move id before turn number, rechecks game status, current seat, rack ownership and result consistency, then writes board, racks, bag, scores, turn, `moves` row and endgame in one transaction.
- `moves` still never stores exchanged tile ids or letters. The exchange payload carries `used_tile_ids` only so `commit_move` can recheck rack ownership; only `exchange_count` is written.
- Shared move logic: `supabase/functions/_shared/online-move.ts` uses `packages/core` and `packages/engine` for validation, word extraction, scoring, drawing and endgame. It reads only the formed word keys from `lexicon_words`. A retry looks up the saved move id first, so a lost reply returns the saved success even after the game has moved on or ended. Mistakes return `{ok: false, error: CODE}`.
- Edge Function: `supabase/functions/submit-move/index.ts` checks the caller's login token with Supabase, loads the game with the service role, calls the shared logic and `commit_move`, and returns no hidden data. Type-check passes with Deno 2.5 (`npx -y deno@2.5.0 check supabase/functions/submit-move/index.ts`).
- Lexicon loading: `supabase/tests/load-lexicon.mjs` (`npm run load-lexicon` with `DATABASE_URL`) loads the bundled 116,777-word draft list into `lexicon_words` for version `0.1.0-draft`. Checked against a local throwaway Postgres.
- Tests: `cd supabase/tests && npm test` runs phase 1 then phase 2 on throwaway embedded Postgres 17: 206 checks + 530 checks, 0 failed. Phase 2 covers real dealing, valid `suga` play (14), retries and move-id conflicts, invalid moves, occupied square, exchange and leak checks, six-scoreless-turn endgame, rack-out endgame, `commit_move` guards, two-connection races on the same turn and with the same move id, and permissions.
- Open: the Edge Function HTTP wrapper was not served or called over HTTP (no Supabase Functions runtime in this VM). Forfeit skip rule for 3–4 players, push notices, cleanup jobs and app wiring are later phases. The hosted project still needs a plain description and your OK before any migration or function deploy.

### Phase 3 status (2026-12-31)

Phase 3 code is built. Nothing is applied to the hosted project. The two-browser finish check is not done yet: it needs a Supabase project with the migrations and the `submit-move` function deployed, and the hosted project needs your OK first.

- App connection files: `apps/mobile/src/lib/online-core.ts` holds the pure helpers (move ids, move request shape, server state to `GameState`, error messages). `apps/mobile/src/lib/online.ts` holds the Supabase calls: silent guest sign-in (`ensureOnlineUser` uses `signInAnonymously` when there is no session), display name read and save, `createOnlineGame` / `joinOnlineGame` / `startOnlineGame` wrappers for Phase 4, `loadOnlineGame`, and `submitOnlineMoveRequest` (calls the `submit-move` Edge Function). Local games never call this file.
- Migration: `supabase/migrations/20261231090000_online_play_app_state.sql`. `game_state_json` now also returns `bag_count` (a number only, never the bag tiles). New RPC `get_online_game(p_game_id)` returns the public game state plus the caller's own rack and seat. Only signed-in players in the game can call it; it never returns other racks, bag tiles, `rng_state` or `seed`.
- `apps/mobile/src/app/game.tsx` online mode: open the screen with `/game?gameId=<uuid>` and it loads the game from the server instead of the local save file. Submit checks the placement with the bundled word list for fast feedback, then sends the play to `submit-move`. Pass and Exchange call `submit-move` too. The server response becomes the new board, scores and rack. The screen polls for a fresh state every 4 seconds while it is the other player's turn.
- Conflict handling: `TURN_CONFLICT` or `NOT_YOUR_TURN` shows "Updating game…", loads the game again, and sends the same move id once more. If it still conflicts, the screen reloads the game and asks the player to check the board.
- Offline retry: when the request cannot reach the server, the placed tiles stay on the board and the move id is kept. The app sends the same move again when the connection returns. Online games never read or write the local save file, and leaving an online game does not clear a local game in progress.
- Ended game: a finished online game is saved as the last result with mode `online` and opens Results. Results shows "Online game" and hides Play Again.
- Guest warning: a guest sees a one-time sheet on the first online game. Settings shows a guest account note for anonymous users. The flag is `guestWarningSeen` in `apps/mobile/src/lib/flags.ts`.
- Tests: mobile typecheck passes (`cd apps/mobile && npx tsc --noEmit`). Pure helper test passes (`node apps/mobile/src/lib/online-core.test.mjs`). Database tests pass: 206 checks + 574 checks, 0 failed; the Phase 2 suite now also covers `get_online_game` (own rack, `bag_count`, no hidden data, outsider blocked). Deno type-check of the Edge Function passes.
- Open: no lobby or join screens yet (Phase 4), so there is no button in the app that starts an online game. An online game is opened with `/game?gameId=<uuid>` after the RPC wrappers create, join and start it. The two-browser game in the web preview was not run. Guest sign-in needs anonymous sign-in turned on in the Supabase project. Add-email prompt after a finished game is Phase 5.

### Phase 4 status (2026-12-31)

Phase 4 code is built. Nothing is applied to the hosted project. The two-account lobby flow (create, share a code, join and start) is not run in the web preview yet: it needs the migrations deployed to a Supabase project, and the hosted project needs your OK first.

- Migration: `supabase/migrations/20261231100000_online_play_lobby.sql`. New RPC `preview_game(p_code)` looks up a lobby without taking a seat and returns `{ ok, joined, game: { id, status, seat_count, invite_code, invite_expires_at, lexicon_version, tileset_version }, players: [{ seat, display_name, is_host }] }`. It never returns user ids, racks, bag, seed or board. It uses the same 10 failed tries per account and 30 per network in 15 minutes as `join_game`, logs failed code tries in `join_attempts`, and returns `CODE_NOT_FOUND`, `RATE_LIMITED`, `INVITE_EXPIRED`, `INVITE_CANCELLED`, `GAME_STARTED` or `GAME_FULL`. A current player gets `joined: true` with the game status, so a started game opens instead of showing an error. New RPC `cancel_game(p_game_id)` lets only the host close a lobby before it starts; the lobby becomes `cancelled` with reason `cancelled`, and calling it again returns ok. A started or finished game returns `GAME_STARTED`. Both functions are executable by `authenticated` and `service_role` only.
- New Game (`apps/mobile/src/app/play.tsx`) has a "Play Online" band with two rows: Friend Game and Join with Code. Local rows keep their tour check; the online rows open directly.
- Online setup (`apps/mobile/src/app/online-setup.tsx`, S-08): choose 2, 3 or 4 seats, optional display name (24 characters), note that boosts are off and that a silent guest account is made. Create game calls `createOnlineGame` and opens the Lobby.
- Lobby (`apps/mobile/src/app/lobby.tsx`, S-09): shows the 6-character code, share link, Share invite button (phone share sheet), joined seats with Host / You labels, 72-hour expiry text, host Start (enabled with 2 or more players) and Cancel (with a confirm sheet). It polls every 3 seconds while the lobby is open and moves to the game on its own when the lobby becomes active (for example when the last seat fills). It uses `loadOnlineLobby`, `startOnlineGame` and `cancelOnlineGame` from `apps/mobile/src/lib/online.ts`. Non-hosts see a waiting note and Leave lobby.
- Join with Code (`apps/mobile/src/components/online/JoinGameScreen.tsx`, routes `apps/mobile/src/app/join/index.tsx` and `apps/mobile/src/app/join/[code].tsx` for `/join/CODE` links, S-10): type the code or arrive from a link, Find game calls `previewOnlineGame`, then shows the host, filled seats, seat list and that boosts are off. Join game calls `joinOnlineGame` (optional display name) and opens the Lobby, or the game directly if joining filled the last seat. Errors show plain copy for not found, full, expired, cancelled, started, rate limit and offline.
- Helper additions in `apps/mobile/src/lib/online-core.ts`: `normaliseInviteCode`, `isValidInviteCode`, `inviteShareLink`, `inviteExpiryText`, `OFFLINE_ACTION_COPY` and new error copy for join and lobby codes. The helper test covers them.
- Lobby functions in `apps/mobile/src/lib/online.ts`: `previewOnlineGame`, `cancelOnlineGame`, `loadOnlineLobby`.
- Tests: mobile typecheck passes. The helper test passes. Database tests pass: 245 checks in the Phase 1 suite (including 39 for `preview_game` and `cancel_game`) + 574 checks in the move server suite, 0 failed. The Phase 4 checks cover preview of a lobby, lowercase codes, hidden user ids, full / started / expired / cancelled errors, failed preview logging, host-only cancel, cancel idempotence and execute rights.
- Open: the two-account create, join and start flow in the web preview was not run (no Supabase server with the migrations). On the web preview only screen rendering without network calls is checked. Push, active game lists, add-email prompt, forfeit and cleanup jobs are Phase 5 and 6. Online games still open at `/game?gameId=<uuid>` with the online Engine behaviour from Phase 3.

### Phase 5 status (2026-12-31)

Phase 5 code is built. Nothing is applied to the hosted project. Online lists, turn notices and the add-email prompt are not yet checked against a running Supabase server or a test phone: they need the migrations and Edge Function deployed (hosted needs your OK), an EAS project id for push, a development build on a phone, and email delivery.

- Migration: `supabase/migrations/20261231110000_online_play_home_push.sql`.
  - New table `push_tokens` (token key, user id, platform `ios` or `android`, updated time). Row-level security lets a signed-in player read only their own rows; direct app writes are blocked. The service role reads all rows.
  - New RPC `register_push_token(p_token, p_platform)` validates the Expo token shape and platform, then upserts the token for the caller. A newer sign-in on the same phone takes the token over. Returns `BAD_TOKEN`, `BAD_PLATFORM` or `NOT_SIGNED_IN` on errors.
  - New RPC `remove_push_token(p_token)` removes only the caller's own token.
  - New RPC `list_my_games()` returns the caller's `lobby` and `active` games newest activity first: id, status, seat count, turn, current seat, my seat, my turn flag, invite code and expiry for lobbies only, last move time, created time, and players with seat, name, score and forfeited time. It never returns racks, bag tiles, seed, `rng_state`, versions or other user ids. Finished, cancelled and expired games are left out.
- Turn notices: `supabase/functions/_shared/turn-push.ts` builds the Expo message ("Your turn" / "Your move is next in Shona Word Wars.", data `{ gameId, url: shonawordwars://game?gameId=... }`), dedupes tokens, sends to the Expo push service and returns `DeviceNotRegistered` tokens so they can be deleted. `submit-move/index.ts` calls it after a saved new move that leaves the game active, for the next player only. Retries of a saved move and finished games send nothing. A push failure never fails the move reply; tokens, not moves, are removed on failure.
- App lists: `apps/mobile/src/lib/online.ts` adds `listOnlineGames`, `registerPushToken` and `removePushToken`. `online-core.ts` adds `OnlineGameSummary`, `onlineGameTitle`, `onlineGameScoreLine`, `splitOnlineGames`, `turnBadgeLabel`, `pushGameLink` and `BAD_TOKEN` / `BAD_PLATFORM` copy. Home (`apps/mobile/src/app/home.tsx`) shows online games in Your Turn and Not Your Turn (open lobbies in Not Your Turn with "Open Lobby") and adds an Active Games card under Others. Active Games (`apps/mobile/src/app/active-games.tsx`) now lists real lobbies and active games with turn badges (Your turn, Waiting, Lobby) and pull to refresh, with empty, error and offline states.
- Push in the app: `apps/mobile/src/lib/push.ts` syncs the phone's Expo push token after a player has an online account (Home, Lobby and online game load). It does nothing on web and never creates an account. `expo-notifications` is installed and added to the `app.json` plugins. `apps/mobile/src/app/_layout.tsx` shows notices while the app is open and opens `/game?gameId=<uuid>` when a notice is tapped, including from a cold start. Push needs an `EXPO_PUBLIC_EAS_PROJECT_ID` (or `expo.extra.eas.projectId`) and a development build on a real phone.
- Add-email prompt: `apps/mobile/src/components/online/AddEmailSheet.tsx` opens on Results after a finished online game when the player is a guest. It sends a code with `addEmailToGuest` (`auth.updateUser({ email })`) and confirms it with `verifyGuestEmailCode` (`auth.verifyOtp({ type: 'email_change' })`) in `apps/mobile/src/lib/auth.ts`, keeping the same user id and games. "Not now" closes it.
- Tests: mobile typecheck passes. The helper test passes (`node apps/mobile/src/lib/online-core.test.mjs`) with the new list helpers. Database tests pass: 293 checks in the Phase 1 suite (including 48 for `list_my_games` and `push_tokens`) + 574 in the move server suite, 0 failed. `supabase/tests/run-push-notice-tests.mjs` passes and checks the push message, token dedupe, ticket handling and failure safety. Deno type-check of `submit-move` passes. Web preview checks Home and Active Games rendering with no account only.
- Open: no real push notice was sent or received (needs EAS project id, dev build and phone), no email upgrade was tested against a real inbox, and the app lists were not run against a Supabase server. Forfeit, expiry and cleanup jobs, account deletion and CAPTCHA are Phase 6.

### Phase 6 status (2026-12-31)

Phase 6 code is built and tested on local Postgres. With the owner's OK, migrations Phase 1 to 6 and `submit-move` are now applied to the hosted project. A hosted account deletion test passed with a temporary test user: `delete_my_account` returned ok, the profile row was removed, the old token was refused (403), the auth admin lookup returned 404, and sign-in failed. Anonymous sign-ins are on in the hosted project and the word list is loaded (`0.1.0-draft`, 116,777 keys); a hosted guest sign-in, own-profile read and `create_game` lobby check passed, then the test lobby was cancelled and the test guest deleted. CAPTCHA is not set. The two-phone game, screenshots from a phone and the store-release checklist are still open.

- Migration: `supabase/migrations/20261231120000_online_play_release.sql`.
  - Seats stay when a login is deleted: `game_players.user_id` is now nullable (`on delete set null`) and the primary key is `(game_id, seat)`. Racks now belong to the game row.
  - New RPC `delete_my_account()` (signed-in players only) forfeits the caller's active games, cancels a lobby the caller hosts, frees a lobby seat the caller holds, renames their seats to "Deleted player", then removes the profile, racks, push tokens, failed join tries and the auth login. Ended and active games keep the seat and score for the other players. A deleted player shows as "Deleted player" and cannot move.
  - Job RPCs (service role only): `expire_lobbies()` marks overdue lobbies `expired`; `process_forfeits()` finds active games with no move for 7 days and forfeits the player whose turn it is; `cleanup_online()` deletes finished, cancelled and expired games 30 days after they end (moves, racks, bag and seats follow) and deletes stale guest accounts (no games and 30 days idle, or 30 days after their last game ended). The migration schedules all three with `pg_cron` when that extension is available (Supabase); local test Postgres skips the schedule.
  - Forfeit rule in `forfeit_player_locked`: 2-player game ends at once and the other player wins. In a 3–4 player game the seat is marked forfeited, the rack goes back to the bag, the score and played words stay, turns skip the seat, one remaining active player wins, and with no active player left the highest score wins. Ended games store an endgame breakdown with reason `FORFEIT` and no rack penalties.
  - Move submit limit: table `move_attempts` (server only) and RPC `claim_move_slot(p_user_id)` allow 30 move requests per minute per account. `submit-move` calls it after checking the login and returns `MOVE_RATE_LIMITED` when the limit is hit.
- Ended-game push notices (follow-up migration `20261231130000_online_play_end_push.sql`, local only until applied to hosted with your OK): an after-update trigger on `games` queues one `push_notices` row when a game ends by forfeit or a lobby expires. Forfeit notices ("Game over" / "Your game ended by forfeit. Open it to see the result.") go to remaining active players, or to the winner when no active player is left, and tap opens the finished game. Expired lobby notices ("Lobby expired" / "Your lobby expired. Start a new game to play with a friend.") go to every joined player and open the app without a dead game link. `deliver_push_notices()` reads pending rows, builds Expo messages for each player's phone tokens, posts them with `pg_net` when it is available, marks rows sent and removes sent rows after 7 days. `pg_cron` runs delivery every minute when `pg_cron` and `pg_net` are available. New function is service role only; the table has no app access.
- Move server: `supabase/functions/_shared/online-move.ts` now reads `forfeited_at` on players. Forfeited (and deleted) seats sit out: the shared engine runs on the active players only, the next seat skips forfeited seats, scores are still written for every seat, and a forfeited player gets `FORFEITED`. `submit-move` also selects `forfeited_at` and applies the move limit.
- App: `apps/mobile/src/lib/online.ts` adds `deleteOnlineAccount()` (calls `delete_my_account`, then clears the local session). Settings shows an Account card with a Delete account button and a confirm sheet for signed-in players; after deletion it goes to Welcome. `online-core.ts` handles deleted seats with a stable stand-in id, and adds error copy for `FORFEITED` and `MOVE_RATE_LIMITED`. The engine `EndReason` type now includes `FORFEIT`, and Results shows "Forfeit" as the reason.
- Rate limits and CAPTCHA: see `docs/RATE_LIMITS_AND_CAPTCHA_AUDIT.md`. Invite-code limits (10 per account and 30 per network in 15 minutes) and the new move limit are in code. Anonymous sign-in limits and CAPTCHA (Supabase supports Cloudflare Turnstile and hCaptcha) are project settings in the Supabase dashboard and are not enabled from this repo; the app does not send a CAPTCHA token yet.
- Tests: mobile typecheck passes. The helper test passes with the new forfeit and deleted-seat checks. Database tests pass: 293 checks (Phase 1, 4, 5) + 596 checks (Phase 2, 3 and the 3-player forfeit skip) + 210 checks in `run-release-tests.mjs` (expiry, forfeit rules, account deletion, cleanup, move limit, function rights, ended-game notices and notice delivery with a fake pg_net), 0 failed. Deno type-check of `submit-move` passes.
- Open: the ended-game push migration was tested on local Postgres with a fake `pg_net` only; real delivery through Expo from hosted Supabase needs the migration applied there (needs your OK) and a phone with a token. The app does not show a forfeit badge on active games yet. `delete_my_account` removes `auth.users` rows from a database function; this is tested on local Postgres only and must be checked on the hosted project after your OK because Supabase Auth ownership can need extra grants. CAPTCHA and auth rate limits need dashboard changes and a real device. The two-phone game and phone screenshots were not done (no phones or development build in this VM).

## 7. Before store release

- Server checks pass for every move type, conflict and idempotent retry.
- Leak tests prove no app key can read another rack, the bag, the seed or the word list.
- Invite-code and anonymous sign-in limits are on, with CAPTCHA.
- Forfeit rules (2-player and 3–4 player), expiry and cleanup jobs run on a schedule.
- "Your turn" push notice works on a phone.
- Guest warning, add-email prompt and account deletion work, and deletion removes the login.
- Local Pass & Play and Muku still work with no network and no account.

## 8. Small choices left for build time

- CAPTCHA provider: Cloudflare Turnstile or hCaptcha (I will check setup when wiring anonymous sign-in).
- Exact idle and cleanup days: the numbers above (30 days) are a start and can be tuned.
- Push setup for the EAS project (Expo push credentials) when phase 5 starts.
