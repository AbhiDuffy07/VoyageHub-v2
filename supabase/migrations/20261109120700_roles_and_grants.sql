-- VoyageHub v2 · migration 7 of 7: roles, grants and the non-client policies.
-- Written 2026-11-09 as a reviewed file only. NOT applied to any Supabase project.
--
-- Two server roles, both created NOLOGIN so no password lives in a file. The owner
-- enables them later in the Supabase SQL editor (never committed):
--   alter role catalogue_importer with login password '<from a password manager>';
--   alter role api_server         with login password '<from a password manager>';
--
--   catalogue_importer · the GitHub Actions import jobs: catalogue + ops tables only.
--   api_server         · the FastAPI backend: reads the catalogue and approved blocks,
--                        writes ops tables, and does every user action by switching to
--                        `authenticated` with that user's JWT claims, so RLS applies to it.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'catalogue_importer') then
    create role catalogue_importer nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'api_server') then
    create role api_server nologin;
  end if;
end;
$$;

grant usage on schema public to catalogue_importer, api_server;
grant authenticated to api_server; -- lets the backend `set local role authenticated`

-- ---------------------------------------------------------------------------
-- Client grants (anon = signed out, authenticated = signed in).
-- Supabase grants ALL on new public tables to anon and authenticated by default;
-- start from nothing and grant exactly what the screens need.
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

-- Catalogue: read-only, filtered by RLS. Places and prices only through the two views,
-- which apply the 2-year rule and "official fee first" (migration 2).
grant select on
  public.countries, public.destinations, public.areas,
  public.photos, public.price_bands, public.cost_estimates, public.collections,
  public.collection_items, public.stories, public.places_visible, public.place_prices_visible
to anon, authenticated;

-- Future tables and functions start with no client access; each migration grants explicitly.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

-- User-owned
grant select on public.profiles to authenticated;
grant update (display_name, home_currency) on public.profiles to authenticated;
grant select, insert, delete on public.favourites to authenticated;
grant select, insert on public.destination_requests to authenticated;

-- Trips. Update grants list columns, so id, created_by, trip_id, destination_id
-- and version can't be changed by a client.
grant select, insert, delete on public.trips to authenticated;
grant update (
  title, origin_code, start_date, end_date, days, travellers, budget_minor, budget_currency,
  interests, pace, cover_photo_id, plan_generator, plan_model, plan_prompt_version, generated_at
) on public.trips to authenticated;

grant select on public.trip_members to authenticated;

grant select, insert, delete on public.trip_days to authenticated;
grant update (date, title) on public.trip_days to authenticated;

grant select, insert, delete on public.activities to authenticated;
grant update (
  day_id, position, kind, start_time, end_time, title, place_id, custom_place,
  note, est_cost_minor, est_cost_currency, source
) on public.activities to authenticated;

grant select, insert, delete on public.trip_budget_lines to authenticated;
grant update (amount_minor, currency_code, basis, source_note) on public.trip_budget_lines to authenticated;

grant select, insert, delete on public.expenses to authenticated;
grant update (title, amount_minor, currency_code, category, spent_on, note, paid_by)
  on public.expenses to authenticated;

grant select, insert, delete on public.packing_items to authenticated;
grant update (label, group_name, quantity, is_packed, position) on public.packing_items to authenticated;

-- Functions the policies and the app call.
grant execute on function public.is_trip_member(uuid), public.can_edit_trip(uuid), public.is_trip_owner(uuid)
  to authenticated;
grant execute on function public.set_trip_dates(uuid, date) to authenticated;

-- ---------------------------------------------------------------------------
-- catalogue_importer: full access to catalogue, blocks, routing and its ops tables.
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on
  public.countries, public.destinations, public.areas, public.places, public.place_prices,
  public.photos, public.price_bands, public.cost_estimates, public.collections,
  public.collection_items, public.stories,
  public.day_blocks, public.day_block_stops, public.travel_times,
  public.fx_rates, public.ai_cache, public.ai_usage, public.import_runs
to catalogue_importer;
grant select on public.places_visible, public.place_prices_visible to catalogue_importer;

create policy "importer: countries"        on public.countries        for all to catalogue_importer using (true) with check (true);
create policy "importer: destinations"     on public.destinations     for all to catalogue_importer using (true) with check (true);
create policy "importer: areas"            on public.areas            for all to catalogue_importer using (true) with check (true);
create policy "importer: places"           on public.places           for all to catalogue_importer using (true) with check (true);
create policy "importer: place_prices"     on public.place_prices     for all to catalogue_importer using (true) with check (true);
create policy "importer: photos"           on public.photos           for all to catalogue_importer using (true) with check (true);
create policy "importer: price_bands"      on public.price_bands      for all to catalogue_importer using (true) with check (true);
create policy "importer: cost_estimates"   on public.cost_estimates   for all to catalogue_importer using (true) with check (true);
create policy "importer: collections"      on public.collections      for all to catalogue_importer using (true) with check (true);
create policy "importer: collection_items" on public.collection_items for all to catalogue_importer using (true) with check (true);
create policy "importer: stories"          on public.stories          for all to catalogue_importer using (true) with check (true);
create policy "importer: day_blocks"       on public.day_blocks       for all to catalogue_importer using (true) with check (true);
create policy "importer: day_block_stops"  on public.day_block_stops  for all to catalogue_importer using (true) with check (true);
create policy "importer: travel_times"     on public.travel_times     for all to catalogue_importer using (true) with check (true);
create policy "importer: fx_rates"         on public.fx_rates         for all to catalogue_importer using (true) with check (true);
create policy "importer: ai_cache"         on public.ai_cache         for all to catalogue_importer using (true) with check (true);
create policy "importer: ai_usage"         on public.ai_usage         for all to catalogue_importer using (true) with check (true);
create policy "importer: import_runs"      on public.import_runs      for all to catalogue_importer using (true) with check (true);

-- ---------------------------------------------------------------------------
-- api_server: reads what the planner needs; only owner-approved blocks are visible to it.
-- It also inherits the `authenticated` grants above (published catalogue only under those policies).
-- ---------------------------------------------------------------------------
grant select on public.day_blocks, public.day_block_stops, public.travel_times to api_server;
grant select, insert, update, delete on
  public.fx_rates, public.ext_cache, public.ai_cache, public.ai_usage, public.plan_requests
to api_server;

create policy "api: approved blocks" on public.day_blocks
  for select to api_server
  using (status = 'owner_approved' and exists (select 1 from public.destinations d where d.id = destination_id));
create policy "api: stops of approved blocks" on public.day_block_stops
  for select to api_server using (exists (select 1 from public.day_blocks b where b.id = block_id));
create policy "api: travel times" on public.travel_times
  for select to api_server using (exists (select 1 from public.destinations d where d.id = destination_id));
create policy "api: fx_rates"      on public.fx_rates      for all to api_server using (true) with check (true);
create policy "api: ext_cache"     on public.ext_cache     for all to api_server using (true) with check (true);
create policy "api: ai_cache"      on public.ai_cache      for all to api_server using (true) with check (true);
create policy "api: ai_usage"      on public.ai_usage      for all to api_server using (true) with check (true);
create policy "api: plan_requests" on public.plan_requests for all to api_server using (true) with check (true);
