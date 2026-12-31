# Online play database tests (Phase 1 to 6)

These tests check the database and move-server work for online play. They run against a throwaway embedded Postgres 17 on this machine. They never touch the hosted Supabase project.

## Run

```bash
cd supabase/tests
npm install
npm test
```

`npm test` runs four suites:

1. `run-online-play-tests.mjs` — Phase 1, 4 and 5: tables, access rules, create/join/start, lobby preview and host cancel, invite-code rate limits, `list_my_games` and `push_tokens`.
2. `run-move-server-tests.mjs` — Phase 2, 3 and 6: real dealing, the shared move logic in `supabase/functions/_shared/online-move.ts`, `commit_move`, retries, concurrency, endgame, permissions, the app's `get_online_game` load and the 3-player forfeit skip.
3. `run-push-notice-tests.mjs` — Phase 5: the shared turn-notice helper in `supabase/functions/_shared/turn-push.ts`, with a fake push service.
4. `run-release-tests.mjs` — Phase 6: `expire_lobbies`, `process_forfeits`, `cleanup_online`, `delete_my_account`, `claim_move_slot`, their function rights and ended-game push notices (queueing and delivery with a fake `pg_net`).

Each suite starts its own temporary Postgres 17 cluster, runs `local-shim.sql` (stand-in Supabase roles and a minimal `auth` schema), then runs every file in `supabase/migrations/` in order. It stops and deletes the cluster at the end. The exit code is 0 only when every check passes.

Type-check the Edge Function (needs network the first time for the Deno and supabase-js downloads):

```bash
npx -y deno@2.5.0 check supabase/functions/submit-move/index.ts
```

Load the real bundled word list into `public.lexicon_words` for a database (local first):

```bash
DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres" npm run load-lexicon
```

The loader reads `apps/mobile/src/data/lexicon-words.json` and writes one `token_key` per word for version `0.1.0-draft`. Running it against the hosted project needs a plain description and an OK first.

## What it covers

Phase 1 (`run-online-play-tests.mjs`):

- New auth users get a profile; guests are marked `is_guest` until they add an email.
- `create_game`: sign-in check, seat count, versions, display name, 6-character invite code, 72-hour expiry.
- `join_game`: seat claiming, idempotent re-open, lowercase codes, auto-start when full, expired / cancelled / full / started errors, failed-try logging.
- `preview_game`: code lookup without joining, lowercase codes, same rate limit and failed-try logging as `join_game`.
- `start_game`: host only, at least two players, expiry.
- `preview_game` and `cancel_game` (Phase 4 migration `20261231100000_online_play_lobby.sql`): lobby preview shows the host, seat count and filled seats without user ids; failed code tries are logged; full, started, expired and cancelled errors; a current player gets a joined preview; only the host can cancel a lobby, cancel is idempotent, and started or expired games cannot be cancelled; execute rights are limited.
- `set_display_name`.
- Access rules: outsiders see nothing; players see only their games, seats, own rack and moves; no direct writes; hidden `bags`, `lexicon_words` and `join_attempts`; internal functions are not callable from the app.
- `moves` never stores exchanged tile letters; one move per move id and per turn.
- Invite-code rate limits: 10 failed tries per account and 30 per network address in 15 minutes, checked before lookup, and old tries drop out of the window.

Phase 2 (`run-move-server-tests.mjs`):

- Dealing at start: 100 tiles from the game's tile set, 7 per joined player, unique tile ids, saved bag seed and random state.
- A real `suga` play on the centre: scores 14, draws replacement tiles from the bag, advances the turn, stores the board and move, and returns no bag or other-rack data. Only the candidate word key is read from `lexicon_words`.
- Move id first: a retry returns the saved success (even with an old turn number), another player cannot reuse the move id, and a wrong player or stale turn gets the right error.
- Invalid moves are rejected before any database change: unknown word, off-centre, too short, tile not in rack, occupied square, bad request shapes, unknown game, outsider.
- Exchange swaps tiles, keeps the bag size, stores only the tile count in `moves`, and never writes exchanged tile ids or letters. Exchange errors: tile not in rack, bag too small, empty pick, duplicate pick.
- Pass counts as a scoreless turn; six scoreless turns finish the game with `SCORELESS_TURNS` rack penalties; no moves after the game ends.
- Rack-out endgame: empty rack with empty bag adds the opponent's rack value to the player who went out and subtracts it from the other side.
- `commit_move` guards: stale turn conflict, wrong seat, outsider, tile not in rack, bad result shapes; failed calls change nothing.
- Two real database connections race the same turn: exactly one move wins, the other gets `TURN_CONFLICT`, one move and one score change are stored. Two connections with the same move id both succeed and store one move.
- Permissions: only `service_role` can execute `commit_move`; `authenticated` and `anon` cannot; the app cannot read `tilesets`; bags still hidden.
- Phase 3 app load (`get_online_game`, from migration `20261231090000_online_play_app_state.sql`): a player gets the public state, own rack, own seat and `bag_count`; another player's rack, bag tiles, `rng_state` and `seed` never appear; outsiders and missing games get the same `NOT_A_PLAYER` answer; `anon` cannot call it.

Phase 5 (`run-online-play-tests.mjs` and `run-push-notice-tests.mjs`):

- `list_my_games`: active and lobby games only, own seat and turn flag, players with names and scores, lobby code shown for lobbies only, finished and cancelled games left out, outsiders see nothing, no rack, bag, seed, versions or other user ids, and `anon` cannot call it.
- `push_tokens`: register and update a token, reject bad token and platform, own-row reads only, direct app inserts blocked, device token moves to a newer sign-in, remove only own token, and service role reads all tokens.
- Turn notice helper: message title, body and game link; duplicate and empty tokens skipped; only `DeviceNotRegistered` tokens returned for removal; service and network failures never throw.

Phase 6 (`run-release-tests.mjs` and `run-move-server-tests.mjs`):

- Expiry job: overdue lobbies become `expired` with a reason and time; fresh lobbies and active games stay.
- Forfeit rule: a 2-player game ends at once and the other player wins; a game idle under 7 days is left alone; in a 3-player game the forfeited seat's rack goes back to the bag, the turn skips the seat, played scores stay, and the last active player wins. With no active player left, the highest score wins.
- Forfeit skip in the move server: the shared engine runs on active players only, a forfeited player gets `FORFEITED`, the turn skips the forfeited seat and all seats keep scores.
- Account deletion: login, profile, racks and push tokens are removed; seats stay as `Deleted player` with no user id; active 2-player games end with the other player winning; lobby host deletion cancels the lobby; a lobby guest frees the seat; other players can still open the game.
- Cleanup: old finished games (and their moves, racks, bag and seats) are removed; recent ended games and active games stay; stale guests with no games or 30 days after their last game ended are deleted; email accounts and guests with active games stay.
- Move limit: 30 requests per minute per account, 31st is blocked, other accounts are unaffected, old attempts are pruned and do not count.
- Function rights: jobs and move limit are service role only; `delete_my_account` is for signed-in players only; internal helpers are not callable; `move_attempts` and `push_notices` have no app access.
- Ended-game push notices: a 2-player forfeit queues one "Game over" notice for the winner with a game link; account deletion queues one for the other player; a 3-player game queues nothing while it goes on and one notice for the last active player when it ends; an expired lobby queues a "Lobby expired" notice for each joined player with no game link, and running the expiry job again adds no duplicate.
- Notice delivery (`deliver_push_notices`): pending notices for a player with a token become one Expo message (token, title, body, sound, data) posted to the Expo push endpoint; a player without a token is marked handled with no message; rows are marked sent, a second run sends nothing, and a bad limit is rejected. The test installs a fake `net.http_post` that records the call; real pg_net delivery was not run.

## Why an embedded Postgres and not `supabase start`

The cloud VM has no Docker and no Supabase CLI. `local-shim.sql` stands in for the small parts of Supabase this work needs (`anon`, `authenticated`, `service_role` roles, `auth.users` with `is_anonymous`, and `auth.uid()`). The migration uses only standard Postgres and the real Supabase `auth` objects, so it can run on local Supabase or the hosted project later.

`local-shim.sql` is for tests only. Never run it on the hosted project, and never commit real secrets.

Not covered here: the Edge Function HTTP wrapper (`supabase/functions/submit-move/index.ts`) is type-checked with Deno but was not served or called over HTTP because there is no Supabase Functions runtime in this VM. The shared move logic it calls is the code these tests run. The mobile app's live online game against Supabase is also not covered here; the pure helpers are checked by `node apps/mobile/src/lib/online-core.test.mjs`, and the rest needs a deployed server.
