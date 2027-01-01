-- Online play: per-game "Show word validity before submitting" setting.
-- Local Postgres first. Nothing here is applied to the hosted project without a plain description and an OK.
--
-- Adds games.show_validity (boolean, not null, default true). Old rows and old clients read as on.
-- create_game takes p_show_validity (default true) and saves it once at create time.
-- game_state_json and preview_game return it, so the lobby and the join preview can show it.
-- No game function changes the value after create. Nothing is dropped or deleted.

alter table public.games
  add column if not exists show_validity boolean not null default true;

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
      'show_validity', v_game.show_validity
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

-- The old four-argument create_game is replaced by one with an optional fifth setting.
drop function if exists public.create_game(smallint, text, text, text);

create or replace function public.create_game(
  p_seats smallint,
  p_lexicon_version text,
  p_tileset_version text,
  p_display_name text default null,
  p_show_validity boolean default true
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
        host_id, seat_count, invite_code, invite_expires_at, lexicon_version, tileset_version, show_validity
      )
      values (
        v_uid, p_seats, v_code, now() + interval '72 hours',
        btrim(p_lexicon_version), btrim(p_tileset_version), coalesce(p_show_validity, true)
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

revoke all on function public.preview_game(text) from public, anon, authenticated;
grant execute on function public.preview_game(text) to authenticated, service_role;

revoke all on function public.create_game(smallint, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.create_game(smallint, text, text, text, boolean) to authenticated, service_role;
