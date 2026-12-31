-- Online play Phase 1: tables, database rules, create/join/start functions and invite-code rate limits.
-- Local Supabase first. Nothing here is applied to the hosted project without a plain description and an OK.
--
-- Security model:
--   * The app never writes game tables directly. It calls the RPC functions below.
--   * Row-level security (RLS) lets a signed-in player read only their games, the other players in those
--     games, their own rack, moves in those games and their own profile.
--   * bags, lexicon_words and join_attempts have no app access at all. Only server functions read them.
--   * Expected errors are returned as {"ok": false, "error": "CODE"} so that failed join attempts are saved
--     before the function returns. Unexpected errors still raise and roll back.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (
    display_name is null
    or (char_length(display_name) between 1 and 24 and display_name = btrim(display_name))
  ),
  is_guest boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.games (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'lobby' check (status in ('lobby', 'active', 'finished', 'cancelled', 'expired')),
  host_id uuid references auth.users(id) on delete set null,
  seat_count smallint not null check (seat_count between 2 and 4),
  turn_number integer not null default 0 check (turn_number >= 0),
  current_seat smallint check (current_seat between 1 and 4),
  invite_code text not null unique check (invite_code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  invite_expires_at timestamptz not null,
  lexicon_version text not null check (char_length(lexicon_version) between 1 and 64),
  tileset_version text not null check (char_length(tileset_version) between 1 and 64),
  board jsonb not null default '[]'::jsonb check (jsonb_typeof(board) = 'array'),
  started_at timestamptz,
  last_move_at timestamptz,
  finished_at timestamptz,
  finished_reason text check (finished_reason in ('completed', 'forfeit', 'cancelled', 'expired')),
  created_at timestamptz not null default now()
);

create index games_status_idx on public.games (status);

create table public.game_players (
  game_id uuid not null references public.games(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  seat smallint not null check (seat between 1 and 4),
  display_name text not null check (char_length(display_name) between 1 and 24 and display_name = btrim(display_name)),
  score integer not null default 0,
  forfeited_at timestamptz,
  joined_at timestamptz not null default now(),
  primary key (game_id, user_id),
  unique (game_id, seat)
);

create index game_players_user_idx on public.game_players (user_id);

create table public.racks (
  game_id uuid not null,
  user_id uuid not null,
  tiles jsonb not null default '[]'::jsonb check (jsonb_typeof(tiles) = 'array'),
  updated_at timestamptz not null default now(),
  primary key (game_id, user_id),
  foreign key (game_id, user_id) references public.game_players(game_id, user_id) on delete cascade
);

create table public.bags (
  game_id uuid primary key references public.games(id) on delete cascade,
  tiles jsonb not null default '[]'::jsonb check (jsonb_typeof(tiles) = 'array'),
  seed text not null,
  created_at timestamptz not null default now()
);

-- Append-only move log. Never stores exchanged tile letters:
--   play     -> placements + words + score
--   pass     -> no payload, score 0
--   exchange -> tile count only, no tiles, score 0
create table public.moves (
  id bigint generated always as identity primary key,
  game_id uuid not null references public.games(id) on delete cascade,
  move_id uuid not null,
  turn_number integer not null check (turn_number >= 1),
  user_id uuid references auth.users(id) on delete set null,
  type text not null check (type in ('play', 'pass', 'exchange')),
  placements jsonb,
  words jsonb,
  score integer not null default 0 check (score >= 0),
  exchange_count smallint check (exchange_count between 1 and 7),
  created_at timestamptz not null default now(),
  unique (game_id, move_id),
  unique (game_id, turn_number),
  check (
    (
      type = 'play'
      and placements is not null and jsonb_typeof(placements) = 'array'
      and words is not null and jsonb_typeof(words) = 'array'
      and exchange_count is null
    )
    or (
      type = 'pass'
      and placements is null and words is null and exchange_count is null
      and score = 0
    )
    or (
      type = 'exchange'
      and placements is null and words is null
      and exchange_count is not null
      and score = 0
    )
  )
);

-- Word list for server-side checks, one row per word-list version.
-- token_key joins the tile units with the unit separator (U+001F), same as packages/core tokenKey().
create table public.lexicon_words (
  lexicon_version text not null,
  token_key text not null,
  primary key (lexicon_version, token_key)
);

-- Failed join tries only. Used for rate limits per account and per network address.
create table public.join_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  attempted_at timestamptz not null default now(),
  code_tried text check (code_tried is null or char_length(code_tried) <= 16),
  network_key text check (network_key is null or char_length(network_key) between 1 and 64)
);

create index join_attempts_user_idx on public.join_attempts (user_id, attempted_at desc);
create index join_attempts_network_idx on public.join_attempts (network_key, attempted_at desc) where network_key is not null;

-- ---------------------------------------------------------------------------
-- Helper functions (server only unless noted)
-- ---------------------------------------------------------------------------

create or replace function public.normalise_display_name(p_input text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_input is null then null
    else nullif(regexp_replace(btrim(p_input), '\s+', ' ', 'g'), '')
  end
$$;

-- Picks the display name for a game seat: the given name, else the saved profile name, else 'Player'.
-- Returns null when the given name is too long. Saves a valid given name to the profile.
create or replace function public.resolve_display_name(p_user uuid, p_input text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_input text := public.normalise_display_name(p_input);
  v_name text;
begin
  if v_input is not null then
    if char_length(v_input) > 24 then
      return null;
    end if;
    v_name := v_input;
  else
    select nullif(btrim(p.display_name), '') into v_name
    from public.profiles p
    where p.user_id = p_user;
    v_name := coalesce(v_name, 'Player');
  end if;

  insert into public.profiles (user_id, display_name)
  values (p_user, v_name)
  on conflict (user_id) do update
    set display_name = excluded.display_name,
        updated_at = now()
    where excluded.display_name is distinct from public.profiles.display_name
      and (v_input is not null or public.profiles.display_name is null);

  return v_name;
end;
$$;

-- First IP in x-forwarded-for as seen by PostgREST. Null when it is not available (for example local SQL).
create or replace function public.request_network_key()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_headers text;
  v_ip text;
begin
  v_headers := current_setting('request.headers', true);
  if v_headers is null or v_headers = '' then
    return null;
  end if;
  begin
    v_ip := v_headers::jsonb ->> 'x-forwarded-for';
  exception when others then
    return null;
  end;
  if v_ip is null then
    return null;
  end if;
  return nullif(btrim(split_part(v_ip, ',', 1)), '');
end;
$$;

-- 6 characters from 32 easy-to-read symbols (no I, O, 0, 1). 32 divides 256, so the byte mapping is even.
create or replace function public.generate_invite_code()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_code text := '';
  i integer;
begin
  v_bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  for i in 0..5 loop
    v_code := v_code || substr(c_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
  end loop;
  return v_code;
end;
$$;

create or replace function public.game_state_json(p_game_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'game', jsonb_build_object(
      'id', g.id,
      'status', g.status,
      'host_id', g.host_id,
      'seat_count', g.seat_count,
      'turn_number', g.turn_number,
      'current_seat', g.current_seat,
      'invite_code', g.invite_code,
      'invite_expires_at', g.invite_expires_at,
      'lexicon_version', g.lexicon_version,
      'tileset_version', g.tileset_version,
      'board', g.board,
      'created_at', g.created_at,
      'started_at', g.started_at,
      'last_move_at', g.last_move_at,
      'finished_at', g.finished_at,
      'finished_reason', g.finished_reason
    ),
    'players', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'user_id', p.user_id,
            'seat', p.seat,
            'display_name', p.display_name,
            'score', p.score,
            'forfeited_at', p.forfeited_at,
            'joined_at', p.joined_at
          )
          order by p.seat
        )
        from public.game_players p
        where p.game_id = g.id
      ),
      '[]'::jsonb
    )
  )
  from public.games g
  where g.id = p_game_id
$$;

-- Used by RLS policies: true when the signed-in caller is a player in the game.
create or replace function public.is_game_player(p_game_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.game_players p
    where p.game_id = p_game_id
      and p.user_id = auth.uid()
  )
$$;

-- Starts a lobby game. The caller must already hold the row lock on the game.
-- Phase 1 stores an empty bag and empty racks. Phase 2 replaces this with the real dealt bag and racks
-- from the tile set and word-list versions stored on the game.
create or replace function public.start_game_locked(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.games
     set status = 'active',
         turn_number = 1,
         current_seat = 1,
         started_at = now(),
         last_move_at = now()
   where id = p_game_id
     and status = 'lobby';

  if not found then
    raise exception 'game is not in lobby' using errcode = 'P0001';
  end if;

  insert into public.bags (game_id, tiles, seed)
  values (p_game_id, '[]'::jsonb, gen_random_uuid()::text)
  on conflict (game_id) do nothing;

  insert into public.racks (game_id, user_id, tiles)
  select p_game_id, p.user_id, '[]'::jsonb
  from public.game_players p
  where p.game_id = p_game_id
  on conflict (game_id, user_id) do nothing;
end;
$$;

-- ---------------------------------------------------------------------------
-- App RPCs. All return jsonb: {"ok": true, ...} or {"ok": false, "error": "CODE"}
-- ---------------------------------------------------------------------------

create or replace function public.set_display_name(p_name text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := public.normalise_display_name(p_name);
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'NOT_SIGNED_IN');
  end if;
  if v_name is null or char_length(v_name) > 24 then
    return jsonb_build_object('ok', false, 'error', 'BAD_NAME');
  end if;

  insert into public.profiles (user_id, display_name)
  values (v_uid, v_name)
  on conflict (user_id) do update
    set display_name = excluded.display_name,
        updated_at = now();

  return jsonb_build_object('ok', true, 'display_name', v_name);
end;
$$;

create or replace function public.create_game(
  p_seats smallint,
  p_lexicon_version text,
  p_tileset_version text,
  p_display_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_name text;
  v_game public.games%rowtype;
  v_attempt integer;
  v_code text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'NOT_SIGNED_IN');
  end if;
  if p_seats is null or p_seats < 2 or p_seats > 4 then
    return jsonb_build_object('ok', false, 'error', 'BAD_SEATS');
  end if;
  if p_lexicon_version is null or btrim(p_lexicon_version) = '' or char_length(btrim(p_lexicon_version)) > 64
     or p_tileset_version is null or btrim(p_tileset_version) = '' or char_length(btrim(p_tileset_version)) > 64 then
    return jsonb_build_object('ok', false, 'error', 'BAD_VERSIONS');
  end if;

  v_name := public.resolve_display_name(v_uid, p_display_name);
  if v_name is null then
    return jsonb_build_object('ok', false, 'error', 'BAD_NAME');
  end if;

  for v_attempt in 1..5 loop
    v_code := public.generate_invite_code();
    begin
      insert into public.games (
        host_id, seat_count, invite_code, invite_expires_at, lexicon_version, tileset_version
      )
      values (
        v_uid, p_seats, v_code, now() + interval '72 hours',
        btrim(p_lexicon_version), btrim(p_tileset_version)
      )
      returning * into v_game;
      exit;
    exception when unique_violation then
      if v_attempt = 5 then
        raise exception 'could not make a unique invite code' using errcode = 'P0001';
      end if;
    end;
  end loop;

  insert into public.game_players (game_id, user_id, seat, display_name)
  values (v_game.id, v_uid, 1, v_name);

  return jsonb_build_object('ok', true) || public.game_state_json(v_game.id);
end;
$$;

create or replace function public.join_game(
  p_code text,
  p_display_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_window constant interval := interval '15 minutes';
  c_user_limit constant integer := 10;
  c_network_limit constant integer := 30;
  v_uid uuid := auth.uid();
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_network text;
  v_game public.games%rowtype;
  v_existing public.game_players%rowtype;
  v_name text;
  v_seat smallint;
  v_count integer;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'NOT_SIGNED_IN');
  end if;

  v_network := public.request_network_key();

  -- Rate limits run before any code lookup. The same error is used for every block.
  if (
    select count(*)
    from public.join_attempts a
    where a.user_id = v_uid
      and a.attempted_at > now() - c_window
  ) >= c_user_limit then
    return jsonb_build_object('ok', false, 'error', 'RATE_LIMITED');
  end if;

  if v_network is not null and (
    select count(*)
    from public.join_attempts a
    where a.network_key = v_network
      and a.attempted_at > now() - c_window
  ) >= c_network_limit then
    return jsonb_build_object('ok', false, 'error', 'RATE_LIMITED');
  end if;

  if v_code !~ '^[A-HJ-NP-Z2-9]{6}$' then
    insert into public.join_attempts (user_id, code_tried, network_key)
    values (v_uid, left(v_code, 16), v_network);
    return jsonb_build_object('ok', false, 'error', 'CODE_NOT_FOUND');
  end if;

  select * into v_game
  from public.games g
  where g.invite_code = v_code
  for update;

  if not found then
    insert into public.join_attempts (user_id, code_tried, network_key)
    values (v_uid, v_code, v_network);
    return jsonb_build_object('ok', false, 'error', 'CODE_NOT_FOUND');
  end if;

  if v_game.status = 'lobby' and v_game.invite_expires_at <= now() then
    update public.games
       set status = 'expired',
           finished_at = now(),
           finished_reason = 'expired'
     where id = v_game.id;
    return jsonb_build_object('ok', false, 'error', 'INVITE_EXPIRED');
  end if;

  select * into v_existing
  from public.game_players p
  where p.game_id = v_game.id
    and p.user_id = v_uid;

  if found then
    -- A member can re-open the game with its code. If they give a new name, save it for this seat.
    v_name := public.resolve_display_name(v_uid, p_display_name);
    if v_name is null then
      return jsonb_build_object('ok', false, 'error', 'BAD_NAME');
    end if;
    if v_name is distinct from v_existing.display_name then
      update public.game_players
         set display_name = v_name
       where game_id = v_game.id
         and user_id = v_uid;
    end if;
    return jsonb_build_object('ok', true) || public.game_state_json(v_game.id);
  end if;

  if v_game.status in ('active', 'finished') then
    return jsonb_build_object('ok', false, 'error', 'GAME_STARTED');
  end if;
  if v_game.status = 'cancelled' then
    return jsonb_build_object('ok', false, 'error', 'INVITE_CANCELLED');
  end if;
  if v_game.status = 'expired' then
    return jsonb_build_object('ok', false, 'error', 'INVITE_EXPIRED');
  end if;

  select count(*) into v_count
  from public.game_players p
  where p.game_id = v_game.id;

  if v_count >= v_game.seat_count then
    return jsonb_build_object('ok', false, 'error', 'GAME_FULL');
  end if;

  v_name := public.resolve_display_name(v_uid, p_display_name);
  if v_name is null then
    return jsonb_build_object('ok', false, 'error', 'BAD_NAME');
  end if;

  select min(s) into v_seat
  from generate_series(1, v_game.seat_count) as s
  where not exists (
    select 1
    from public.game_players p
    where p.game_id = v_game.id
      and p.seat = s
  );

  insert into public.game_players (game_id, user_id, seat, display_name)
  values (v_game.id, v_uid, v_seat, v_name);

  select count(*) into v_count
  from public.game_players p
  where p.game_id = v_game.id;

  if v_count >= v_game.seat_count then
    perform public.start_game_locked(v_game.id);
  end if;

  return jsonb_build_object('ok', true) || public.game_state_json(v_game.id);
end;
$$;

create or replace function public.start_game(p_game_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_game public.games%rowtype;
  v_count integer;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'NOT_SIGNED_IN');
  end if;
  if p_game_id is null then
    return jsonb_build_object('ok', false, 'error', 'GAME_NOT_FOUND');
  end if;

  select * into v_game
  from public.games g
  where g.id = p_game_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'GAME_NOT_FOUND');
  end if;
  if v_game.host_id is distinct from v_uid then
    return jsonb_build_object('ok', false, 'error', 'NOT_HOST');
  end if;

  if v_game.status = 'lobby' and v_game.invite_expires_at <= now() then
    update public.games
       set status = 'expired',
           finished_at = now(),
           finished_reason = 'expired'
     where id = v_game.id;
    return jsonb_build_object('ok', false, 'error', 'INVITE_EXPIRED');
  end if;

  if v_game.status in ('active', 'finished') then
    return jsonb_build_object('ok', false, 'error', 'GAME_STARTED');
  end if;
  if v_game.status = 'cancelled' then
    return jsonb_build_object('ok', false, 'error', 'INVITE_CANCELLED');
  end if;
  if v_game.status = 'expired' then
    return jsonb_build_object('ok', false, 'error', 'INVITE_EXPIRED');
  end if;

  select count(*) into v_count
  from public.game_players p
  where p.game_id = p_game_id;

  if v_count < 2 then
    return jsonb_build_object('ok', false, 'error', 'NEED_MORE_PLAYERS');
  end if;

  perform public.start_game_locked(p_game_id);
  return jsonb_build_object('ok', true) || public.game_state_json(p_game_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Auth triggers: create a profile for every new user (including anonymous guests)
-- and keep the guest flag in step when a guest adds an email.
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id, display_name, is_guest)
  values (new.id, null, coalesce(new.is_anonymous, false))
  on conflict (user_id) do update
    set is_guest = excluded.is_guest;
  return new;
end;
$$;

create or replace function public.handle_auth_user_updated()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
     set is_guest = coalesce(new.is_anonymous, false),
         updated_at = now()
   where user_id = new.id
     and is_guest is distinct from coalesce(new.is_anonymous, false);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

drop trigger if exists on_auth_user_updated on auth.users;
create trigger on_auth_user_updated
  after update of is_anonymous on auth.users
  for each row execute function public.handle_auth_user_updated();

-- ---------------------------------------------------------------------------
-- Row-level security and table grants
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.games enable row level security;
alter table public.game_players enable row level security;
alter table public.racks enable row level security;
alter table public.bags enable row level security;
alter table public.moves enable row level security;
alter table public.lexicon_words enable row level security;
alter table public.join_attempts enable row level security;

create policy profiles_select_own
  on public.profiles for select to authenticated
  using (user_id = auth.uid());

create policy games_select_member
  on public.games for select to authenticated
  using (public.is_game_player(id));

create policy game_players_select_member
  on public.game_players for select to authenticated
  using (public.is_game_player(game_id));

create policy racks_select_own
  on public.racks for select to authenticated
  using (user_id = auth.uid() and public.is_game_player(game_id));

create policy moves_select_member
  on public.moves for select to authenticated
  using (public.is_game_player(game_id));

-- bags, lexicon_words and join_attempts: RLS on, no policies, no app grants.

-- No direct writes from anon or authenticated. Players read through the policies above.
revoke all on table public.profiles, public.games, public.game_players, public.racks,
  public.bags, public.moves, public.lexicon_words, public.join_attempts
  from public, anon, authenticated;

grant select on table public.profiles, public.games, public.game_players, public.racks, public.moves
  to authenticated;

revoke all on sequence public.moves_id_seq, public.join_attempts_id_seq from public, anon, authenticated;

grant all on table public.profiles, public.games, public.game_players, public.racks,
  public.bags, public.moves, public.lexicon_words, public.join_attempts
  to service_role;
grant usage, select on sequence public.moves_id_seq, public.join_attempts_id_seq to service_role;

-- ---------------------------------------------------------------------------
-- Function grants
-- ---------------------------------------------------------------------------

revoke all on function public.normalise_display_name(text) from public, anon, authenticated;
revoke all on function public.resolve_display_name(uuid, text) from public, anon, authenticated;
revoke all on function public.request_network_key() from public, anon, authenticated;
revoke all on function public.generate_invite_code() from public, anon, authenticated;
revoke all on function public.game_state_json(uuid) from public, anon, authenticated;
revoke all on function public.start_game_locked(uuid) from public, anon, authenticated;
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
revoke all on function public.handle_auth_user_updated() from public, anon, authenticated;

revoke all on function public.is_game_player(uuid) from public, anon;
grant execute on function public.is_game_player(uuid) to authenticated, service_role;

revoke all on function public.create_game(smallint, text, text, text) from public, anon, authenticated;
grant execute on function public.create_game(smallint, text, text, text) to authenticated, service_role;

revoke all on function public.join_game(text, text) from public, anon, authenticated;
grant execute on function public.join_game(text, text) to authenticated, service_role;

revoke all on function public.start_game(uuid) from public, anon, authenticated;
grant execute on function public.start_game(uuid) to authenticated, service_role;

revoke all on function public.set_display_name(text) from public, anon, authenticated;
grant execute on function public.set_display_name(text) to authenticated, service_role;
