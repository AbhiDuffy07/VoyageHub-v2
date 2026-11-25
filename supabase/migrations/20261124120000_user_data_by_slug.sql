-- VoyageHub v2 · migration 10: user data is keyed by catalogue slug, not catalogue row ids.
-- Written 2026-11-24 as a reviewed file only. NOT applied to any Supabase project.
-- Owner decision 2026-11-24 (docs/architecture/database.md §9).
--
-- Why: the catalogue is published as static JSON files (Cloudflare Pages), so the
-- destinations / places / day_blocks tables stay empty. Trips and favourites pointed at a
-- published destinations row (foreign key + RLS), so nothing could be saved at all.
-- Now:
--   * trips and favourites store the city slug; the backend checks it against the
--     published catalogue before writing (the database cannot see those files);
--   * a saved plan's activity keeps the block's catalogue key and a server-built snapshot
--     (`details`) of what the plan showed, so a saved trip still reads the same after the
--     catalogue changes.
-- Safe only while trips and favourites are empty (checked 2026-11-24: 0 rows), because the
-- new slug columns are NOT NULL with no default.
-- Applied migrations 1–9 are not edited.

-- ---------------------------------------------------------------------------
-- trips
-- ---------------------------------------------------------------------------
alter table public.trips
  add column city_slug text not null
    check (char_length(city_slug) <= 64 and city_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  add column catalogue_version text check (char_length(catalogue_version) <= 128),
  alter column destination_id drop not null; -- foreign key kept for a future registry

-- The old policy also required a published destinations row, which no longer exists.
drop policy "create own trips" on public.trips;
create policy "create own trips" on public.trips
  for insert to authenticated
  with check (created_by = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- activities: the block a plan placed, as the server built it
-- ---------------------------------------------------------------------------
-- place_id / block_id stay (nullable) and are not used for catalogue-file plans.
alter table public.activities
  add column block_key text check (char_length(block_key) <= 200),
  add column place_key text check (char_length(place_key) <= 200),
  add column details jsonb
    check (details is null or (jsonb_typeof(details) = 'object' and octet_length(details::text) <= 16384));
-- No update grant on the new columns (migration 7 lists update columns), so clients can't
-- rewrite a snapshot later. Insert stays table-level: known v1 gap, see database.md §6.

-- ---------------------------------------------------------------------------
-- favourites
-- ---------------------------------------------------------------------------
drop policy "add own favourites" on public.favourites; -- it reads destination_id
alter table public.favourites drop constraint favourites_pkey;
drop index public.favourites_destination_idx;
alter table public.favourites
  drop column destination_id,
  add column city_slug text not null
    check (char_length(city_slug) <= 64 and city_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
-- Starts with user_id, so it also covers the auth.users foreign key.
alter table public.favourites add primary key (user_id, city_slug);

create policy "add own favourites" on public.favourites
  for insert to authenticated
  with check (user_id = (select auth.uid()));
-- "read own favourites" and "remove own favourites" only use user_id and are unchanged.
-- Grants are unchanged (select, insert, delete for authenticated; no update).
