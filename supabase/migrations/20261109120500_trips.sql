-- VoyageHub v2 · migration 5 of 7: trips and the rows shared inside a trip.
-- Written 2026-11-09 as a reviewed file only. NOT applied to any Supabase project.
-- Group-trip rules (screen-plan §4), prepared now so v1.1 adds code, not rework:
--   * access = "I am an active member of this trip", never "trip.user_id = me";
--   * the owner member row is created in the same statement as the trip (trigger);
--   * shared rows record created_by; expenses record paid_by;
--   * trips and activities carry a version for conflict detection.
-- created_by is nullable with ON DELETE SET NULL so a v1.1 trip handed to another
-- member survives the creator deleting their account.

create table public.trips (
  id                  uuid primary key default gen_random_uuid(),
  created_by          uuid default auth.uid() references auth.users (id) on delete set null,
  destination_id      uuid not null references public.destinations (id), -- no cascade: a destination with trips can't vanish
  title               text not null check (char_length(title) between 1 and 80),
  origin_code         text check (origin_code ~ '^[A-Z]{3}$'), -- IATA city or airport code
  start_date          date,
  end_date            date,
  days                smallint not null check (days between 1 and 14), -- first and last day both count
  travellers          smallint not null check (travellers between 1 and 50),
  budget_minor        bigint not null check (budget_minor > 0), -- trip budget: all travellers, whole trip
  budget_currency     char(3) not null check (budget_currency ~ '^[A-Z]{3}$'),
  interests           text[] not null default '{}',
  pace                public.trip_pace not null default 'standard',
  cover_photo_id      uuid references public.photos (id) on delete set null,
  plan_generator      text, -- e.g. 'blocks-v1'
  plan_model          text, -- null when no AI was used
  plan_prompt_version text,
  generated_at        timestamptz,
  version             integer not null default 1,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check ((start_date is null) = (end_date is null)),
  check (start_date is null or end_date - start_date + 1 = days)
);
create index trips_created_by_idx on public.trips (created_by);
create index trips_destination_idx on public.trips (destination_id);

create table public.trip_members (
  trip_id    uuid not null references public.trips (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       public.member_role not null,
  status     public.member_status not null default 'active',
  invited_by uuid references auth.users (id) on delete set null,
  joined_at  timestamptz,
  created_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);
create unique index trip_members_one_owner on public.trip_members (trip_id) where role = 'owner';
create index trip_members_user_idx on public.trip_members (user_id);

create table public.trip_days (
  id         uuid primary key default gen_random_uuid(),
  trip_id    uuid not null references public.trips (id) on delete cascade,
  day_number smallint not null check (day_number between 1 and 14),
  date       date, -- null for undated trips
  title      text check (char_length(title) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (trip_id, day_number),
  unique (trip_id, id) -- target of the composite FK below
);

create table public.activities (
  id                uuid primary key default gen_random_uuid(),
  trip_id           uuid not null references public.trips (id) on delete cascade,
  day_id            uuid not null,
  position          numeric not null, -- insert between two stops without renumbering
  kind              public.activity_kind not null,
  start_time        time,
  end_time          time,
  title             text not null check (char_length(title) between 1 and 120),
  place_id          uuid references public.places (id) on delete set null, -- catalogue place = can have a pin
  custom_place      text check (char_length(custom_place) <= 120), -- free text = never a pin
  block_id          uuid references public.day_blocks (id) on delete set null,
  ai_text           text check (char_length(ai_text) <= 400), -- block tip, shown as "AI suggestion"
  note              text check (char_length(note) <= 500),
  est_cost_minor    bigint check (est_cost_minor >= 0),
  est_cost_currency char(3) check (est_cost_currency ~ '^[A-Z]{3}$'),
  source            public.activity_source not null default 'user',
  created_by        uuid default auth.uid() references auth.users (id) on delete set null,
  version           integer not null default 1,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  -- the day must belong to the same trip
  foreign key (trip_id, day_id) references public.trip_days (trip_id, id) on delete cascade,
  check (place_id is null or custom_place is null),
  check ((est_cost_minor is null) = (est_cost_currency is null)),
  check (end_time is null or start_time is null or end_time > start_time),
  unique (day_id, position)
);
create index activities_trip_idx on public.activities (trip_id);
create index activities_place_idx on public.activities (place_id);

-- Planned budget per category, from the plan (estimates with sources) or edited by the user.
create table public.trip_budget_lines (
  trip_id       uuid not null references public.trips (id) on delete cascade,
  category      public.budget_category not null,
  amount_minor  bigint not null check (amount_minor >= 0),
  currency_code char(3) not null check (currency_code ~ '^[A-Z]{3}$'),
  basis         text not null check (basis in ('estimate', 'user')),
  source_note   text, -- e.g. 'Estimate · Wikivoyage 2026 prices, World Bank 2021 price levels'
  updated_at    timestamptz not null default now(),
  primary key (trip_id, category)
);

create table public.expenses (
  id            uuid primary key default gen_random_uuid(),
  trip_id       uuid not null references public.trips (id) on delete cascade,
  title         text not null check (char_length(title) between 1 and 80),
  amount_minor  bigint not null check (amount_minor > 0), -- exactly as typed
  currency_code char(3) not null check (currency_code ~ '^[A-Z]{3}$'),
  category      public.expense_category not null,
  spent_on      date not null default current_date,
  note          text check (char_length(note) <= 500),
  created_by    uuid default auth.uid() references auth.users (id) on delete set null,
  paid_by       uuid default auth.uid() references auth.users (id) on delete set null, -- UI in v1.1
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index expenses_trip_idx on public.expenses (trip_id);

create table public.packing_items (
  id         uuid primary key default gen_random_uuid(),
  trip_id    uuid not null references public.trips (id) on delete cascade,
  label      text not null check (char_length(trim(label)) between 1 and 80),
  group_name text not null default 'Other' check (char_length(group_name) between 1 and 40),
  quantity   smallint not null default 1 check (quantity between 1 and 99),
  is_packed  boolean not null default false,
  source     public.packing_source not null default 'user',
  position   numeric not null default 0,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- "Refresh suggestions" inserts with ON CONFLICT DO NOTHING, so it never duplicates or removes items.
create unique index packing_items_label_once on public.packing_items (trip_id, lower(trim(label)));

-- Indexes for the ON DELETE SET NULL actions that run when an account is deleted.
create index trip_members_invited_by_idx on public.trip_members (invited_by) where invited_by is not null;
create index activities_created_by_idx on public.activities (created_by) where created_by is not null;
create index activities_block_idx on public.activities (block_id) where block_id is not null;
create index expenses_created_by_idx on public.expenses (created_by) where created_by is not null;
create index expenses_paid_by_idx on public.expenses (paid_by) where paid_by is not null;
create index packing_items_created_by_idx on public.packing_items (created_by) where created_by is not null;
create index trips_cover_photo_idx on public.trips (cover_photo_id) where cover_photo_id is not null;

-- Triggers
create trigger trips_version before update on public.trips for each row execute function public.bump_version();
create trigger activities_version before update on public.activities for each row execute function public.bump_version();
create trigger trip_days_updated_at before update on public.trip_days for each row execute function public.set_updated_at();
create trigger trip_budget_lines_updated_at before update on public.trip_budget_lines for each row execute function public.set_updated_at();
create trigger expenses_updated_at before update on public.expenses for each row execute function public.set_updated_at();
create trigger packing_items_updated_at before update on public.packing_items for each row execute function public.set_updated_at();

-- A trip never exists without an owner: the owner row is written in the same statement.
create or replace function public.add_trip_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.created_by is null then
    raise exception 'a trip needs an owner' using errcode = '23502';
  end if;
  insert into public.trip_members (trip_id, user_id, role, status, joined_at)
  values (new.id, new.created_by, 'owner', 'active', now());
  return new;
end;
$$;

create trigger trips_add_owner after insert on public.trips
  for each row execute function public.add_trip_owner();

-- A trip with no active members left is deleted (account deletion in v1; "leave trip" in v1.1).
-- v1.1 adds the hand-over to another member before this point.
create or replace function public.delete_memberless_trip()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.trips t
  where t.id = old.trip_id
    and not exists (
      select 1 from public.trip_members m
      where m.trip_id = old.trip_id and m.status = 'active'
    );
  return null;
end;
$$;

create trigger trip_members_cleanup after delete on public.trip_members
  for each row execute function public.delete_memberless_trip();

-- Membership helpers used by every trip policy. SECURITY DEFINER so they can read
-- trip_members without recursing into its own policy; they only answer for the caller.
create or replace function public.is_trip_member(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.trip_members m
    where m.trip_id = p_trip_id and m.user_id = (select auth.uid()) and m.status = 'active'
  );
$$;

create or replace function public.can_edit_trip(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.trip_members m
    where m.trip_id = p_trip_id and m.user_id = (select auth.uid())
      and m.status = 'active' and m.role in ('owner', 'editor')
  );
$$;

create or replace function public.is_trip_owner(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.trip_members m
    where m.trip_id = p_trip_id and m.user_id = (select auth.uid())
      and m.status = 'active' and m.role = 'owner'
  );
$$;

-- Set, change or clear a trip's dates; day dates follow in the same transaction.
-- SECURITY INVOKER: RLS decides whether the caller may edit this trip.
create or replace function public.set_trip_dates(p_trip_id uuid, p_start_date date)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.trips
  set start_date = p_start_date,
      end_date = p_start_date + days - 1
  where id = p_trip_id;
  if not found then
    raise exception 'trip not found or not editable' using errcode = '42501';
  end if;
  update public.trip_days
  set date = p_start_date + day_number - 1
  where trip_id = p_trip_id;
end;
$$;

-- RLS
alter table public.trips             enable row level security;
alter table public.trip_members      enable row level security;
alter table public.trip_days         enable row level security;
alter table public.activities        enable row level security;
alter table public.trip_budget_lines enable row level security;
alter table public.expenses          enable row level security;
alter table public.packing_items     enable row level security;

-- trips
-- Note: INSERT … RETURNING on trips fails this policy (the owner row is written by an AFTER
-- trigger, after RETURNING is checked). Only the backend creates trips: it makes the uuid
-- itself and inserts without RETURNING. Kept this way so a member who left (v1.1) can't read on.
create policy "members read trips" on public.trips
  for select to authenticated using (public.is_trip_member(id));
-- Only for published catalogue destinations (the sub-select runs under the destinations policy).
create policy "create own trips" on public.trips
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and exists (select 1 from public.destinations d where d.id = destination_id)
  );
create policy "editors update trips" on public.trips
  for update to authenticated
  using (public.can_edit_trip(id)) with check (public.can_edit_trip(id));
create policy "owners delete trips" on public.trips
  for delete to authenticated using (public.is_trip_owner(id));

-- trip_members: read-only for clients in v1 (the owner row comes from the trigger).
create policy "members read members" on public.trip_members
  for select to authenticated using (public.is_trip_member(trip_id));

-- trip_days
create policy "members read days" on public.trip_days
  for select to authenticated using (public.is_trip_member(trip_id));
create policy "editors add days" on public.trip_days
  for insert to authenticated with check (public.can_edit_trip(trip_id));
create policy "editors update days" on public.trip_days
  for update to authenticated
  using (public.can_edit_trip(trip_id)) with check (public.can_edit_trip(trip_id));
create policy "editors delete days" on public.trip_days
  for delete to authenticated using (public.can_edit_trip(trip_id));

-- activities
create policy "members read activities" on public.activities
  for select to authenticated using (public.is_trip_member(trip_id));
create policy "editors add activities" on public.activities
  for insert to authenticated
  with check (public.can_edit_trip(trip_id) and created_by = (select auth.uid()));
create policy "editors update activities" on public.activities
  for update to authenticated
  using (public.can_edit_trip(trip_id)) with check (public.can_edit_trip(trip_id));
create policy "editors delete activities" on public.activities
  for delete to authenticated using (public.can_edit_trip(trip_id));

-- trip_budget_lines
create policy "members read budget lines" on public.trip_budget_lines
  for select to authenticated using (public.is_trip_member(trip_id));
create policy "editors add budget lines" on public.trip_budget_lines
  for insert to authenticated with check (public.can_edit_trip(trip_id));
create policy "editors update budget lines" on public.trip_budget_lines
  for update to authenticated
  using (public.can_edit_trip(trip_id)) with check (public.can_edit_trip(trip_id));
create policy "editors delete budget lines" on public.trip_budget_lines
  for delete to authenticated using (public.can_edit_trip(trip_id));

-- expenses: paid_by must be an active member of the same trip.
create policy "members read expenses" on public.expenses
  for select to authenticated using (public.is_trip_member(trip_id));
create policy "editors add expenses" on public.expenses
  for insert to authenticated
  with check (
    public.can_edit_trip(trip_id)
    and created_by = (select auth.uid())
    and (paid_by is null or exists (
      select 1 from public.trip_members m
      where m.trip_id = expenses.trip_id and m.user_id = expenses.paid_by and m.status = 'active'
    ))
  );
create policy "editors update expenses" on public.expenses
  for update to authenticated
  using (public.can_edit_trip(trip_id))
  with check (
    public.can_edit_trip(trip_id)
    and (paid_by is null or exists (
      select 1 from public.trip_members m
      where m.trip_id = expenses.trip_id and m.user_id = expenses.paid_by and m.status = 'active'
    ))
  );
create policy "editors delete expenses" on public.expenses
  for delete to authenticated using (public.can_edit_trip(trip_id));

-- packing_items
create policy "members read packing" on public.packing_items
  for select to authenticated using (public.is_trip_member(trip_id));
create policy "editors add packing" on public.packing_items
  for insert to authenticated
  with check (public.can_edit_trip(trip_id) and created_by = (select auth.uid()));
create policy "editors update packing" on public.packing_items
  for update to authenticated
  using (public.can_edit_trip(trip_id)) with check (public.can_edit_trip(trip_id));
create policy "editors delete packing" on public.packing_items
  for delete to authenticated using (public.can_edit_trip(trip_id));
