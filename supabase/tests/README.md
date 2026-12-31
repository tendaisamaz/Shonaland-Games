# Online play database tests (Phase 1)

These tests check the database work for online play. They run against a throwaway embedded Postgres 17 on this machine. They never touch the hosted Supabase project.

## Run

```bash
cd supabase/tests
npm install
npm test
```

The runner starts a temporary Postgres 17 cluster, runs `local-shim.sql` (stand-in Supabase roles and a minimal `auth` schema), then runs every file in `supabase/migrations/` in order. It stops and deletes the cluster at the end.

The exit code is 0 only when every check passes.

## What it covers

- New auth users get a profile; guests are marked `is_guest` until they add an email.
- `create_game`: sign-in check, seat count, versions, display name, 6-character invite code, 72-hour expiry.
- `join_game`: seat claiming, idempotent re-open, lowercase codes, auto-start when full, expired / cancelled / full / started errors, failed-try logging.
- `start_game`: host only, at least two players, expiry.
- `set_display_name`.
- Access rules: outsiders see nothing; players see only their games, seats, own rack and moves; no direct writes; hidden `bags`, `lexicon_words` and `join_attempts`; internal functions are not callable from the app.
- `moves` never stores exchanged tile letters; one move per move id and per turn.
- Invite-code rate limits: 10 failed tries per account and 30 per network address in 15 minutes, checked before lookup, and old tries drop out of the window.

## Why an embedded Postgres and not `supabase start`

The cloud VM has no Docker and no Supabase CLI. `local-shim.sql` stands in for the small parts of Supabase this phase needs (`anon`, `authenticated`, `service_role` roles, `auth.users` with `is_anonymous`, and `auth.uid()`). The migration itself uses only standard Postgres and the real Supabase `auth` objects, so it can run on local Supabase or the hosted project later.

`local-shim.sql` is for tests only. Never run it on the hosted project, and never commit real secrets.
