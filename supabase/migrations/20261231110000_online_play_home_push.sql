-- Online play Phase 5: push tokens and the signed-in player's game list for Home and Active Games.
-- Local Postgres first. Nothing here is applied to the hosted project without a plain description and an OK.
--
-- push_tokens holds one row per device token. The app registers and removes its own token through
-- two RPCs and can read only its own rows. The server (service role) reads all rows to send turn notices.
-- list_my_games returns the caller's lobby and active games with names, scores and turn order only.
-- It never returns racks, bag tiles, seed, rng_state or other players' user ids.

create table public.push_tokens (
  token text primary key check (char_length(token) between 10 and 200 and token = btrim(token)),
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now()
);

create index push_tokens_user_idx on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;

create policy push_tokens_select_own
  on public.push_tokens
  for select
  to authenticated
  using (user_id = auth.uid());

revoke all on table public.push_tokens from public, anon, authenticated;
grant select on table public.push_tokens to authenticated;
grant all on table public.push_tokens to service_role;

-- Registers the caller's Expo push token for their phone platform.
-- One device token belongs to one account at a time: a later sign-in on the same phone takes it over.
create or replace function public.register_push_token(p_token text, p_platform text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'NOT_SIGNED_IN');
  end if;
  if p_token is null
     or char_length(p_token) < 10
     or char_length(p_token) > 200
     or p_token <> btrim(p_token)
     or p_token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$' then
    return jsonb_build_object('ok', false, 'error', 'BAD_TOKEN');
  end if;
  if p_platform is null or p_platform not in ('ios', 'android') then
    return jsonb_build_object('ok', false, 'error', 'BAD_PLATFORM');
  end if;

  insert into public.push_tokens (token, user_id, platform, updated_at)
  values (p_token, v_uid, p_platform, now())
  on conflict (token) do update
    set user_id = excluded.user_id,
        platform = excluded.platform,
        updated_at = now();

  return jsonb_build_object('ok', true);
end;
$$;

-- Removes one of the caller's own device tokens (for example on sign-out).
create or replace function public.remove_push_token(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'NOT_SIGNED_IN');
  end if;
  if p_token is null or char_length(p_token) < 10 or char_length(p_token) > 200 then
    return jsonb_build_object('ok', false, 'error', 'BAD_TOKEN');
  end if;

  delete from public.push_tokens t
  where t.token = p_token
    and t.user_id = v_uid;

  return jsonb_build_object('ok', true);
end;
$$;

-- Lists the caller's open lobbies and active games, newest activity first.
-- Players see names and scores only. The invite code is shown for lobbies only.
create or replace function public.list_my_games()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when auth.uid() is null then jsonb_build_object('ok', false, 'error', 'NOT_SIGNED_IN')
    else jsonb_build_object(
      'ok', true,
      'games', coalesce(
        (
          select jsonb_agg(
            jsonb_build_object(
              'id', g.id,
              'status', g.status,
              'seat_count', g.seat_count,
              'turn_number', g.turn_number,
              'current_seat', g.current_seat,
              'my_seat', mine.seat,
              'my_turn', g.status = 'active' and g.current_seat = mine.seat,
              'invite_code', case when g.status = 'lobby' then g.invite_code else null end,
              'invite_expires_at', case when g.status = 'lobby' then g.invite_expires_at else null end,
              'last_move_at', g.last_move_at,
              'created_at', g.created_at,
              'players', coalesce(
                (
                  select jsonb_agg(
                    jsonb_build_object(
                      'seat', p.seat,
                      'display_name', p.display_name,
                      'score', p.score,
                      'forfeited_at', p.forfeited_at
                    )
                    order by p.seat
                  )
                  from public.game_players p
                  where p.game_id = g.id
                ),
                '[]'::jsonb
              )
            )
            order by (g.last_move_at is null), g.last_move_at desc, g.created_at desc
          )
          from public.game_players mine
          join public.games g on g.id = mine.game_id
          where mine.user_id = auth.uid()
            and g.status in ('lobby', 'active')
        ),
        '[]'::jsonb
      )
    )
  end
$$;

revoke all on function public.register_push_token(text, text) from public, anon, authenticated;
grant execute on function public.register_push_token(text, text) to authenticated, service_role;

revoke all on function public.remove_push_token(text) from public, anon, authenticated;
grant execute on function public.remove_push_token(text) to authenticated, service_role;

revoke all on function public.list_my_games() from public, anon, authenticated;
grant execute on function public.list_my_games() to authenticated, service_role;
