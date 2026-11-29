-- VoyageHub v2 · migration 12: saved places (a heart on a sight, not on a city).
-- Written 2026-11-29 as a reviewed file only. NOT applied to any Supabase project.
-- Owner decision 2026-11-29 (docs/architecture/database.md §9c). The catalogue lock-down that
-- was planned as "migration 12" is now migration 13.
--
-- Why: Home, Explore and City heart individual places, but favourites only hold cities.
--   * one row per user, city and catalogue place key; written by the backend, as the user,
--     after it found the place in the published city file;
--   * the place's Wikidata QID is kept when the catalogue gives one, and the place's name as
--     it was shown, because the catalogue is about to clean names and merge duplicates (Track 3)
--     and a place key can change: the app matches by QID first and key second, and shows the
--     saved name as "no longer available" when neither matches;
--   * rows go with the user's account (on delete cascade), like favourites.
-- Applied migrations 1–11 are not edited.

create table public.favourite_places (
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  city_slug    text not null
    check (char_length(city_slug) <= 64 and city_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  -- Catalogue keys look like "see:paris-7th-arrondissement-q243-eiffel-tower" (letters may be
  -- accented). No "/" and no control characters, so a key can never be read as a path.
  place_key    text not null
    check (char_length(place_key) between 1 and 200 and place_key !~ '[/[:cntrl:]]'),
  wikidata_qid text check (wikidata_qid ~ '^Q[1-9][0-9]{0,11}$'),
  -- At least one visible character, no control characters (a tab or newline is not a name).
  place_name   text not null
    check (char_length(place_name) <= 200 and place_name ~ '[^[:space:]]' and place_name !~ '[[:cntrl:]]'),
  created_at   timestamptz not null default now(),
  primary key (user_id, city_slug, place_key) -- starts with user_id, so it also covers that foreign key
);
-- One saved row per place in a city, even when its key changes: the same QID under a new key
-- is the same place. Per city, because the QID comes from name markup today and a sight can be
-- listed in two cities. Also makes two racing saves of a renamed place safe (the backend uses
-- `on conflict do nothing`), and serves the backend's lookup by QID.
create unique index favourite_places_user_city_qid_key on public.favourite_places (user_id, city_slug, wikidata_qid)
  where wikidata_qid is not null;

alter table public.favourite_places enable row level security;

-- (select auth.uid()) is evaluated once per query, not once per row.
create policy "read own saved places" on public.favourite_places
  for select to authenticated using (user_id = (select auth.uid()));
create policy "add own saved places" on public.favourite_places
  for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "remove own saved places" on public.favourite_places
  for delete to authenticated using (user_id = (select auth.uid()));

-- Grants: migration 7 already removed Supabase's default "grant all" for tables created by the
-- role that ran it. The revoke below makes this table independent of which role runs this file;
-- only the grants after it exist.
revoke all on public.favourite_places from anon, authenticated;
-- No update: a saved place is added or removed, never rewritten. Insert is limited to the
-- columns the backend writes, so created_at is always the server's now(). Nothing stops a
-- client using its own login from saving up to any number of its own rows through the Data
-- API (same known v1 gap as favourites, database.md §6): the 500 cap is enforced only by the
-- backend, so it is a guard for honest use, not a security limit.
grant select, delete on public.favourite_places to authenticated;
grant insert (user_id, city_slug, place_key, wikidata_qid, place_name) on public.favourite_places to authenticated;
