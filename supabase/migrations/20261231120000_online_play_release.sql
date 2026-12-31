-- Online play Phase 6: account deletion, forfeit / expiry / cleanup jobs and the move submit limit.
-- Local Postgres first. Nothing here is applied to the hosted project without a plain description and an OK.
--
-- Account deletion:
--   delete_my_account() forfeits the caller's active games, cancels a lobby the caller hosts,
--   frees a lobby seat the caller holds, then removes the profile, racks, push tokens and login.
--   Seats in started and finished games stay with the name "Deleted player" and no user id.
--
-- Jobs (service role only; called by pg_cron when pg_cron is available):
--   expire_lobbies()   marks lobbies past their 72-hour invite time as expired.
--   process_forfeits() forfeits the player who did not move for 7 days and applies the forfeit rule.
--   cleanup_online()   deletes old ended games and stale guest accounts (30 days).
--
-- Move limit: claim_move_slot(user_id) allows 30 move requests per minute per account.

-- ---------------------------------------------------------------------------
-- Keep game seats when a login is deleted
-- ---------------------------------------------------------------------------

-- Racks referenced the old (game_id, user_id) key, so drop that link first.
-- Racks belong to a game now, so a seat can stay after its login is gone.
alter table public.racks drop constraint racks_game_id_user_id_fkey;

alter table public.game_players drop constraint game_players_pkey;
alter table public.game_players drop constraint game_players_game_id_seat_key;
alter table public.game_players alter column user_id drop not null;
alter table public.game_players
  add constraint game_players_pkey primary key (game_id, seat);
create unique index game_players_user_game_idx
  on public.game_players (game_id, user_id)
  where user_id is not null;

alter table public.game_players drop constraint game_players_user_id_fkey;
alter table public.game_players
  add constraint game_players_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete set null;

alter table public.racks
  add constraint racks_game_id_fkey
  foreign key (game_id) references public.games(id) on delete cascade;

-- ---------------------------------------------------------------------------
-- Move submit limit table (server only)
-- ---------------------------------------------------------------------------

create table public.move_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  attempted_at timestamptz not null default now()
);

create index move_attempts_user_idx on public.move_attempts (user_id, attempted_at desc);

alter table public.move_attempts enable row level security;
revoke all on table public.move_attempts from public, anon, authenticated;
grant all on table public.move_attempts to service_role;
grant usage, select on sequence public.move_attempts_id_seq to service_role;

-- ---------------------------------------------------------------------------
-- Internal helpers (not callable by the app)
-- ---------------------------------------------------------------------------

-- Forfeits one player in an active game and applies the forfeit rule.
-- 2-player game: the game ends at once and the other player wins.
-- 3-4 player game: the seat is marked forfeited, the rack goes back to the bag and turns skip
-- that seat. With one active player left, that player wins. With none left, the highest score wins.
create or replace function public.forfeit_player_locked(
  p_game_id uuid,
  p_user_id uuid,
  p_now timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.games%rowtype;
  v_seat smallint;
  v_rack jsonb;
  v_total integer;
  v_active integer;
  v_next_seat smallint;
  v_winners jsonb;
  v_endgame jsonb;
begin
  select * into v_game
  from public.games g
  where g.id = p_game_id
  for update;

  if not found or v_game.status <> 'active' then
    return;
  end if;

  select p.seat into v_seat
  from public.game_players p
  where p.game_id = p_game_id
    and p.user_id = p_user_id
    and p.forfeited_at is null;

  if v_seat is null then
    return;
  end if;

  update public.game_players
     set forfeited_at = p_now
   where game_id = p_game_id
     and seat = v_seat;

  -- The forfeited player's rack goes back to the bag. Their moves and score stay.
  select r.tiles into v_rack
  from public.racks r
  where r.game_id = p_game_id
    and r.user_id = p_user_id;

  if v_rack is not null and jsonb_array_length(v_rack) > 0 then
    update public.bags
       set tiles = tiles || v_rack
     where game_id = p_game_id;
  end if;

  delete from public.racks
   where game_id = p_game_id
     and user_id = p_user_id;

  select count(*) into v_total
  from public.game_players p
  where p.game_id = p_game_id;

  select count(*) into v_active
  from public.game_players p
  where p.game_id = p_game_id
    and p.forfeited_at is null;

  if v_total <= 2 or v_active <= 1 then
    if v_active = 1 then
      select coalesce(
        jsonb_agg(coalesce(p.user_id::text, 'deleted-seat-' || p.seat) order by p.seat),
        '[]'::jsonb
      )
      into v_winners
      from public.game_players p
      where p.game_id = p_game_id
        and p.forfeited_at is null;
    else
      select coalesce(
        jsonb_agg(coalesce(p.user_id::text, 'deleted-seat-' || p.seat) order by p.seat),
        '[]'::jsonb
      )
      into v_winners
      from public.game_players p
      where p.game_id = p_game_id
        and p.score = (
          select max(q.score)
          from public.game_players q
          where q.game_id = p_game_id
        );
    end if;

    select jsonb_build_object(
      'reason', 'FORFEIT',
      'endedByPlayerId', null,
      'breakdown', coalesce(
        jsonb_agg(
          jsonb_build_object(
            'playerId', coalesce(p.user_id::text, 'deleted-seat-' || p.seat),
            'name', p.display_name,
            'gameScore', p.score,
            'rackValue', 0,
            'rackBonus', 0,
            'finalScore', p.score
          )
          order by p.seat
        ),
        '[]'::jsonb
      ),
      'winnerIds', v_winners,
      'penaltiesApplied', false
    )
    into v_endgame
    from public.game_players p
    where p.game_id = p_game_id;

    update public.games
       set status = 'finished',
           finished_at = p_now,
           finished_reason = 'forfeit',
           endgame = v_endgame
     where id = p_game_id;
    return;
  end if;

  -- The game goes on. If the forfeited seat had the turn, pass it to the next active seat.
  if v_game.current_seat is not distinct from v_seat then
    select p.seat into v_next_seat
    from public.game_players p
    where p.game_id = p_game_id
      and p.forfeited_at is null
      and p.seat > v_seat
    order by p.seat
    limit 1;

    if v_next_seat is null then
      select min(p.seat) into v_next_seat
      from public.game_players p
      where p.game_id = p_game_id
        and p.forfeited_at is null;
    end if;

    update public.games
       set current_seat = v_next_seat,
           turn_number = turn_number + 1,
           last_move_at = p_now
     where id = p_game_id;
  end if;
end;
$$;

-- Removes one account: forfeits active games, handles lobbies, keeps game history without a login,
-- then deletes the profile, racks, push tokens and the auth login.
create or replace function public.delete_account_locked(
  p_user_id uuid,
  p_now timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entry record;
  v_game public.games%rowtype;
  v_deleted integer := 0;
begin
  if p_user_id is null then
    return false;
  end if;

  for v_entry in
    select g.id
    from public.games g
    join public.game_players p on p.game_id = g.id
    where p.user_id = p_user_id
    order by g.id
  loop
    select * into v_game
    from public.games g
    where g.id = v_entry.id
    for update;

    if not found then
      continue;
    end if;

    -- Rename first so game history and endgame breakdowns never keep the old name.
    update public.game_players
       set display_name = 'Deleted player'
     where game_id = v_game.id
       and user_id = p_user_id;

    if v_game.status = 'active' then
      perform public.forfeit_player_locked(v_game.id, p_user_id, p_now);
    elsif v_game.status = 'lobby' then
      if v_game.host_id = p_user_id then
        update public.games
           set status = 'cancelled',
               finished_at = p_now,
               finished_reason = 'cancelled'
         where id = v_game.id;
        delete from public.game_players where game_id = v_game.id;
      else
        delete from public.game_players
         where game_id = v_game.id
           and user_id = p_user_id;
      end if;
    end if;
  end loop;

  -- Seats in started, finished and cancelled games stay, with no login.
  update public.game_players
     set user_id = null,
         display_name = 'Deleted player'
   where user_id = p_user_id;

  delete from public.racks where user_id = p_user_id;
  delete from public.profiles where user_id = p_user_id;
  delete from public.push_tokens where user_id = p_user_id;
  delete from public.join_attempts where user_id = p_user_id;

  delete from auth.users where id = p_user_id;
  get diagnostics v_deleted = row_count;
  return v_deleted > 0;
end;
$$;

-- ---------------------------------------------------------------------------
-- App RPC: delete my account
-- ---------------------------------------------------------------------------

create or replace function public.delete_my_account()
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

  perform public.delete_account_locked(v_uid, now());
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Job RPCs (service role only)
-- ---------------------------------------------------------------------------

-- Expires lobbies that passed their 72-hour invite time.
create or replace function public.expire_lobbies()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expired integer := 0;
begin
  update public.games g
     set status = 'expired',
         finished_at = now(),
         finished_reason = 'expired'
   where g.status = 'lobby'
     and g.invite_expires_at <= now();
  get diagnostics v_expired = row_count;

  return jsonb_build_object('ok', true, 'expired', v_expired);
end;
$$;

-- Forfeits players who did not move for 7 days. p_now is for tests and is normally null.
create or replace function public.process_forfeits(p_now timestamptz default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := coalesce(p_now, now());
  v_entry record;
  v_game public.games%rowtype;
  v_user uuid;
  v_count integer := 0;
  v_games jsonb := '[]'::jsonb;
begin
  for v_entry in
    select g.id
    from public.games g
    where g.status = 'active'
      and coalesce(g.last_move_at, g.started_at, g.created_at) <= v_now - interval '7 days'
    order by g.id
  loop
    select * into v_game
    from public.games g
    where g.id = v_entry.id
    for update;

    if not found or v_game.status <> 'active' then
      continue;
    end if;
    if coalesce(v_game.last_move_at, v_game.started_at, v_game.created_at) > v_now - interval '7 days' then
      continue;
    end if;

    select p.user_id into v_user
    from public.game_players p
    where p.game_id = v_game.id
      and p.seat = v_game.current_seat
      and p.forfeited_at is null
      and p.user_id is not null;

    if v_user is null then
      continue;
    end if;

    perform public.forfeit_player_locked(v_game.id, v_user, v_now);
    v_count := v_count + 1;
    v_games := v_games || jsonb_build_array(v_game.id);
  end loop;

  return jsonb_build_object('ok', true, 'forfeited', v_count, 'games', v_games);
end;
$$;

-- Deletes ended games 30 days after they end and stale guest accounts (30 days).
-- p_now is for tests and is normally null.
create or replace function public.cleanup_online(p_now timestamptz default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := coalesce(p_now, now());
  v_guests uuid[] := '{}';
  v_uid uuid;
  v_games_deleted integer := 0;
  v_accounts_deleted integer := 0;
begin
  -- Pick stale guests first, before old games are removed.
  select coalesce(array_agg(p.user_id), '{}') into v_guests
  from public.profiles p
  where p.is_guest
    and (
      (
        not exists (select 1 from public.game_players gp where gp.user_id = p.user_id)
        and greatest(p.created_at, p.updated_at) <= v_now - interval '30 days'
      )
      or (
        exists (select 1 from public.game_players gp where gp.user_id = p.user_id)
        and not exists (
          select 1
          from public.game_players gp
          join public.games g on g.id = gp.game_id
          where gp.user_id = p.user_id
            and g.status in ('lobby', 'active')
        )
        and coalesce(
          (
            select max(g.finished_at)
            from public.game_players gp
            join public.games g on g.id = gp.game_id
            where gp.user_id = p.user_id
          ),
          '-infinity'::timestamptz
        ) <= v_now - interval '30 days'
      )
    );

  -- Ends games are removed with their seats, racks, bag and moves (foreign keys cascade).
  delete from public.games g
   where g.status in ('finished', 'cancelled', 'expired')
     and coalesce(g.finished_at, g.created_at) <= v_now - interval '30 days';
  get diagnostics v_games_deleted = row_count;

  foreach v_uid in array v_guests loop
    if public.delete_account_locked(v_uid, v_now) then
      v_accounts_deleted := v_accounts_deleted + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'ok', true,
    'games_deleted', v_games_deleted,
    'accounts_deleted', v_accounts_deleted
  );
end;
$$;

-- Move submit limit: 30 requests per minute per account. Called by the submit-move Edge Function
-- with the verified user id. Old attempts (over one day) are pruned for that account.
create or replace function public.claim_move_slot(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_window constant interval := interval '1 minute';
  c_limit constant integer := 30;
begin
  if p_user_id is null then
    return jsonb_build_object('ok', false, 'error', 'INVALID_REQUEST');
  end if;

  delete from public.move_attempts a
   where a.user_id = p_user_id
     and a.attempted_at <= now() - interval '1 day';

  if (
    select count(*)
    from public.move_attempts a
    where a.user_id = p_user_id
      and a.attempted_at > now() - c_window
  ) >= c_limit then
    return jsonb_build_object('ok', false, 'error', 'MOVE_RATE_LIMITED');
  end if;

  insert into public.move_attempts (user_id) values (p_user_id);
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke all on function public.forfeit_player_locked(uuid, uuid, timestamptz) from public, anon, authenticated, service_role;
revoke all on function public.delete_account_locked(uuid, timestamptz) from public, anon, authenticated, service_role;

revoke all on function public.delete_my_account() from public, anon, authenticated;
grant execute on function public.delete_my_account() to authenticated, service_role;

revoke all on function public.expire_lobbies() from public, anon, authenticated;
grant execute on function public.expire_lobbies() to service_role;

revoke all on function public.process_forfeits(timestamptz) from public, anon, authenticated;
grant execute on function public.process_forfeits(timestamptz) to service_role;

revoke all on function public.cleanup_online(timestamptz) from public, anon, authenticated;
grant execute on function public.cleanup_online(timestamptz) to service_role;

revoke all on function public.claim_move_slot(uuid) from public, anon, authenticated;
grant execute on function public.claim_move_slot(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Schedule the jobs when pg_cron is available (Supabase). Local test Postgres skips this.
-- ---------------------------------------------------------------------------

do $do$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    if not exists (select 1 from cron.job where jobname = 'online-expire-lobbies') then
      perform cron.schedule('online-expire-lobbies', '15 * * * *', 'select public.expire_lobbies()');
    end if;
    if not exists (select 1 from cron.job where jobname = 'online-process-forfeits') then
      perform cron.schedule('online-process-forfeits', '25 * * * *', 'select public.process_forfeits()');
    end if;
    if not exists (select 1 from cron.job where jobname = 'online-cleanup') then
      perform cron.schedule('online-cleanup', '30 3 * * *', 'select public.cleanup_online()');
    end if;
  end if;
end;
$do$;
