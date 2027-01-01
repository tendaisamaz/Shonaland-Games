-- Online play: Boosts in online games, on by default, host can turn them off.
-- Local Postgres first. Nothing here is applied to the hosted project without a plain description and an OK.
--
-- Adds games.show_boosts (boolean, not null, default true). Old games and old clients read as on.
-- create_game takes p_show_boosts (default true) and saves it once at create time.
-- game_state_json and preview_game return show_boosts, so the lobby and the join preview show it.
-- game_state_json also returns boost_uses (who used which boost), so every player sees the same caps.
--
-- use_online_boost lets the current player use one boost without ending the turn:
--   HINT, SHOW_WHERE, QUICK_WORD: record the use only (the app shows the hint from its own rack).
--   SWAP_TILE: draw one bag tile, put it in the caller's rack, and put the old tile into the bag.
--   WORD_SPY: reveal up to 3 random tiles from the next active opponent's rack to the caller only.
-- The revealed tiles live in the server-only table game_spy_reveals and are only returned to the
-- player who owns the reveal, for the current turn. A new turn ignores the old reveal.
-- Caps match ECONOMY.boostCaps in packages/engine/src/economy.ts.

alter table public.games
  add column if not exists show_boosts boolean not null default true;

alter table public.games
  add column if not exists boost_uses jsonb not null default '[]'::jsonb;

-- One row per boost request id, so a retry of the same request does not use a boost twice.
create table if not exists public.boost_requests (
  game_id uuid not null references public.games(id) on delete cascade,
  request_id uuid not null,
  user_id uuid not null,
  boost text not null,
  tile_id text,
  created_at timestamptz not null default now(),
  primary key (game_id, request_id)
);

-- Word Spy reveals. Server only: never readable by the app directly, so no other player can see them.
create table if not exists public.game_spy_reveals (
  game_id uuid not null references public.games(id) on delete cascade,
  user_id uuid not null,
  target_user_id uuid,
  turn_number integer not null,
  tiles jsonb not null default '[]'::jsonb check (jsonb_typeof(tiles) = 'array'),
  created_at timestamptz not null default now(),
  primary key (game_id, user_id)
);

alter table public.boost_requests enable row level security;
alter table public.game_spy_reveals enable row level security;

revoke all on table public.boost_requests, public.game_spy_reveals from public, anon, authenticated;
grant all on table public.boost_requests, public.game_spy_reveals to service_role;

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
      'show_validity', g.show_validity,
      'show_boosts', g.show_boosts,
      'boost_uses', coalesce(g.boost_uses, '[]'::jsonb),
      'board', g.board,
      'scoreless_turns', g.scoreless_turns,
      'bag_count', coalesce(
        (select jsonb_array_length(b.tiles) from public.bags b where b.game_id = g.id),
        0
      ),
      'created_at', g.created_at,
      'started_at', g.started_at,
      'last_move_at', g.last_move_at,
      'finished_at', g.finished_at,
      'finished_reason', g.finished_reason,
      'endgame', g.endgame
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

-- Loads one game for a player in it: public state plus that player's rack, seat and own spy reveal.
create or replace function public.get_online_game(p_game_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_seat smallint;
  v_rack jsonb;
  v_state jsonb;
  v_reveal jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'NOT_SIGNED_IN');
  end if;
  if p_game_id is null then
    return jsonb_build_object('ok', false, 'error', 'GAME_NOT_FOUND');
  end if;

  select p.seat into v_seat
  from public.game_players p
  where p.game_id = p_game_id
    and p.user_id = v_uid;
  if v_seat is null then
    -- Same answer for a missing game and for a game the caller is not in.
    return jsonb_build_object('ok', false, 'error', 'NOT_A_PLAYER');
  end if;

  v_state := public.game_state_json(p_game_id);
  if v_state is null then
    return jsonb_build_object('ok', false, 'error', 'GAME_NOT_FOUND');
  end if;

  select r.tiles into v_rack
  from public.racks r
  where r.game_id = p_game_id
    and r.user_id = v_uid;

  -- The reveal is only for the player who used Word Spy, and only for the current turn.
  select jsonb_build_object('tiles', s.tiles, 'target_user_id', s.target_user_id, 'turn_number', s.turn_number)
    into v_reveal
  from public.game_spy_reveals s
  where s.game_id = p_game_id
    and s.user_id = v_uid
    and s.turn_number = coalesce((v_state->'game'->>'turn_number')::integer, -1);

  return jsonb_build_object('ok', true) || v_state
    || jsonb_build_object(
      'my_rack', coalesce(v_rack, '[]'::jsonb),
      'my_seat', v_seat,
      'spy_reveal', coalesce(v_reveal, 'null'::jsonb)
    );
end;
$$;

create or replace function public.preview_game(p_code text)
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

  if not found then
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
  end if;

  return jsonb_build_object(
    'ok', true,
    'joined', v_existing.user_id is not null,
    'game', jsonb_build_object(
      'id', v_game.id,
      'status', v_game.status,
      'seat_count', v_game.seat_count,
      'invite_code', v_game.invite_code,
      'invite_expires_at', v_game.invite_expires_at,
      'lexicon_version', v_game.lexicon_version,
      'tileset_version', v_game.tileset_version,
      'show_validity', v_game.show_validity,
      'show_boosts', v_game.show_boosts
    ),
    'players', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'seat', p.seat,
            'display_name', p.display_name,
            'is_host', p.user_id = v_game.host_id
          )
          order by p.seat
        )
        from public.game_players p
        where p.game_id = v_game.id
      ),
      '[]'::jsonb
    )
  );
end;
$$;

-- The old five-argument create_game is replaced by one with an optional boosts setting.
drop function if exists public.create_game(smallint, text, text, text, boolean);

create or replace function public.create_game(
  p_seats smallint,
  p_lexicon_version text,
  p_tileset_version text,
  p_display_name text default null,
  p_show_validity boolean default true,
  p_show_boosts boolean default true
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
        host_id, seat_count, invite_code, invite_expires_at, lexicon_version, tileset_version,
        show_validity, show_boosts
      )
      values (
        v_uid, p_seats, v_code, now() + interval '72 hours',
        btrim(p_lexicon_version), btrim(p_tileset_version),
        coalesce(p_show_validity, true), coalesce(p_show_boosts, true)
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

-- Use one boost on your turn. Does not end the turn and does not touch the moves log.
create or replace function public.use_online_boost(
  p_game_id uuid,
  p_request_id uuid,
  p_boost text,
  p_tile_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_game public.games%rowtype;
  v_request public.boost_requests%rowtype;
  v_seat smallint;
  v_rack jsonb;
  v_new_rack jsonb;
  v_bag jsonb;
  v_bag_len integer;
  v_drawn jsonb;
  v_old jsonb;
  v_used integer;
  v_cap integer;
  v_opp_seat smallint;
  v_opp_user uuid;
  v_opp_rack jsonb;
  v_tiles jsonb;
  v_out_reveal jsonb := null;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'NOT_SIGNED_IN');
  end if;
  if p_game_id is null or p_request_id is null then
    return jsonb_build_object('ok', false, 'error', 'INVALID_REQUEST');
  end if;
  if p_boost is null or p_boost not in ('HINT', 'SHOW_WHERE', 'QUICK_WORD', 'WORD_SPY', 'SWAP_TILE') then
    return jsonb_build_object('ok', false, 'error', 'BOOST_UNKNOWN');
  end if;

  -- Lock the game row. Boosts and moves run one at a time on the same game.
  select * into v_game
  from public.games g
  where g.id = p_game_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'GAME_NOT_FOUND');
  end if;

  -- A retry of the same request id returns the current state and does not use the boost twice.
  select * into v_request
  from public.boost_requests b
  where b.game_id = p_game_id
    and b.request_id = p_request_id;

  if found then
    if v_request.user_id is distinct from v_uid then
      return jsonb_build_object('ok', false, 'error', 'MOVE_ID_CONFLICT');
    end if;
    select p.seat into v_seat
    from public.game_players p
    where p.game_id = p_game_id
      and p.user_id = v_uid;
    select r.tiles into v_rack
    from public.racks r
    where r.game_id = p_game_id
      and r.user_id = v_uid;
    return jsonb_build_object('ok', true, 'duplicate', true)
      || public.game_state_json(p_game_id)
      || jsonb_build_object(
        'my_rack', coalesce(v_rack, '[]'::jsonb),
        'my_seat', v_seat,
        'spy_reveal', (
          select jsonb_build_object('tiles', s.tiles, 'target_user_id', s.target_user_id, 'turn_number', s.turn_number)
          from public.game_spy_reveals s
          where s.game_id = p_game_id
            and s.user_id = v_uid
            and s.turn_number = v_game.turn_number
        )
      );
  end if;

  if v_game.status <> 'active' then
    return jsonb_build_object('ok', false, 'error', 'GAME_NOT_ACTIVE');
  end if;
  if v_game.show_boosts is not true then
    return jsonb_build_object('ok', false, 'error', 'BOOSTS_OFF');
  end if;

  select p.seat into v_seat
  from public.game_players p
  where p.game_id = p_game_id
    and p.user_id = v_uid;
  if v_seat is null then
    return jsonb_build_object('ok', false, 'error', 'NOT_A_PLAYER');
  end if;
  if exists (
    select 1 from public.game_players p
    where p.game_id = p_game_id and p.seat = v_seat and p.forfeited_at is not null
  ) then
    return jsonb_build_object('ok', false, 'error', 'FORFEITED');
  end if;
  if v_game.current_seat is distinct from v_seat then
    return jsonb_build_object('ok', false, 'error', 'NOT_YOUR_TURN');
  end if;

  -- Caps match ECONOMY.boostCaps: Hint and Show where share 3; Quick Word 1; Word Spy 1; Swap a Tile 2.
  v_cap := case p_boost
    when 'HINT' then 3
    when 'SHOW_WHERE' then 3
    when 'QUICK_WORD' then 1
    when 'WORD_SPY' then 1
    when 'SWAP_TILE' then 2
  end;

  select count(*) into v_used
  from jsonb_array_elements(coalesce(v_game.boost_uses, '[]'::jsonb)) as e(use)
  where e.use->>'user_id' = v_uid::text
    and case
      when p_boost in ('HINT', 'SHOW_WHERE') then e.use->>'boost' in ('HINT', 'SHOW_WHERE')
      else e.use->>'boost' = p_boost
    end;

  if v_used >= v_cap then
    return jsonb_build_object('ok', false, 'error', 'BOOST_CAP_REACHED');
  end if;

  if p_boost = 'SWAP_TILE' then
    if p_tile_id is null or char_length(p_tile_id) < 1 or char_length(p_tile_id) > 32 then
      return jsonb_build_object('ok', false, 'error', 'TILE_NOT_IN_RACK');
    end if;
    select r.tiles into v_rack
    from public.racks r
    where r.game_id = p_game_id
      and r.user_id = v_uid
    for update;
    if not found then
      return jsonb_build_object('ok', false, 'error', 'RACK_NOT_FOUND');
    end if;
    select e.tile into v_old
    from jsonb_array_elements(v_rack) as e(tile)
    where e.tile->>'id' = p_tile_id
    limit 1;
    if v_old is null then
      return jsonb_build_object('ok', false, 'error', 'TILE_NOT_IN_RACK');
    end if;

    select b.tiles into v_bag
    from public.bags b
    where b.game_id = p_game_id
    for update;
    if v_bag is null or jsonb_array_length(v_bag) < 1 then
      return jsonb_build_object('ok', false, 'error', 'BAG_EMPTY');
    end if;

    -- Draw from the end of the bag, same as the engine. The returned tile goes to the front,
    -- so it cannot come straight back.
    v_bag_len := jsonb_array_length(v_bag);
    v_drawn := v_bag -> (v_bag_len - 1);
    v_bag := v_bag - (v_bag_len - 1);
    v_bag := jsonb_build_array(v_old) || v_bag;

    select coalesce(
      jsonb_agg(case when e.tile->>'id' = p_tile_id then v_drawn else e.tile end order by e.ord),
      '[]'::jsonb
    )
      into v_new_rack
    from jsonb_array_elements(v_rack) with ordinality as e(tile, ord);

    update public.racks r
       set tiles = v_new_rack,
           updated_at = now()
     where r.game_id = p_game_id
       and r.user_id = v_uid;

    update public.bags b
       set tiles = v_bag
     where b.game_id = p_game_id;
  elsif p_boost = 'WORD_SPY' then
    select p.seat, p.user_id, r.tiles
      into v_opp_seat, v_opp_user, v_opp_rack
    from public.game_players p
    join public.racks r on r.game_id = p.game_id and r.user_id = p.user_id
    where p.game_id = p_game_id
      and p.user_id is not null
      and p.forfeited_at is null
      and p.seat <> v_seat
    order by p.seat
    limit 1;

    if not found or v_opp_rack is null or jsonb_array_length(v_opp_rack) = 0 then
      return jsonb_build_object('ok', false, 'error', 'NO_OPPONENT_RACK');
    end if;

    select coalesce(jsonb_agg(q.tile), '[]'::jsonb)
      into v_tiles
    from (
      select t.tile
      from jsonb_array_elements(v_opp_rack) as t(tile)
      order by random()
      limit 3
    ) q;

    insert into public.game_spy_reveals (game_id, user_id, target_user_id, turn_number, tiles)
    values (p_game_id, v_uid, v_opp_user, v_game.turn_number, v_tiles)
    on conflict (game_id, user_id) do update
      set target_user_id = excluded.target_user_id,
          turn_number = excluded.turn_number,
          tiles = excluded.tiles,
          created_at = now();

    v_out_reveal := jsonb_build_object(
      'tiles', v_tiles,
      'target_user_id', v_opp_user,
      'turn_number', v_game.turn_number
    );
  end if;

  update public.games g
     set boost_uses = coalesce(g.boost_uses, '[]'::jsonb)
       || jsonb_build_array(jsonb_build_object(
            'user_id', v_uid,
            'boost', p_boost,
            'turn_number', v_game.turn_number
          ))
   where g.id = p_game_id;

  insert into public.boost_requests (game_id, request_id, user_id, boost, tile_id)
  values (p_game_id, p_request_id, v_uid, p_boost, case when p_boost = 'SWAP_TILE' then p_tile_id else null end);

  select r.tiles into v_rack
  from public.racks r
  where r.game_id = p_game_id
    and r.user_id = v_uid;

  -- Keep an earlier Word Spy reveal for this turn visible while the player uses another boost.
  if v_out_reveal is null then
    select jsonb_build_object('tiles', s.tiles, 'target_user_id', s.target_user_id, 'turn_number', s.turn_number)
      into v_out_reveal
    from public.game_spy_reveals s
    where s.game_id = p_game_id
      and s.user_id = v_uid
      and s.turn_number = v_game.turn_number;
  end if;

  return jsonb_build_object('ok', true)
    || public.game_state_json(p_game_id)
    || jsonb_build_object(
      'my_rack', coalesce(v_rack, '[]'::jsonb),
      'my_seat', v_seat,
      'spy_reveal', coalesce(v_out_reveal, 'null'::jsonb)
    );
end;
$$;

revoke all on function public.preview_game(text) from public, anon, authenticated;
grant execute on function public.preview_game(text) to authenticated, service_role;

revoke all on function public.get_online_game(uuid) from public, anon, authenticated;
grant execute on function public.get_online_game(uuid) to authenticated, service_role;

revoke all on function public.create_game(smallint, text, text, text, boolean, boolean) from public, anon, authenticated;
grant execute on function public.create_game(smallint, text, text, text, boolean, boolean) to authenticated, service_role;

revoke all on function public.use_online_boost(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.use_online_boost(uuid, uuid, text, text) to authenticated, service_role;
