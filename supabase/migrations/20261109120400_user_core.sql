-- VoyageHub v2 · migration 4 of 7: user-owned tables.
-- Written 2026-11-09 as a reviewed file only. NOT applied to any Supabase project.
-- Rule: every user-owned table has user_id uuid NOT NULL → auth.users, deleted with the account.

create table public.profiles (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  display_name  text check (char_length(display_name) between 1 and 50),
  home_currency char(3) check (home_currency ~ '^[A-Z]{3}$'), -- null until chosen; the app defaults from the device region
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- One profile per new account. Display name from the Google account if present.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id, display_name)
  values (
    new.id,
    nullif(left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')), 50), '')
  )
  on conflict (user_id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Accounts that already exist when this runs (e.g. the owner's dev login) get a profile too.
insert into public.profiles (user_id) select id from auth.users on conflict (user_id) do nothing;

create table public.favourites (
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  destination_id uuid not null references public.destinations (id) on delete cascade,
  created_at     timestamptz not null default now(),
  primary key (user_id, destination_id)
);
create index favourites_destination_idx on public.favourites (destination_id);

-- "Not in VoyageHub yet: request it". One request per city per user (abuse guard).
create table public.destination_requests (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  city_text  text not null check (char_length(trim(city_text)) between 2 and 80),
  created_at timestamptz not null default now()
);
create unique index destination_requests_once_per_user
  on public.destination_requests (user_id, lower(trim(city_text)));

alter table public.profiles             enable row level security;
alter table public.favourites           enable row level security;
alter table public.destination_requests enable row level security;

-- (select auth.uid()) is evaluated once per query, not once per row.
create policy "read own profile" on public.profiles
  for select to authenticated using (user_id = (select auth.uid()));
create policy "update own profile" on public.profiles
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "read own favourites" on public.favourites
  for select to authenticated using (user_id = (select auth.uid()));
-- Only published destinations (the sub-select runs under the destinations policy).
create policy "add own favourites" on public.favourites
  for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.destinations d where d.id = destination_id));
create policy "remove own favourites" on public.favourites
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "read own requests" on public.destination_requests
  for select to authenticated using (user_id = (select auth.uid()));
create policy "add own requests" on public.destination_requests
  for insert to authenticated with check (user_id = (select auth.uid()));
