-- Online play Phase 3: app game-state read and bag count.
-- Local Postgres first. Nothing here is applied to the hosted project without a plain description and an OK.
--
-- game_state_json now also returns bag_count (a number, never the bag tiles). The app shows the count only.
-- get_online_game lets a signed-in player load one game with their own rack and seat in one call.
-- It never returns other racks, the bag tiles, rng_state or seed.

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

-- Loads one game for a player in it: public state plus that player's rack and seat.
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

  return jsonb_build_object('ok', true) || v_state
    || jsonb_build_object('my_rack', coalesce(v_rack, '[]'::jsonb), 'my_seat', v_seat);
end;
$$;

revoke all on function public.get_online_game(uuid) from public, anon, authenticated;
grant execute on function public.get_online_game(uuid) to authenticated, service_role;
