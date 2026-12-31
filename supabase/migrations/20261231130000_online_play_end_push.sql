-- Online play Phase 6 follow-up: push notices when a game ends by forfeit or a lobby expires.
-- Local Postgres first. Nothing here is applied to the hosted project without a plain description and an OK.
--
-- How it works:
--   * An after-update trigger on games queues one push_notices row per player when a game becomes
--     finished with reason 'forfeit' or expires.
--   * Forfeit notices go to the remaining active player, or to the winner when no active player is
--     left. Expired lobby notices go to every joined player. A tap opens the finished game; an
--     expired lobby notice opens the app without a dead game link.
--   * deliver_push_notices() reads pending rows, builds Expo messages for the players' phone tokens,
--     posts them to the Expo push service with pg_net (when available), and marks rows sent.
--   * pg_cron runs deliver_push_notices() every minute when pg_cron and pg_net are available
--     (Supabase). Local test Postgres skips the schedule.

create table public.push_notices (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  game_id uuid references public.games(id) on delete cascade,
  kind text not null check (kind in ('forfeit', 'expired')),
  title text not null check (char_length(title) between 1 and 80),
  body text not null check (char_length(body) between 1 and 200),
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object'),
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

create unique index push_notices_once_idx on public.push_notices (user_id, game_id, kind);
create index push_notices_pending_idx on public.push_notices (id) where sent_at is null;

alter table public.push_notices enable row level security;
revoke all on table public.push_notices from public, anon, authenticated;
grant all on table public.push_notices to service_role;
grant usage, select on sequence public.push_notices_id_seq to service_role;

-- Queues notices when a game ends by forfeit or expires. Runs inside the job or deletion transaction.
create or replace function public.queue_game_ended_notices()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
  v_body text;
  v_data jsonb;
begin
  if old.status is not distinct from new.status then
    return new;
  end if;

  if new.status = 'finished' and new.finished_reason = 'forfeit' then
    v_title := 'Game over';
    v_body := 'Your game ended by forfeit. Open it to see the result.';
    v_data := jsonb_build_object(
      'gameId', new.id,
      'url', 'shonawordwars://game?gameId=' || new.id
    );

    insert into public.push_notices (user_id, game_id, kind, title, body, data)
    select distinct p.user_id, new.id, 'forfeit', v_title, v_body, v_data
    from public.game_players p
    where p.game_id = new.id
      and p.user_id is not null
      and (
        p.forfeited_at is null
        or coalesce((new.endgame -> 'winnerIds') ? p.user_id::text, false)
      )
    on conflict do nothing;
  elsif new.status = 'expired' then
    v_title := 'Lobby expired';
    v_body := 'Your lobby expired. Start a new game to play with a friend.';
    v_data := jsonb_build_object('url', 'shonawordwars://home');

    insert into public.push_notices (user_id, game_id, kind, title, body, data)
    select distinct p.user_id, new.id, 'expired', v_title, v_body, v_data
    from public.game_players p
    where p.game_id = new.id
      and p.user_id is not null
    on conflict do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists on_game_ended_notice on public.games;
create trigger on_game_ended_notice
  after update of status on public.games
  for each row execute function public.queue_game_ended_notices();

-- Sends pending ended-game notices through Expo push and marks them sent.
-- Safe when pg_net is not installed: the rows are marked sent and nothing is posted.
create or replace function public.deliver_push_notices(p_limit integer default 100)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_expo_push_url constant text := 'https://exp.host/--/api/v2/push/send';
  v_notice record;
  v_token record;
  v_messages jsonb := '[]'::jsonb;
  v_ids bigint[] := '{}';
  v_notices integer := 0;
  v_request_id bigint;
  v_sent boolean := false;
begin
  if p_limit is null or p_limit < 1 or p_limit > 500 then
    return jsonb_build_object('ok', false, 'error', 'INVALID_REQUEST');
  end if;

  for v_notice in
    select n.id, n.user_id, n.title, n.body, n.data
    from public.push_notices n
    where n.sent_at is null
    order by n.id
    limit p_limit
  loop
    v_notices := v_notices + 1;
    v_ids := v_ids || v_notice.id;
    for v_token in
      select t.token
      from public.push_tokens t
      where t.user_id = v_notice.user_id
    loop
      v_messages := v_messages || jsonb_build_array(
        jsonb_build_object(
          'to', v_token.token,
          'title', v_notice.title,
          'body', v_notice.body,
          'data', v_notice.data,
          'sound', 'default'
        )
      );
    end loop;
  end loop;

  if v_notices = 0 then
    return jsonb_build_object('ok', true, 'notices', 0, 'messages', 0, 'sent', false);
  end if;

  -- Mark rows handled once, whether or not the player has a phone token.
  update public.push_notices
     set sent_at = now()
   where id = any(v_ids);

  if jsonb_array_length(v_messages) > 0
     and to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is not null then
    execute 'select net.http_post($1, $2, $3, $4, $5)'
      into v_request_id
      using c_expo_push_url,
            v_messages,
            '{}'::jsonb,
            jsonb_build_object('Content-Type', 'application/json'),
            5000;
    v_sent := true;
  end if;

  -- Sent rows are kept for a week for debugging, then removed.
  delete from public.push_notices
   where sent_at is not null
     and sent_at < now() - interval '7 days';

  return jsonb_build_object(
    'ok', true,
    'notices', v_notices,
    'messages', jsonb_array_length(v_messages),
    'sent', v_sent
  );
end;
$$;

revoke all on function public.queue_game_ended_notices() from public, anon, authenticated, service_role;
revoke all on function public.deliver_push_notices(integer) from public, anon, authenticated;
grant execute on function public.deliver_push_notices(integer) to service_role;

-- Schedule delivery every minute when pg_cron and pg_net are available (Supabase).
-- Local test Postgres skips this block. An extension that cannot be created here is left for the dashboard.
do $do$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net')
     and not exists (select 1 from pg_extension where extname = 'pg_net') then
    begin
      create extension pg_net;
    exception when others then
      null;
    end;
  end if;

  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    begin
      create extension if not exists pg_cron;
    exception when others then
      null;
    end;
  end if;

  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and exists (select 1 from pg_namespace where nspname = 'cron') then
    if not exists (select 1 from cron.job where jobname = 'online-deliver-push') then
      perform cron.schedule('online-deliver-push', '* * * * *', 'select public.deliver_push_notices()');
    end if;
  end if;
end;
$do$;
