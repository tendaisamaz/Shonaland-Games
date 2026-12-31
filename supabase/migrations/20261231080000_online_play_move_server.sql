-- Online play Phase 2: real dealing, server-only tileset data and the commit_move function.
-- Local Postgres first. Nothing here is applied to the hosted project without a plain description and an OK.
--
-- How a move is saved:
--   1. The submit-move Edge Function checks the caller's login, loads the game snapshot with the service
--      role, and validates + scores the move in TypeScript with packages/core and packages/engine.
--   2. It then calls commit_move below with the service role. commit_move locks the game row, checks the
--      move id BEFORE the turn number, rechecks status / turn / seat / rack ownership, and writes the
--      new board, racks, bag, scores, turn and move row in one transaction.
--   3. Only the server (service role) can execute commit_move. The app cannot call it directly.

-- ---------------------------------------------------------------------------
-- Extra game state for the move server
-- ---------------------------------------------------------------------------

alter table public.games
  add column scoreless_turns integer not null default 0 check (scoreless_turns >= 0),
  add column rng_state bigint not null default 0 check (rng_state between 0 and 4294967295),
  add column endgame jsonb;

-- Tile sets for server-side dealing and endgame rack values. Server only.
create table public.tilesets (
  version text primary key,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  created_at timestamptz not null default now()
);

alter table public.tilesets enable row level security;
revoke all on table public.tilesets from public, anon, authenticated;
grant select on table public.tilesets to service_role;

-- Public game state returned to players. Hidden values (bag, racks, rng_state, seed) are never included.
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
      'scoreless_turns', g.scoreless_turns,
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

insert into public.tilesets (version, data)
values ('0.2.0-draft', $tileset${"version":"0.2.0-draft","alphabet":["a","b","bh","bv","ch","d","dh","dy","dz","dzv","e","f","g","h","i","j","k","m","mb","mh","n","n'","nd","ng","nh","nj","ny","nz","nzv","o","p","pf","r","rw","s","sh","sv","t","ts","tsv","ty","u","v","vh","w","y","z","zh","zv"],"counts":{"a":12,"b":1,"bh":1,"bv":1,"ch":1,"d":1,"dh":1,"dy":1,"dz":1,"dzv":1,"e":8,"f":1,"g":1,"h":1,"i":10,"j":1,"k":3,"m":2,"mb":1,"mh":1,"n":2,"n'":1,"nd":1,"ng":1,"nh":1,"nj":1,"ny":1,"nz":1,"nzv":1,"o":7,"p":1,"pf":1,"r":3,"rw":1,"s":2,"sh":1,"sv":1,"t":2,"ts":1,"tsv":1,"ty":1,"u":8,"v":1,"vh":1,"w":2,"y":1,"z":1,"zh":1,"zv":1},"points":{"a":1,"b":3,"bh":4,"bv":4,"ch":3,"d":3,"dh":6,"dy":6,"dz":3,"dzv":6,"e":1,"f":4,"g":3,"h":3,"i":1,"j":6,"k":1,"m":2,"mb":3,"mh":6,"n":2,"n'":8,"nd":3,"ng":3,"nh":4,"nj":6,"ny":4,"nz":4,"nzv":6,"o":1,"p":2,"pf":6,"r":1,"rw":4,"s":2,"sh":4,"sv":6,"t":2,"ts":4,"tsv":6,"ty":6,"u":1,"v":2,"vh":6,"w":2,"y":2,"z":4,"zh":6,"zv":3},"blankCount":2,"unitTiles":98,"totalTiles":100,"vowelShare":0.45,"vowelsPerRack":3.15,"tokenCounts":{"a":49543861,"b":2451100,"bh":430752,"bv":482349,"ch":3410033,"d":1559976,"dh":296610,"dy":111466,"dz":3236447,"dzv":20062,"e":19163904,"f":975733,"g":2141774,"h":1751434,"i":29802465,"j":264025,"k":19296243,"m":11265661,"mb":1841481,"mh":310636,"n":12356095,"n'":16499,"nd":2842830,"ng":3277645,"nh":1027310,"nj":219451,"ny":1533062,"nz":774349,"nzv":213886,"o":16216954,"p":3529845,"pf":270274,"r":14076398,"rw":1028673,"s":6115297,"sh":1390037,"sv":225626,"t":7582698,"ts":558968,"tsv":192861,"ty":61087,"u":23620107,"v":5147738,"vh":217445,"w":6670634,"y":5599351,"z":1366333,"zh":149184,"zv":3469871}}$tileset$::jsonb)
on conflict (version) do update set data = excluded.data;

-- ---------------------------------------------------------------------------
-- Dealing: replace the Phase 1 empty bag / racks with a real shuffled bag and 7 tiles per seat.
-- The random seed is kept on the bag row; the engine random state is on the game row.
-- ---------------------------------------------------------------------------

create or replace function public.start_game_locked(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.games%rowtype;
  v_tileset jsonb;
  v_deck jsonb := '[]'::jsonb;
  v_remaining jsonb;
  v_tile jsonb;
  v_rack jsonb;
  v_unit text;
  v_count integer;
  v_blank integer;
  v_i integer;
  v_player record;
begin
  update public.games
     set status = 'active',
         turn_number = 1,
         current_seat = 1,
         started_at = now(),
         last_move_at = now(),
         scoreless_turns = 0,
         rng_state = floor(random() * 4294967296)::bigint
   where id = p_game_id
     and status = 'lobby'
   returning * into v_game;

  if not found then
    raise exception 'game is not in lobby' using errcode = 'P0001';
  end if;

  select data into v_tileset
  from public.tilesets
  where version = v_game.tileset_version;
  if not found then
    raise exception 'TILESET_NOT_FOUND' using errcode = 'P0001';
  end if;

  -- Build the full bag: one tile for each unit count, then the blanks.
  for v_unit, v_count in
    select key, value::integer from jsonb_each_text(v_tileset->'counts')
  loop
    for v_i in 1..v_count loop
      v_deck := v_deck || jsonb_build_array(
        jsonb_build_object('id', v_unit || '#' || v_i, 'token', v_unit, 'isBlank', false)
      );
    end loop;
  end loop;

  v_blank := coalesce((v_tileset->>'blankCount')::integer, 0);
  for v_i in 1..v_blank loop
    v_deck := v_deck || jsonb_build_array(
      jsonb_build_object('id', 'blank#' || v_i, 'token', null, 'isBlank', true)
    );
  end loop;

  select coalesce(jsonb_agg(tile order by random()), '[]'::jsonb)
  into v_remaining
  from jsonb_array_elements(v_deck) as tile;

  insert into public.bags (game_id, tiles, seed)
  values (p_game_id, '[]'::jsonb, gen_random_uuid()::text)
  on conflict (game_id) do update
    set tiles = '[]'::jsonb,
        seed = excluded.seed;

  insert into public.racks (game_id, user_id, tiles)
  select p_game_id, p.user_id, '[]'::jsonb
  from public.game_players p
  where p.game_id = p_game_id
  on conflict (game_id, user_id) do nothing;

  -- Deal 7 tiles to each joined player in seat order, popping from the end of the deck.
  for v_player in
    select p.user_id
    from public.game_players p
    where p.game_id = p_game_id
    order by p.seat
  loop
    v_rack := '[]'::jsonb;
    for v_i in 1..7 loop
      exit when jsonb_array_length(v_remaining) = 0;
      v_tile := v_remaining -> (jsonb_array_length(v_remaining) - 1);
      v_rack := v_rack || jsonb_build_array(v_tile);
      v_remaining := v_remaining - (jsonb_array_length(v_remaining) - 1);
    end loop;
    update public.racks
       set tiles = v_rack,
           updated_at = now()
     where game_id = p_game_id
       and user_id = v_player.user_id;
  end loop;

  update public.bags set tiles = v_remaining where game_id = p_game_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- commit_move: the only write path for an online move. Service role only.
-- Returns {"ok": true, ...} or {"ok": false, "error": "CODE"}.
-- ---------------------------------------------------------------------------

create or replace function public.commit_move(
  p_game_id uuid,
  p_user_id uuid,
  p_move_id uuid,
  p_expected_turn integer,
  p_move jsonb,
  p_result jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.games%rowtype;
  v_existing public.moves%rowtype;
  v_seat smallint;
  v_rack jsonb;
  v_move_type text;
  v_placements jsonb;
  v_words jsonb;
  v_score integer := 0;
  v_exchange_count smallint;
  v_used text[];
  v_board jsonb;
  v_my_rack jsonb;
  v_bag jsonb;
  v_scores jsonb;
  v_endgame jsonb;
  v_next_turn integer;
  v_next_seat smallint;
  v_scoreless integer;
  v_rng bigint;
  v_status text;
  v_player_count integer;
  v_entry jsonb;
begin
  if p_game_id is null or p_user_id is null or p_move_id is null
     or p_expected_turn is null or p_expected_turn < 1
     or p_move is null or jsonb_typeof(p_move) <> 'object'
     or p_result is null or jsonb_typeof(p_result) <> 'object' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_REQUEST');
  end if;

  -- Lock the game row first. Everything below runs on one committed state.
  select * into v_game
  from public.games g
  where g.id = p_game_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'GAME_NOT_FOUND');
  end if;

  -- 1) Move id first: a retry of a saved move returns the saved success, even when the turn has moved on.
  select * into v_existing
  from public.moves m
  where m.game_id = p_game_id
    and m.move_id = p_move_id;

  if found then
    if v_existing.user_id is distinct from p_user_id then
      return jsonb_build_object('ok', false, 'error', 'MOVE_ID_CONFLICT');
    end if;

    select p.seat into v_seat
    from public.game_players p
    where p.game_id = p_game_id
      and p.user_id = p_user_id;
    select r.tiles into v_rack
    from public.racks r
    where r.game_id = p_game_id
      and r.user_id = p_user_id;

    return jsonb_build_object(
      'ok', true,
      'duplicate', true,
      'move', jsonb_build_object(
        'move_id', v_existing.move_id,
        'turn_number', v_existing.turn_number,
        'type', v_existing.type,
        'score', v_existing.score,
        'words', v_existing.words,
        'exchange_count', v_existing.exchange_count,
        'placements', v_existing.placements
      )
    )
    || public.game_state_json(p_game_id)
    || jsonb_build_object('my_rack', coalesce(v_rack, '[]'::jsonb), 'my_seat', v_seat);
  end if;

  -- 2) Recheck status, turn and seat while holding the lock.
  if v_game.status <> 'active' then
    return jsonb_build_object('ok', false, 'error', 'GAME_NOT_ACTIVE');
  end if;
  if v_game.turn_number <> p_expected_turn then
    return jsonb_build_object('ok', false, 'error', 'TURN_CONFLICT');
  end if;

  select p.seat into v_seat
  from public.game_players p
  where p.game_id = p_game_id
    and p.user_id = p_user_id;
  if v_seat is null then
    return jsonb_build_object('ok', false, 'error', 'NOT_A_PLAYER');
  end if;
  if v_game.current_seat is distinct from v_seat then
    return jsonb_build_object('ok', false, 'error', 'NOT_YOUR_TURN');
  end if;

  -- 3) Move payload shape and rack ownership.
  v_move_type := p_move->>'type';
  if v_move_type is null or v_move_type not in ('play', 'pass', 'exchange') then
    return jsonb_build_object('ok', false, 'error', 'INVALID_MOVE');
  end if;

  select r.tiles into v_rack
  from public.racks r
  where r.game_id = p_game_id
    and r.user_id = p_user_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'RACK_NOT_FOUND');
  end if;

  if v_move_type = 'play' then
    v_placements := p_move->'placements';
    v_words := p_move->'words';
    if v_placements is null or jsonb_typeof(v_placements) <> 'array'
       or jsonb_array_length(v_placements) < 1 or jsonb_array_length(v_placements) > 7
       or v_words is null or jsonb_typeof(v_words) <> 'array' then
      return jsonb_build_object('ok', false, 'error', 'INVALID_MOVE');
    end if;
    if p_move->'score' is null or jsonb_typeof(p_move->'score') <> 'number'
       or (p_move->>'score') !~ '^[0-9]{1,5}$' then
      return jsonb_build_object('ok', false, 'error', 'INVALID_MOVE');
    end if;
    v_score := (p_move->>'score')::integer;
    if exists (
      select 1 from jsonb_array_elements(v_placements) e
      where e->>'tileId' is null or char_length(e->>'tileId') < 1
    ) then
      return jsonb_build_object('ok', false, 'error', 'INVALID_MOVE');
    end if;
    select array_agg(e->>'tileId') into v_used
    from jsonb_array_elements(v_placements) e;
  elsif v_move_type = 'exchange' then
    if p_move->'exchange_count' is null or (p_move->>'exchange_count') !~ '^[1-7]$' then
      return jsonb_build_object('ok', false, 'error', 'INVALID_MOVE');
    end if;
    v_exchange_count := (p_move->>'exchange_count')::smallint;
    -- used_tile_ids is used only for the rack check and is never written to the moves table.
    if p_move->'used_tile_ids' is null or jsonb_typeof(p_move->'used_tile_ids') <> 'array'
       or jsonb_array_length(p_move->'used_tile_ids') <> v_exchange_count then
      return jsonb_build_object('ok', false, 'error', 'INVALID_MOVE');
    end if;
    select array_agg(e) into v_used
    from jsonb_array_elements_text(p_move->'used_tile_ids') e;
    if exists (
      select 1 from jsonb_array_elements_text(p_move->'used_tile_ids') e
      where char_length(e) < 1 or char_length(e) > 32
    ) then
      return jsonb_build_object('ok', false, 'error', 'INVALID_MOVE');
    end if;
  else
    v_score := 0;
  end if;

  if v_move_type in ('play', 'exchange') then
    if v_used is null or array_length(v_used, 1) is null then
      return jsonb_build_object('ok', false, 'error', 'INVALID_MOVE');
    end if;
    if (select count(distinct t) from unnest(v_used) as u(t)) <> array_length(v_used, 1) then
      return jsonb_build_object('ok', false, 'error', 'INVALID_MOVE');
    end if;
    if exists (
      select 1
      from unnest(v_used) as u(tid)
      where not exists (
        select 1
        from jsonb_array_elements(v_rack) e
        where e->>'id' = u.tid
      )
    ) then
      return jsonb_build_object('ok', false, 'error', 'TILE_NOT_IN_RACK');
    end if;
  end if;

  -- 4) Result payload shape. Everything is checked before the first write.
  v_board := p_result->'board';
  v_my_rack := p_result->'my_rack';
  v_bag := p_result->'bag';
  v_scores := p_result->'scores';
  if v_board is null or jsonb_typeof(v_board) <> 'array'
     or v_my_rack is null or jsonb_typeof(v_my_rack) <> 'array'
     or v_bag is null or jsonb_typeof(v_bag) <> 'array'
     or v_scores is null or jsonb_typeof(v_scores) <> 'array' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_MOVE');
  end if;

  if p_result->'next_turn' is null or (p_result->>'next_turn') !~ '^[0-9]{1,9}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_MOVE');
  end if;
  v_next_turn := (p_result->>'next_turn')::integer;
  if v_next_turn < p_expected_turn + 1 then
    return jsonb_build_object('ok', false, 'error', 'INVALID_MOVE');
  end if;

  if p_result->'next_seat' is null or (p_result->>'next_seat') !~ '^[1-4]$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_MOVE');
  end if;
  v_next_seat := (p_result->>'next_seat')::smallint;
  if not exists (
    select 1 from public.game_players p
    where p.game_id = p_game_id and p.seat = v_next_seat
  ) then
    return jsonb_build_object('ok', false, 'error', 'INVALID_MOVE');
  end if;

  if p_result->'scoreless_turns' is null or (p_result->>'scoreless_turns') !~ '^[0-9]{1,4}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_MOVE');
  end if;
  v_scoreless := (p_result->>'scoreless_turns')::integer;

  if p_result->'rng_state' is null or (p_result->>'rng_state') !~ '^[0-9]{1,10}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_MOVE');
  end if;
  v_rng := (p_result->>'rng_state')::bigint;
  if v_rng < 0 or v_rng > 4294967295 then
    return jsonb_build_object('ok', false, 'error', 'INVALID_MOVE');
  end if;

  v_status := p_result->>'status';
  if v_status is null or v_status not in ('active', 'finished') then
    return jsonb_build_object('ok', false, 'error', 'INVALID_MOVE');
  end if;

  if v_status = 'finished' then
    if p_result->>'finished_reason' is distinct from 'completed' then
      return jsonb_build_object('ok', false, 'error', 'INVALID_MOVE');
    end if;
    if p_result->'endgame' is null or jsonb_typeof(p_result->'endgame') <> 'object' then
      return jsonb_build_object('ok', false, 'error', 'INVALID_MOVE');
    end if;
    v_endgame := p_result->'endgame';
  else
    if coalesce(p_result->>'finished_reason', '') <> '' then
      return jsonb_build_object('ok', false, 'error', 'INVALID_MOVE');
    end if;
    v_endgame := null;
  end if;

  select count(*) into v_player_count
  from public.game_players p
  where p.game_id = p_game_id;

  if jsonb_array_length(v_scores) <> v_player_count then
    return jsonb_build_object('ok', false, 'error', 'INVALID_MOVE');
  end if;

  for v_entry in select value from jsonb_array_elements(v_scores) loop
    if jsonb_typeof(v_entry) <> 'object'
       or v_entry->>'seat' is null or (v_entry->>'seat') !~ '^[1-4]$'
       or v_entry->>'score' is null or (v_entry->>'score') !~ '^-?[0-9]{1,7}$' then
      return jsonb_build_object('ok', false, 'error', 'INVALID_MOVE');
    end if;
    if not exists (
      select 1 from public.game_players p
      where p.game_id = p_game_id and p.seat = (v_entry->>'seat')::smallint
    ) then
      return jsonb_build_object('ok', false, 'error', 'INVALID_MOVE');
    end if;
  end loop;

  if (select count(distinct e->>'seat') from jsonb_array_elements(v_scores) e) <> v_player_count then
    return jsonb_build_object('ok', false, 'error', 'INVALID_MOVE');
  end if;

  -- 5) All checks passed. Write the move in one transaction.
  update public.racks
     set tiles = v_my_rack,
         updated_at = now()
   where game_id = p_game_id
     and user_id = p_user_id;

  update public.bags
     set tiles = v_bag
   where game_id = p_game_id;
  if not found then
    raise exception 'game bag missing' using errcode = 'P0001';
  end if;

  for v_entry in select value from jsonb_array_elements(v_scores) loop
    update public.game_players p
       set score = (v_entry->>'score')::integer
     where p.game_id = p_game_id
       and p.seat = (v_entry->>'seat')::smallint;
  end loop;

  update public.games g
     set board = v_board,
         turn_number = v_next_turn,
         current_seat = v_next_seat,
         scoreless_turns = v_scoreless,
         rng_state = v_rng,
         status = v_status,
         finished_at = case when v_status = 'finished' then now() else g.finished_at end,
         finished_reason = case when v_status = 'finished' then 'completed' else g.finished_reason end,
         endgame = v_endgame,
         last_move_at = now()
   where g.id = p_game_id;

  insert into public.moves (game_id, move_id, turn_number, user_id, type, placements, words, score, exchange_count)
  values (
    p_game_id,
    p_move_id,
    p_expected_turn,
    p_user_id,
    v_move_type,
    case when v_move_type = 'play' then v_placements else null end,
    case when v_move_type = 'play' then v_words else null end,
    v_score,
    case when v_move_type = 'exchange' then v_exchange_count else null end
  );

  return jsonb_build_object('ok', true)
    || public.game_state_json(p_game_id)
    || jsonb_build_object(
      'my_rack', v_my_rack,
      'my_seat', v_seat,
      'move', jsonb_build_object(
        'move_id', p_move_id,
        'turn_number', p_expected_turn,
        'type', v_move_type,
        'score', v_score,
        'placements', case when v_move_type = 'play' then v_placements else null end,
        'words', case when v_move_type = 'play' then v_words else null end,
        'exchange_count', case when v_move_type = 'exchange' then v_exchange_count else null end
      )
    );
end;
$$;

-- The start helper is internal. Keep it out of the app.
revoke all on function public.start_game_locked(uuid) from public, anon, authenticated;

-- Only the server may commit a move.
revoke all on function public.commit_move(uuid, uuid, uuid, integer, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.commit_move(uuid, uuid, uuid, integer, jsonb, jsonb) to service_role;
