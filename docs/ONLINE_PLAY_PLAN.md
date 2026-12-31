# Online Play and Invitations — Plan

**Status:** Approved plan, not built yet. Saved 2026-12-31.

This plan adds online friend games to Shona Word Wars, starting from the existing Supabase sign-in. Local games (Pass & Play and Practice with Muku) stay offline and never touch the server.

## 0. Approved decisions

- **The server owns the game.** The Supabase server holds the tile bag and each rack. The app sends move requests and shows results. The server checks every move, scores it and keeps the score.
- **Silent guest account for online play.** A player who taps Play Online gets a real Supabase anonymous user ID behind the scenes, with no form. We ask for a display name at most. Local games never need an account.
- **Upgrade later, not before.** After a finished game we prompt the guest to add an email. Supabase keeps the same user ID, so the games stay.
- **Invites use a 6-character code and a share link only.** No email invites and no direct in-app invites in the first release. Email lookup can reveal who has an account.
- **"Your turn" push notices are required for release**, not optional.
- **Guests are warned:** if they delete the app or lose the phone, their online games and progress are gone unless they add an email.
- **Account deletion** ships before release, as app stores require it for apps with sign-up.
- **Hosted project rule:** every change that reaches the hosted Supabase project (`ykzkjvlipalrccrhbvks`) is described plainly first, then applied only after your OK. Phases 1 and 2 run on local Supabase.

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
- Tests: `cd supabase/tests && npm test` runs 205 checks on a throwaway embedded Postgres 17 and passes. See `supabase/tests/README.md`. The VM has no Docker or Supabase CLI, so the test uses `supabase/tests/local-shim.sql` for the Supabase roles and a minimal `auth` schema.
- Open: the full local Supabase stack (`supabase start`) and the hosted project were not used. Phase 2 (move server), push tokens and cleanup jobs are not built yet.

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
