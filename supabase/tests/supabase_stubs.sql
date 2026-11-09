-- LOCAL DRY-RUN ONLY. Never run this against Supabase (it already has all of this).
-- The smallest stand-in for what a Supabase project provides, so the migrations
-- can be checked in a throwaway postgres:17 container.

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;

create table auth.users (
  id                 uuid primary key default gen_random_uuid(),
  email              text,
  raw_user_meta_data jsonb not null default '{}',
  created_at         timestamptz not null default now()
);

-- Same contract as Supabase's auth.uid(): the "sub" claim of the current request's JWT.
create function auth.uid() returns uuid
language sql stable
as $$
  select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
$$;
grant execute on function auth.uid() to public;

-- Supabase's default privileges: everything new in public is granted to the API roles.
-- Migration 7 revokes these and grants exactly what is needed; the tests check that.
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
