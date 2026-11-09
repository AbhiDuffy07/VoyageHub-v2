-- VoyageHub v2 · migration 8: fixes for the Supabase advisor findings on the dev project.
-- Written 2026-11-09 as a reviewed file only. NOT applied to any Supabase project yet.
--
--  1. places_visible / place_prices_visible were SECURITY DEFINER views (advisor ERROR).
--     They become security_invoker views, so the caller's own RLS and grants apply. The
--     "Wikivoyage hours and prices older than 2 years are hidden" rule used to blank columns
--     inside the definer view; column grants cannot hide a value by age, so it becomes a
--     ROW rule instead: hours move to their own table, place_hours, and a policy hides stale
--     rows (a left join then gives NULL hours, exactly as before). Prices were already row
--     filtering, so that filter moves into a policy on place_prices.
--  2. is_trip_member / can_edit_trip / is_trip_owner were SECURITY DEFINER functions in the
--     exposed `public` schema, so anyone signed in could call them at /rest/v1/rpc (advisor WARN).
--     They move to a schema the Data API does not expose. Policies refer to functions by
--     object id, so every trip policy keeps working without being rewritten.
--  3. activities had no index for its (trip_id, day_id) foreign key (advisor INFO). The new
--     index also serves every lookup by trip_id alone, so the old single-column one is dropped.
--
-- No data is lost: the catalogue is empty on the dev project, and the copy below carries
-- existing hours over anyway. The Data API keeps exposing `public` (the app reads it directly).

-- ---------------------------------------------------------------------------
-- 1a. Hours get their own table, with the 2-year rule as a row policy
-- ---------------------------------------------------------------------------
-- The photos policy reads places_visible, so it (and the views) go first.
drop policy "approved photos of visible items" on public.photos;
drop view public.place_prices_visible;
drop view public.places_visible;

create table public.place_hours (
  place_id         uuid primary key references public.places (id) on delete cascade,
  hours_text       text not null,
  source           public.data_source not null,
  source_url       text not null,
  as_of            date not null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create trigger place_hours_updated_at before update on public.place_hours
  for each row execute function public.set_updated_at();

-- places.hours_* were all-null or all-set (a check), so hours_text alone tells which to copy.
insert into public.place_hours (place_id, hours_text, source, source_url, as_of)
select id, hours_text, hours_source, hours_source_url, hours_as_of
from public.places
where hours_text is not null;

-- The all-or-none check on these columns is dropped with them.
alter table public.places
  drop column hours_text,
  drop column hours_source,
  drop column hours_source_url,
  drop column hours_as_of;

alter table public.place_hours enable row level security;

-- ---------------------------------------------------------------------------
-- 1b. Base-table policies and column grants (clients read through the invoker views)
-- ---------------------------------------------------------------------------
-- The sub-selects run as the caller, so they only match published destinations / visible places.
create policy "active places of published destinations" on public.places
  for select to anon, authenticated
  using (status = 'active' and exists (select 1 from public.destinations d where d.id = destination_id));

create policy "visible hours" on public.place_hours
  for select to anon, authenticated
  using (
    (source <> 'wikivoyage' or as_of >= current_date - interval '2 years')
    and exists (select 1 from public.places p where p.id = place_id)
  );

create policy "visible prices" on public.place_prices
  for select to anon, authenticated
  using (
    (source <> 'wikivoyage' or as_of >= current_date - interval '2 years')
    and exists (select 1 from public.places p where p.id = place_id)
  );

-- Column grants keep the import bookkeeping private: not granted are wikivoyage_listing_key,
-- source_url, source_revid, source_read_at, created_at, updated_at.
grant select (
  id, destination_id, area_id, name, kind, description, description_source_url,
  description_licence, lat, lng, wikidata_id, is_unesco, fee_body, closed_weekdays,
  closed_weekdays_source_url, duration_min_minutes, duration_max_minutes, is_indoor,
  is_day_trip, status
) on public.places to anon, authenticated;

grant select on public.place_hours to anon, authenticated;

grant select (id, place_id, audience, amount_minor, currency_code, source, set_by, source_url, as_of)
  on public.place_prices to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 1c. The two views again, as security_invoker (same columns as before)
-- ---------------------------------------------------------------------------
create view public.places_visible with (security_invoker = true) as
select
  p.id, p.destination_id, p.area_id, p.name, p.kind, p.description,
  p.description_source_url, p.description_licence, p.lat, p.lng, p.wikidata_id,
  p.is_unesco, p.fee_body, p.is_indoor, p.is_day_trip,
  p.duration_min_minutes, p.duration_max_minutes,
  h.hours_text,
  h.source     as hours_source,
  h.source_url as hours_source_url,
  h.as_of      as hours_as_of,
  p.closed_weekdays, p.closed_weekdays_source_url
from public.places p
left join public.place_hours h on h.place_id = p.id;

-- Which row wins per place and audience (official fee first) stays in the view; whether a row
-- is visible at all (active place, published destination, not stale) is the policy's job.
create view public.place_prices_visible with (security_invoker = true) as
select distinct on (pp.place_id, pp.audience)
  pp.id, pp.place_id, pp.audience, pp.amount_minor, pp.currency_code,
  pp.source, pp.set_by, pp.source_url, pp.as_of
from public.place_prices pp
order by pp.place_id, pp.audience,
  case pp.source when 'official' then 0 when 'owner' then 1 else 2 end,
  pp.as_of desc;

-- Dropping a view drops its grants, so grant again. Note for the import jobs: the importer's
-- own policies are "true", so through these views it now sees ALL rows, not just what the app
-- shows. Readiness checks must therefore filter explicitly on the base tables.
grant select on public.places_visible, public.place_prices_visible to anon, authenticated, catalogue_importer;

create policy "approved photos of visible items" on public.photos
  for select to anon, authenticated
  using (
    status = 'approved'
    and (
      exists (select 1 from public.destinations d where d.id = destination_id)
      or exists (select 1 from public.places_visible p where p.id = place_id)
    )
  );

-- The importer writes hours like every other catalogue table.
grant select, insert, update, delete on public.place_hours to catalogue_importer;
create policy "importer: place_hours" on public.place_hours
  for all to catalogue_importer using (true) with check (true);

-- ---------------------------------------------------------------------------
-- 2. Membership helpers move out of the exposed schema
-- ---------------------------------------------------------------------------
-- Not in the Data API's schema list, so /rest/v1/rpc cannot reach them. They take only a trip
-- id and answer about auth.uid(), so they could not reveal anyone else's membership anyway.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated; -- api_server gets it through authenticated

alter function public.is_trip_member(uuid) set schema private;
alter function public.can_edit_trip(uuid)  set schema private;
alter function public.is_trip_owner(uuid)  set schema private;
-- Their EXECUTE grants (authenticated only) move with them.

-- ---------------------------------------------------------------------------
-- 3. Index for the activities → trip_days composite foreign key
-- ---------------------------------------------------------------------------
create index activities_trip_day_idx on public.activities (trip_id, day_id);
drop index public.activities_trip_idx; -- now redundant: (trip_id, day_id) covers trip_id lookups
