-- Online play Phase 4: lobby preview and host cancel.
-- Local Postgres first. Nothing here is applied to the hosted project without a plain description and an OK.
--
-- preview_game looks up a lobby by invite code without taking a seat, so the Join screen can show the host,
-- the filled seats and that boosts are off before the player joins. It uses the same per-account and
-- per-network failed-try limits as join_game and logs failed code tries in join_attempts.
-- cancel_game lets the host close a lobby before the game starts.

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
      'tileset_version', v_game.tileset_version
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

-- Host closes a lobby. A started, finished or expired game cannot be cancelled here.
create or replace function public.cancel_game(p_game_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_game public.games%rowtype;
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

  if v_game.status = 'cancelled' then
    return jsonb_build_object('ok', true);
  end if;

  if v_game.status = 'expired' or (v_game.status = 'lobby' and v_game.invite_expires_at <= now()) then
    update public.games
       set status = 'expired',
           finished_at = coalesce(finished_at, now()),
           finished_reason = 'expired'
     where id = v_game.id
       and status = 'lobby';
    return jsonb_build_object('ok', false, 'error', 'INVITE_EXPIRED');
  end if;

  if v_game.status <> 'lobby' then
    return jsonb_build_object('ok', false, 'error', 'GAME_STARTED');
  end if;

  update public.games
     set status = 'cancelled',
         finished_at = now(),
         finished_reason = 'cancelled'
   where id = p_game_id;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.preview_game(text) from public, anon, authenticated;
grant execute on function public.preview_game(text) to authenticated, service_role;

revoke all on function public.cancel_game(uuid) from public, anon, authenticated;
grant execute on function public.cancel_game(uuid) to authenticated, service_role;
