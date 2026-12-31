-- Keepalive table for the Free Supabase project.
-- The GitHub Actions workflow reads row 1 through the REST API.
-- Real database reads count as activity and keep the project from pausing.
-- The public key can read the row, but cannot change it.

create table if not exists public.keepalive (
  id integer primary key
);

insert into public.keepalive (id)
values (1)
on conflict (id) do nothing;

alter table public.keepalive enable row level security;

revoke all on table public.keepalive from anon, authenticated;
grant select on table public.keepalive to anon, authenticated;

create policy "keepalive_read"
  on public.keepalive
  for select
  to anon, authenticated
  using (true);
