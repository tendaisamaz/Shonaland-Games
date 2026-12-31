-- Local test stand-in for the Supabase parts that Phase 1 touches.
-- Used ONLY by supabase/tests/run-online-play-tests.mjs against a throwaway embedded Postgres 17.
-- Never run this against the hosted project: it creates test roles, a minimal auth schema and auth.uid().

create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;

create schema auth;

create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  is_anonymous boolean not null default false,
  created_at timestamptz not null default now()
);

-- Same idea as Supabase auth.uid(): read the subject from the request JWT claims.
create function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(
    coalesce(
      nullif(current_setting('request.jwt.claim.sub', true), ''),
      (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
    ),
    ''
  )::uuid
$$;

grant usage on schema public, auth to anon, authenticated, service_role;
grant execute on function auth.uid() to public;
