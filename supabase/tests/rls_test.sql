-- Checks the migrations' RLS, grants and triggers. Run it ONLY through
-- backend/scripts/db_rls_test.py (any project) or, for a throwaway local container, after
-- supabase_stubs.sql and all migrations, inside your own begin ... rollback.
-- It must never commit: the runner wraps everything in one transaction and rolls it back.
-- Blocks use savepoints (not begin/commit) and reset the role and JWT claims when they end.

-- ---------- helpers (run as the container superuser) ----------
create schema test;
grant usage on schema test to public;

create function test.expect(ok boolean, msg text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'FAILED: %', msg; end if;
  raise notice 'ok: %', msg;
end $$;

-- Runs a statement as the current role and expects it to fail with one SQLSTATE.
create function test.expect_error(stmt text, state text, msg text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    if sqlstate = state then raise notice 'ok: % (%)', msg, sqlstate; return; end if;
    raise exception 'FAILED: % — got % %', msg, sqlstate, sqlerrm;
  end;
  raise exception 'FAILED: % — statement succeeded', msg;
end $$;

create function test.claims(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
-- Called right after every role switch: the checks that follow prove nothing if the role
-- is a superuser or bypasses RLS (postgres does), or if the switch silently did not happen.
create function test.assert_enforcing(p_role text) returns void language plpgsql as $$
begin
  if current_user::text <> p_role then
    raise exception 'FAILED: expected to run as %, but running as %', p_role, current_user;
  end if;
  if exists (select 1 from pg_roles where rolname = current_user and (rolsuper or rolbypassrls)) then
    raise exception 'FAILED: role % bypasses RLS, so its checks would prove nothing', current_user;
  end if;
  raise notice 'ok: running as % (RLS is enforced)', current_user;
end $$;

grant execute on all functions in schema test to public;

-- ---------- seed (superuser; bypasses RLS) ----------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.test', '{"full_name": "Asha"}'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.test', '{}');

insert into public.countries (code, name, currency_code, continent) values ('IN', 'India', 'INR', 'Asia');
insert into public.destinations (id, slug, name, country_code, lat, lng, timezone, status, published_at) values
  ('10000000-0000-0000-0000-000000000001', 'jaipur', 'Jaipur', 'IN', 26.9124, 75.7873, 'Asia/Kolkata', 'published', now()),
  ('10000000-0000-0000-0000-000000000002', 'agra',   'Agra',   'IN', 27.1767, 78.0081, 'Asia/Kolkata', 'draft', null);

insert into public.places (id, destination_id, name, kind, lat, lng, source_url, source_read_at) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Amber Fort', 'fort_palace', 26.985486, 75.851345,
   'https://en.wikivoyage.org/wiki/Jaipur', now()),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Hawa Mahal', 'fort_palace', 26.924, 75.82672,
   'https://en.wikivoyage.org/wiki/Jaipur', now()),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000002', 'Taj Mahal', 'sight', 27.175, 78.042,
   'https://en.wikivoyage.org/wiki/Agra', now());
-- A removed place of a published destination: nobody but the importer may see it.
insert into public.places (id, destination_id, name, kind, status, source_url, source_read_at) values
  ('20000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', 'Closed Gate', 'sight', 'removed',
   'https://en.wikivoyage.org/wiki/Jaipur', now());

insert into public.place_hours (place_id, hours_text, source, source_url, as_of) values
  ('20000000-0000-0000-0000-000000000001', '8AM-5:30PM', 'wikivoyage', 'https://en.wikivoyage.org/wiki/Jaipur', '2018-10-01'),
  ('20000000-0000-0000-0000-000000000002', '9AM-5PM',    'wikivoyage', 'https://en.wikivoyage.org/wiki/Jaipur', '2026-03-01');

insert into public.place_prices (place_id, audience, amount_minor, currency_code, source, set_by, source_url, as_of) values
  ('20000000-0000-0000-0000-000000000002', 'indian',    1000,  'INR', 'wikivoyage', null,    'https://en.wikivoyage.org/wiki/Jaipur', '2026-01-01'),
  ('20000000-0000-0000-0000-000000000002', 'indian',    5000,  'INR', 'official',   'state', 'https://example.test/rajasthan-fees', '2025-04-01'),
  ('20000000-0000-0000-0000-000000000001', 'foreigner', 50000, 'INR', 'wikivoyage', null,    'https://en.wikivoyage.org/wiki/Jaipur', '2018-10-01');

insert into public.photos (destination_id, commons_file, file_page_url, author, licence_code, licence_url, width, height, status, approved_at) values
  ('10000000-0000-0000-0000-000000000001', 'File:Amber.jpg', 'https://commons.wikimedia.org/wiki/File:Amber.jpg', 'A.Savin', 'FAL', 'https://artlibre.org/licence/lal/en/', 5304, 3315, 'approved', now()),
  ('10000000-0000-0000-0000-000000000001', 'File:Other.jpg', 'https://commons.wikimedia.org/wiki/File:Other.jpg', 'X', 'CC-BY-SA-4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', 4000, 3000, 'candidate', null);

insert into public.day_blocks (key, destination_id, slot, status, title, approved_at) values
  ('jai-oldcity-am-01', '10000000-0000-0000-0000-000000000001', 'morning', 'owner_approved', 'Old city landmarks', now()),
  ('jai-draft-pm-01',   '10000000-0000-0000-0000-000000000001', 'afternoon', 'draft', null, null);

-- ---------- 1. profile created at sign-up ----------
select test.expect((select display_name from public.profiles where user_id = '00000000-0000-0000-0000-00000000000a') = 'Asha',
                   'sign-up creates a profile with the Google name');
select test.expect((select count(*) from public.profiles) = 2, 'every new user gets a profile');

-- ---------- 2. signed-out (anon) sees only published catalogue ----------
savepoint blk;
set local role anon;
select test.assert_enforcing('anon');
select test.expect((select count(*) from public.destinations) = 1, 'anon sees only the published destination');
select test.expect((select count(*) from public.places_visible) = 2, 'anon sees only places of published destinations');
-- The views run as the caller, so the base tables must hold the rules themselves (row policies):
select test.expect((select count(*) from public.places) = 2,
                   'anon reading places directly sees only active places of published destinations');
select test.expect((select count(*) from public.place_hours) = 1,
                   'anon reading place_hours directly never sees Wikivoyage hours older than 2 years');
select test.expect((select count(*) from public.place_prices) = 2,
                   'anon reading place_prices directly never sees Wikivoyage prices older than 2 years');
select test.expect_error('select source_read_at from public.places', '42501',
                         'anon cannot read the places import bookkeeping columns');
select test.expect_error('select wikivoyage_listing_key from public.places', '42501',
                         'anon cannot read the places import key');
select test.expect_error('select created_at from public.place_prices', '42501',
                         'anon cannot read place_prices bookkeeping columns');
select test.expect_error($s$select private.is_trip_member(gen_random_uuid())$s$, '42501',
                         'anon cannot reach the moved membership helpers');
select test.expect_error($s$select public.is_trip_member(gen_random_uuid())$s$, '42883',
                         'the membership helpers are gone from public (not callable via /rest/v1/rpc)');
select test.expect((select hours_text from public.places_visible where name = 'Amber Fort') is null,
                   'Wikivoyage hours older than 2 years are hidden');
select test.expect((select hours_text from public.places_visible where name = 'Hawa Mahal') = '9AM-5PM',
                   'recent Wikivoyage hours are shown');
select test.expect((select source::text from public.place_prices_visible
                    where place_id = '20000000-0000-0000-0000-000000000002' and audience = 'indian') = 'official',
                   'an official fee beats a Wikivoyage price');
select test.expect(not exists (select 1 from public.place_prices_visible where place_id = '20000000-0000-0000-0000-000000000001'),
                   'Wikivoyage prices older than 2 years are hidden');
select test.expect((select count(*) from public.photos) = 1, 'anon sees only approved photos');
select test.expect_error('select count(*) from public.day_blocks', '42501', 'anon cannot read day blocks');
select test.expect_error('select count(*) from public.trips', '42501', 'anon cannot read trips');
select test.expect_error($s$insert into public.destinations (slug, name, country_code, timezone) values ('x', 'X', 'IN', 'UTC')$s$,
                         '42501', 'anon cannot write the catalogue');
select test.expect_error($s$select public.set_trip_dates(gen_random_uuid(), current_date)$s$, '42501',
                         'anon cannot call set_trip_dates');
-- Migration 12: signed-out users have no access to saved places at all (no default grant left).
select test.expect_error('select count(*) from public.favourite_places', '42501', 'anon cannot read saved places');
select test.expect_error($s$insert into public.favourite_places (city_slug, place_key, place_name) values ('paris', 'see:x', 'X')$s$,
                         '42501', 'anon cannot save a place');
select test.expect_error('update public.favourite_places set place_name = place_name', '42501', 'anon cannot update saved places');
select test.expect_error('delete from public.favourite_places', '42501', 'anon cannot delete saved places');
release savepoint blk;
reset role;
select set_config('request.jwt.claims', '', true);

-- ---------- 3. user A creates and edits a trip ----------
savepoint blk;
set local role authenticated;
select test.assert_enforcing('authenticated');
select test.claims('00000000-0000-0000-0000-00000000000a');
insert into public.trips (id, city_slug, title, days, travellers, budget_minor, budget_currency)
values ('30000000-0000-0000-0000-00000000000a', 'jaipur', 'Jaipur weekend', 3, 2, 1500000, 'INR');
select test.expect((select count(*) from public.trips) = 1, 'A sees the trip A created');
select test.expect(private.is_trip_member('30000000-0000-0000-0000-00000000000a'),
                   'the moved membership helper still answers for a member (policies keep working)');
select test.expect_error($s$select public.can_edit_trip('30000000-0000-0000-0000-00000000000a')$s$, '42883',
                         'signed-in users cannot call the helpers through public either');
select test.expect((select count(*) from public.places) = 2 and (select count(*) from public.place_hours) = 1,
                   'signed-in users see the same visible catalogue rows as signed-out ones');
select test.expect((select role::text from public.trip_members where trip_id = '30000000-0000-0000-0000-00000000000a') = 'owner',
                   'the owner row is created with the trip');
-- Documents a known limit: RETURNING fails because the owner row doesn't exist yet when it is
-- checked. The backend therefore makes trip ids itself and inserts without RETURNING.
select test.expect((select city_slug from public.trips where id = '30000000-0000-0000-0000-00000000000a') = 'jaipur'
               and (select destination_id from public.trips where id = '30000000-0000-0000-0000-00000000000a') is null,
                   'a trip is keyed by its catalogue slug, with no destinations row (migration 10)');
select test.expect_error($s$insert into public.trips (city_slug, title, days, travellers, budget_minor, budget_currency)
                           values ('jaipur', 'Returning', 1, 1, 100000, 'INR') returning id$s$,
                         '42501', 'insert … returning on trips is refused (backend inserts without RETURNING)');
select test.expect_error($s$insert into public.trips (title, days, travellers, budget_minor, budget_currency)
                           values ('No city', 2, 1, 100000, 'INR')$s$,
                         '23502', 'a trip needs a city slug');
select test.expect_error($s$insert into public.trips (city_slug, title, days, travellers, budget_minor, budget_currency)
                           values ('../Agra', 'Bad slug', 2, 1, 100000, 'INR')$s$,
                         '23514', 'a trip''s city slug must match the catalogue slug pattern');
select test.expect_error($s$insert into public.trips (created_by, city_slug, title, days, travellers, budget_minor, budget_currency)
                           values ('00000000-0000-0000-0000-00000000000b', 'jaipur', 'Spoof', 2, 1, 100000, 'INR')$s$,
                         '42501', 'cannot create a trip in someone else''s name');
select test.expect_error($s$insert into public.trips (city_slug, title, start_date, end_date, days, travellers, budget_minor, budget_currency)
                           values ('jaipur', 'Bad', '2026-12-01', '2026-12-03', 2, 1, 100000, 'INR')$s$,
                         '23514', 'days must match the dates (first and last day both count)');
insert into public.favourites (city_slug) values ('jaipur');
insert into public.favourites (city_slug) values ('jaipur') on conflict do nothing;
select test.expect((select count(*) from public.favourites) = 1
               and (select user_id from public.favourites) = '00000000-0000-0000-0000-00000000000a',
                   'A favourites a city by slug, once (the default user is the caller)');
select test.expect_error($s$insert into public.favourites (user_id, city_slug) values ('00000000-0000-0000-0000-00000000000b', 'agra')$s$,
                         '42501', 'cannot add a favourite for someone else');
select test.expect_error($s$insert into public.favourites (city_slug) values ('Not A Slug')$s$,
                         '23514', 'a favourite''s slug must match the catalogue slug pattern');
-- Migration 12: saved places.
insert into public.favourite_places (city_slug, place_key, wikidata_qid, place_name)
values ('paris', 'see:paris-7th-arrondissement-q243-eiffel-tower', 'Q243', 'Eiffel Tower');
insert into public.favourite_places (city_slug, place_key, wikidata_qid, place_name)
values ('paris', 'see:paris-7th-arrondissement-q243-eiffel-tower', 'Q243', 'Eiffel Tower') on conflict do nothing;
select test.expect((select count(*) from public.favourite_places) = 1
               and (select user_id from public.favourite_places) = '00000000-0000-0000-0000-00000000000a',
                   'A saves a place once (the default user is the caller)');
select test.expect_error($s$insert into public.favourite_places (user_id, city_slug, place_key, place_name)
                           values ('00000000-0000-0000-0000-00000000000b', 'paris', 'see:louvre', 'Louvre')$s$,
                         '42501', 'cannot save a place for someone else');
select test.expect_error($s$insert into public.favourite_places (city_slug, place_key, place_name) values ('Not A Slug', 'see:x', 'X')$s$,
                         '23514', 'a saved place''s city slug must match the catalogue slug pattern');
select test.expect_error($s$insert into public.favourite_places (city_slug, place_key, place_name) values ('paris', '../etc/passwd', 'X')$s$,
                         '23514', 'a place key cannot contain "/"');
select test.expect_error($s$insert into public.favourite_places (city_slug, place_key, place_name) values ('paris', '', 'X')$s$,
                         '23514', 'a place key cannot be empty');
select test.expect_error(format('insert into public.favourite_places (city_slug, place_key, place_name) values (%L, %L, %L)',
                                'paris', 'see:a' || chr(10) || 'b', 'X'),
                         '23514', 'a place key cannot contain a control character (newline)');
select test.expect_error(format('insert into public.favourite_places (city_slug, place_key, place_name) values (%L, %L, %L)',
                                'paris', repeat('k', 201), 'X'),
                         '23514', 'a place key is at most 200 characters');
select test.expect_error($s$insert into public.favourite_places (city_slug, place_key, wikidata_qid, place_name) values ('paris', 'see:x', 'q243', 'X')$s$,
                         '23514', 'a QID must look like Q243');
select test.expect_error($s$insert into public.favourite_places (city_slug, place_key, place_name) values ('paris', 'see:x', '   ')$s$,
                         '23514', 'a saved place needs a name');
select test.expect_error(format('insert into public.favourite_places (city_slug, place_key, place_name) values (%L, %L, %L)',
                                'paris', 'see:x', chr(9)),
                         '23514', 'a tab is not a name');
insert into public.favourite_places (city_slug, place_key, wikidata_qid, place_name)
values ('paris', 'see:eiffel-tower', 'Q243', 'Eiffel Tower') on conflict do nothing;
select test.expect((select count(*) from public.favourite_places where city_slug = 'paris') = 1,
                   'the same QID under a new key in the same city is the same saved place (on conflict do nothing)');
insert into public.favourite_places (city_slug, place_key, wikidata_qid, place_name)
values ('las-vegas', 'see:eiffel-tower-replica', 'Q243', 'Eiffel Tower');
select test.expect((select count(*) from public.favourite_places) = 2,
                   'the same QID can be saved in another city');
delete from public.favourite_places where city_slug = 'las-vegas';
select test.expect_error($s$insert into public.favourite_places (city_slug, place_key, place_name, created_at)
                           values ('paris', 'see:x', 'X', '2020-01-01')$s$,
                         '42501', 'a client cannot set created_at on a saved place');
select test.expect_error($s$update public.favourite_places set place_name = 'Renamed'$s$,
                         '42501', 'a saved place cannot be rewritten (no update grant)');
select test.expect_error($s$update public.favourite_places set created_at = '2020-01-01'$s$,
                         '42501', 'a saved place''s created_at cannot be updated');
select test.expect_error($s$update public.favourite_places set user_id = '00000000-0000-0000-0000-00000000000b'$s$,
                         '42501', 'a saved place cannot be handed to another user (no update grant)');

insert into public.trip_days (id, trip_id, day_number) values
  ('40000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-00000000000a', 1),
  ('40000000-0000-0000-0000-0000000000a2', '30000000-0000-0000-0000-00000000000a', 2),
  ('40000000-0000-0000-0000-0000000000a3', '30000000-0000-0000-0000-00000000000a', 3);
insert into public.activities (trip_id, day_id, position, kind, title, source, block_key, place_key, details)
values ('30000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-00000000000a', 1, 'sight', 'Hawa Mahal',
        'plan', 'jaipur-a05-morning-01', 'see:hawa-mahal', '{"slot": "morning", "minutes": 88}');
select test.expect_error($s$insert into public.activities (trip_id, day_id, position, kind, title, source, details)
                           values ('30000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-00000000000a', 9, 'sight', 'Array', 'plan', '[1, 2]')$s$,
                         '23514', 'an activity''s details must be a JSON object');
select test.expect_error($s$insert into public.activities (trip_id, day_id, position, kind, title, source, details)
                           values ('30000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-00000000000a', 9, 'sight', 'Huge', 'plan',
                                   jsonb_build_object('x', repeat('a', 20000)))$s$,
                         '23514', 'an activity''s details are capped at 16 KB');
select test.expect_error($s$update public.activities set details = '{}' where trip_id = '30000000-0000-0000-0000-00000000000a'$s$,
                         '42501', 'a client cannot rewrite a saved block snapshot');
-- Save keys (migration 11): one per user and key, only for the caller's own trip, never changed.
insert into public.plan_save_keys (user_id, key, request_hash, trip_id)
values ('00000000-0000-0000-0000-00000000000a', '50000000-0000-0000-0000-00000000000a', repeat('a', 64),
        '30000000-0000-0000-0000-00000000000a');
select test.expect((select count(*) from public.plan_save_keys) = 1, 'A records a save key for A''s own trip');
select test.expect_error($s$insert into public.plan_save_keys (user_id, key, request_hash, trip_id)
                           values ('00000000-0000-0000-0000-00000000000a', '50000000-0000-0000-0000-00000000000a', repeat('b', 64),
                                   '30000000-0000-0000-0000-00000000000a')$s$,
                         '23505', 'a save key is stored once per user');
select test.expect_error($s$insert into public.plan_save_keys (user_id, key, request_hash, trip_id)
                           values ('00000000-0000-0000-0000-00000000000b', '50000000-0000-0000-0000-0000000000a2', repeat('a', 64),
                                   '30000000-0000-0000-0000-00000000000a')$s$,
                         '42501', 'cannot record a save key in someone else''s name');
select test.expect_error($s$insert into public.plan_save_keys (user_id, key, request_hash, trip_id)
                           values ('00000000-0000-0000-0000-00000000000a', '50000000-0000-0000-0000-0000000000a3', 'not-a-hash',
                                   '30000000-0000-0000-0000-00000000000a')$s$,
                         '23514', 'a save key''s request hash must be a sha256 hex string');
select test.expect_error($s$update public.plan_save_keys set trip_id = trip_id$s$,
                         '42501', 'a save key cannot be changed (no update grant)');
select test.expect_error($s$insert into public.plan_save_keys (user_id, key, request_hash, trip_id)
                           values ('00000000-0000-0000-0000-00000000000a', '50000000-0000-0000-0000-0000000000a4', repeat('d', 64),
                                   '30000000-0000-0000-0000-00000000000a')$s$,
                         '23505', 'a trip has at most one save key');
select test.expect_error($s$insert into public.plan_save_keys (user_id, key, request_hash, trip_id, created_at)
                           values ('00000000-0000-0000-0000-00000000000a', '50000000-0000-0000-0000-0000000000a5', repeat('e', 64),
                                   '30000000-0000-0000-0000-00000000000a', now() + interval '10 years')$s$,
                         '42501', 'a client cannot choose a save key''s created_at (column insert grant)');
-- The backend's own statement: a key already stored is a quiet no-op, not an error.
insert into public.plan_save_keys (user_id, key, request_hash, trip_id)
values ('00000000-0000-0000-0000-00000000000a', '50000000-0000-0000-0000-00000000000a', repeat('a', 64),
        '30000000-0000-0000-0000-00000000000a')
on conflict (user_id, key) do nothing;
select test.expect((select count(*) from public.plan_save_keys) = 1,
                   'storing a key that already exists with on conflict do nothing adds nothing');
insert into public.trips (id, city_slug, title, days, travellers, budget_minor, budget_currency)
values ('30000000-0000-0000-0000-0000000000a9', 'jaipur', 'Deleted soon', 1, 1, 100000, 'INR');
insert into public.plan_save_keys (user_id, key, request_hash, trip_id)
values ('00000000-0000-0000-0000-00000000000a', '50000000-0000-0000-0000-0000000000a9', repeat('c', 64),
        '30000000-0000-0000-0000-0000000000a9');
delete from public.trips where id = '30000000-0000-0000-0000-0000000000a9';
select test.expect(not exists (select 1 from public.plan_save_keys where key = '50000000-0000-0000-0000-0000000000a9'),
                   'deleting a trip deletes its save key');
insert into public.expenses (trip_id, title, amount_minor, currency_code, category)
values ('30000000-0000-0000-0000-00000000000a', 'Lassi', 6000, 'INR', 'food');
insert into public.packing_items (trip_id, label, source) values ('30000000-0000-0000-0000-00000000000a', 'Sunscreen', 'ai');
insert into public.packing_items (trip_id, label, source) values ('30000000-0000-0000-0000-00000000000a', ' sunscreen', 'ai')
  on conflict do nothing;
select test.expect((select count(*) from public.packing_items) = 1, 'refreshing packing never duplicates an item');

update public.trips set title = 'Pink City weekend' where id = '30000000-0000-0000-0000-00000000000a';
select test.expect((select version from public.trips where id = '30000000-0000-0000-0000-00000000000a') = 2,
                   'every trip update bumps the version');
select test.expect_error($s$update public.trips set created_by = '00000000-0000-0000-0000-00000000000b'$s$,
                         '42501', 'created_by cannot be changed by a client');
select test.expect_error($s$update public.activities set trip_id = gen_random_uuid()$s$,
                         '42501', 'an activity cannot be moved to another trip by changing trip_id');

select public.set_trip_dates('30000000-0000-0000-0000-00000000000a', '2026-12-10');
select test.expect((select end_date from public.trips where id = '30000000-0000-0000-0000-00000000000a') = '2026-12-12',
                   'set_trip_dates sets the end date from days');
select test.expect((select date from public.trip_days where id = '40000000-0000-0000-0000-0000000000a3') = '2026-12-12',
                   'day dates follow the trip dates');
release savepoint blk;
reset role;
select set_config('request.jwt.claims', '', true);

-- ---------- 4. user B cannot see or change A's trip ----------
savepoint blk;
set local role authenticated;
select test.assert_enforcing('authenticated');
select test.claims('00000000-0000-0000-0000-00000000000b');
select test.expect((select count(*) from public.trips) = 0, 'B cannot see A''s trip');
select test.expect((select count(*) from public.activities) = 0, 'B cannot see A''s activities');
select test.expect((select count(*) from public.expenses) = 0, 'B cannot see A''s expenses');
select test.expect((select count(*) from public.profiles) = 1, 'B sees only B''s own profile');
select test.expect((select count(*) from public.favourites) = 0, 'B cannot see A''s favourites');
select test.expect((select count(*) from public.favourite_places) = 0, 'B cannot see A''s saved places');
select test.expect((select count(*) from public.plan_save_keys) = 0, 'B cannot see A''s save keys');
select test.expect_error($s$insert into public.plan_save_keys (user_id, key, request_hash, trip_id)
                           values ('00000000-0000-0000-0000-00000000000b', '50000000-0000-0000-0000-0000000000b2', repeat('a', 64),
                                   '30000000-0000-0000-0000-00000000000a')$s$,
                         '42501', 'B cannot record a save key pointing at A''s trip');
select test.expect_error($s$insert into public.activities (trip_id, day_id, position, kind, title)
                           values ('30000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-00000000000a', 2, 'custom', 'Sneaky')$s$,
                         '42501', 'B cannot add an activity to A''s trip');
select test.expect_error($s$select public.set_trip_dates('30000000-0000-0000-0000-00000000000a', '2027-01-01')$s$,
                         '42501', 'B cannot change A''s dates');
update public.trips set title = 'Hacked' where id = '30000000-0000-0000-0000-00000000000a';
delete from public.trips where id = '30000000-0000-0000-0000-00000000000a';
insert into public.trips (id, city_slug, title, days, travellers, budget_minor, budget_currency)
values ('30000000-0000-0000-0000-00000000000b', 'jaipur', 'B trip', 1, 1, 100000, 'INR');
insert into public.favourites (city_slug) values ('jaipur');
delete from public.favourite_places; -- RLS: B's delete reaches none of A's rows (checked in section 7)
insert into public.favourite_places (city_slug, place_key, place_name) values ('jaipur', 'see:amber-fort', 'Amber Fort');
insert into public.plan_save_keys (user_id, key, request_hash, trip_id)
values ('00000000-0000-0000-0000-00000000000b', '50000000-0000-0000-0000-00000000000b', repeat('a', 64),
        '30000000-0000-0000-0000-00000000000b');
insert into public.trip_days (id, trip_id, day_number) values ('40000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-00000000000b', 1);
select test.expect_error($s$insert into public.activities (trip_id, day_id, position, kind, title)
                           values ('30000000-0000-0000-0000-00000000000b', '40000000-0000-0000-0000-00000000000a', 2, 'custom', 'Wrong day')$s$,
                         '23503', 'an activity''s day must belong to the same trip');
release savepoint blk;
reset role;
select set_config('request.jwt.claims', '', true);
select test.expect((select title from public.trips where id = '30000000-0000-0000-0000-00000000000a') = 'Pink City weekend',
                   'B''s update and delete of A''s trip changed nothing');

-- ---------- 5. backend role (api_server) ----------
savepoint blk;
-- test-only grant (rolled back): lets the superuser-less postgres role do SET ROLE api_server.
-- The grant the real backend login needs, authenticated -> api_server, is in migration 7.
grant api_server to current_user;
select test.expect(pg_has_role('api_server', 'authenticated', 'set'),
                   'api_server may switch to authenticated (migration 7 membership grant)');
select test.expect(not exists (select 1 from pg_roles where rolname in ('api_server', 'catalogue_importer')
                               and (rolsuper or rolbypassrls)),
                   'server roles are not superusers and do not bypass RLS');
-- Login is deliberately not checked: both roles start NOLOGIN (migration 7), and the owner
-- turns login on later (scripts/set_api_password.py for api_server; B15 for the importer).
set local role api_server;
select test.assert_enforcing('api_server');
select test.expect((select count(*) from public.day_blocks) = 1, 'the backend sees only owner-approved blocks');
select test.expect((select count(*) from public.trips) = 0, 'the backend without a user JWT sees no trips');
select test.expect((select count(*) from public.places_visible) = 2,
                   'the backend sees the same catalogue as the app (it inherits authenticated)');
set local role authenticated;
select test.assert_enforcing('authenticated');
select test.claims('00000000-0000-0000-0000-00000000000a');
select test.expect((select count(*) from public.trips) = 1, 'the backend acting as A sees exactly A''s trips');
release savepoint blk;
reset role;
select set_config('request.jwt.claims', '', true);

-- ---------- 6. import role (catalogue_importer) ----------
savepoint blk;
grant catalogue_importer to current_user; -- test-only, rolled back
set local role catalogue_importer;
select test.assert_enforcing('catalogue_importer');
select test.expect((select count(*) from public.destinations) = 2, 'the importer sees draft destinations too');
select test.expect((select count(*) from public.places) = 4 and (select count(*) from public.place_hours) = 2,
                   'the importer sees every place and every hours row, removed and stale included');
update public.place_hours set hours_text = '9AM-6PM' where place_id = '20000000-0000-0000-0000-000000000002';
select test.expect((select hours_text from public.place_hours where place_id = '20000000-0000-0000-0000-000000000002') = '9AM-6PM',
                   'the importer can update opening hours');
update public.destinations set intro = 'Pink City' where slug = 'agra';
select test.expect_error('select count(*) from public.trips', '42501', 'the importer cannot read trips');
select test.expect_error('select count(*) from public.profiles', '42501', 'the importer cannot read profiles');
release savepoint blk;
reset role;
select set_config('request.jwt.claims', '', true);

-- ---------- 7. account deletion leaves nothing behind ----------
select test.expect(exists (select 1 from public.favourites where user_id = '00000000-0000-0000-0000-00000000000a')
               and exists (select 1 from public.trip_members where user_id = '00000000-0000-0000-0000-00000000000a')
               and exists (select 1 from public.plan_save_keys where user_id = '00000000-0000-0000-0000-00000000000a'),
                   'before deletion A has a favourite, a trip membership and a save key');
select test.expect(exists (select 1 from public.favourite_places where user_id = '00000000-0000-0000-0000-00000000000a'),
                   'before deletion A still has its saved place (B''s delete did not reach it)');
delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
select test.expect(not exists (select 1 from public.trips where id = '30000000-0000-0000-0000-00000000000a'),
                   'deleting the account deletes the trip it owned');
select test.expect(not exists (select 1 from public.activities where trip_id = '30000000-0000-0000-0000-00000000000a')
               and not exists (select 1 from public.expenses where trip_id = '30000000-0000-0000-0000-00000000000a')
               and not exists (select 1 from public.packing_items where trip_id = '30000000-0000-0000-0000-00000000000a')
               and not exists (select 1 from public.trip_days where trip_id = '30000000-0000-0000-0000-00000000000a'),
                   'its days, activities, expenses and packing items are gone');
select test.expect(not exists (select 1 from public.profiles where user_id = '00000000-0000-0000-0000-00000000000a')
               and not exists (select 1 from public.favourites where user_id = '00000000-0000-0000-0000-00000000000a'),
                   'profile and favourites are gone');
select test.expect(not exists (select 1 from public.favourite_places where user_id = '00000000-0000-0000-0000-00000000000a'),
                   'its saved places are gone (DELETE /v1/me deletes the auth user)');
select test.expect(exists (select 1 from public.favourite_places where user_id = '00000000-0000-0000-0000-00000000000b'),
                   'other users'' saved places are untouched');
select test.expect(not exists (select 1 from public.trip_members where user_id = '00000000-0000-0000-0000-00000000000a'),
                   'its trip memberships are gone');
select test.expect(not exists (select 1 from public.plan_save_keys where user_id = '00000000-0000-0000-0000-00000000000a'),
                   'its save keys are gone');
select test.expect(exists (select 1 from public.plan_save_keys where user_id = '00000000-0000-0000-0000-00000000000b'),
                   'other users'' save keys are untouched');
select test.expect(exists (select 1 from public.favourites where user_id = '00000000-0000-0000-0000-00000000000b'),
                   'other users'' favourites are untouched');
select test.expect(exists (select 1 from public.trips where id = '30000000-0000-0000-0000-00000000000b'),
                   'other users'' trips are untouched');

-- ---------- 8. every public table has RLS on ----------
select test.expect(not exists (
  select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
), 'every table in public has RLS enabled');

-- ---------- 9. what the Supabase advisors flagged (structure checks, as postgres) ----------
select test.expect((select count(*) from pg_class c
                    where c.relnamespace = 'public'::regnamespace and c.relkind = 'v'
                      and coalesce(c.reloptions, '{}') @> array['security_invoker=true']) =
                   (select count(*) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'v'),
                   'every view in public is security_invoker (no definer views)');
select test.expect(not exists (
  select 1 from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.prosecdef
    and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
), 'no SECURITY DEFINER function in public can be executed by anon or signed-in users');
select test.expect(to_regprocedure('public.is_trip_member(uuid)') is null
               and to_regprocedure('public.can_edit_trip(uuid)') is null
               and to_regprocedure('public.is_trip_owner(uuid)') is null
               and to_regprocedure('private.is_trip_member(uuid)') is not null
               and to_regprocedure('private.can_edit_trip(uuid)') is not null
               and to_regprocedure('private.is_trip_owner(uuid)') is not null,
                   'the three membership helpers live in private only');
select test.expect(not has_schema_privilege('anon', 'private', 'usage')
               and has_schema_privilege('authenticated', 'private', 'usage'),
                   'only signed-in users (not anon) can use the private schema');
select test.expect(exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'activities_trip_day_idx')
               and not exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'activities_trip_idx'),
                   'activities has the (trip_id, day_id) index and no redundant trip_id-only index');
-- Every foreign key in public has an index that starts with its columns (what the advisor checks).
select test.expect(not exists (
  select 1 from pg_constraint c
  where c.contype = 'f' and c.connamespace = 'public'::regnamespace
    and not exists (
      select 1 from pg_index i
      where i.indrelid = c.conrelid
        and (string_to_array(i.indkey::text, ' ')::int2[])[1:cardinality(c.conkey)] = c.conkey
    )
), 'every foreign key in public has a covering index');

-- Migration 9: limits on the backend's login (they apply at login, so the app-level proof is in
-- backend/tests/test_smoke_db.py, which logs in as api_server through the pooler).
select test.expect((select rolconnlimit from pg_roles where rolname = 'api_server') = 25,
                   'api_server has a connection limit of 25');
select test.expect((select rolconfig from pg_roles where rolname = 'api_server')
                   @> array['statement_timeout=15s', 'idle_in_transaction_session_timeout=30s'],
                   'api_server has a 15s statement timeout and a 30s idle-in-transaction timeout');
select test.expect((select rolconnlimit from pg_roles where rolname = 'catalogue_importer') = -1,
                   'the importer role is not affected by the backend limits');

select 'ALL RLS CHECKS PASSED' as result;
