-- VoyageHub v2 · migration 11: Idempotency-Key for saving a plan (POST /v1/plans).
-- Written 2026-11-26 as a reviewed file only. NOT applied to any Supabase project.
-- Owner decision 2026-11-26 (docs/architecture/database.md §9b). The catalogue lock-down that
-- was planned as "migration 11" is now migration 12.
--
-- Why: a double tap on "Save" (or a retry after a lost reply) must save one trip, not two.
-- The app sends an Idempotency-Key; the backend keeps (user, key) -> trip for 24 hours, so a
-- repeat answers with the trip already saved. It is a table, not memory, because the backend
-- runs on more than one Cloud Run instance and restarts.
--   * one row per user and key; written by the backend, as the user, in the same transaction
--     as the trip it points at;
--   * the backend deletes the user's rows older than 24 hours whenever it stores a new key, and
--     ignores older rows when it looks a key up;
--   * rows go with the user's account and with the trip (on delete cascade).
-- Applied migrations 1–10 are not edited.

create table public.plan_save_keys (
  user_id      uuid not null references auth.users (id) on delete cascade,
  key          uuid not null,
  request_hash text not null check (request_hash ~ '^[0-9a-f]{64}$'), -- sha256 of the request body
  trip_id      uuid not null references public.trips (id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (user_id, key) -- starts with user_id, so it also covers that foreign key
);
-- One key per trip: the backend writes exactly one per save, and it bounds the rows a client
-- can write through the Data API to its trips (themselves capped by the backend). Also
-- covers the trips foreign key.
create unique index plan_save_keys_trip_key on public.plan_save_keys (trip_id);

alter table public.plan_save_keys enable row level security;

-- (select auth.uid()) is evaluated once per query, not once per row.
create policy "read own save keys" on public.plan_save_keys
  for select to authenticated using (user_id = (select auth.uid()));
-- Only for a trip the caller created (the sub-select runs under the trips read policy).
create policy "add own save keys" on public.plan_save_keys
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.trips t where t.id = trip_id and t.created_by = (select auth.uid()))
  );
create policy "remove own save keys" on public.plan_save_keys
  for delete to authenticated using (user_id = (select auth.uid()));

-- No update: a key can't be pointed at another trip later. Insert is limited to the columns
-- the backend writes, so created_at is always the server's now() and no key can be made to
-- outlive its 24 hours. A client writing its own rows through the Data API can only block
-- its own keys.
grant select, delete on public.plan_save_keys to authenticated;
grant insert (user_id, key, request_hash, trip_id) on public.plan_save_keys to authenticated;
