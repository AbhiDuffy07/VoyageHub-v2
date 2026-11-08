-- VoyageHub v2 · migration 3 of 7: day blocks and travel times.
-- Written 2026-11-09 as a reviewed file only. NOT applied to any Supabase project.
-- Backend-only tables: the app never reads them directly (it sees the assembled
-- plan in its trip). RLS is on with no anon/authenticated policies; the importer
-- and backend policies are in migration 7.

-- A morning, afternoon or evening (or full day) in one area, built only from catalogue places.
-- Prices, hours and photos are NOT stored here: they are read from the catalogue at plan time.
create table public.day_blocks (
  id                uuid primary key default gen_random_uuid(),
  key               text not null unique check (key ~ '^[a-z0-9-]+$'), -- e.g. 'jai-oldcity-am-01'
  destination_id    uuid not null references public.destinations (id) on delete cascade,
  area_id           uuid references public.areas (id) on delete set null,
  version           smallint not null default 1,
  status            public.block_status not null default 'draft',
  slot              public.day_slot not null,
  interests         text[] not null default '{}',
  effort            text check (effort in ('easy', 'moderate', 'active')),
  effort_note       text check (char_length(effort_note) <= 80), -- e.g. 'steep climb'
  good_months       smallint[] not null default array[1,2,3,4,5,6,7,8,9,10,11,12]::smallint[]
                    check (good_months <@ array[1,2,3,4,5,6,7,8,9,10,11,12]::smallint[]),
  avoid_midday_heat boolean not null default false,
  indoor_share      numeric(3,2) check (indoor_share between 0 and 1),
  walk_m            integer check (walk_m >= 0),
  inner_travel_min  smallint check (inner_travel_min >= 0),
  -- AI-drafted text (from the stops' source text only), shown with an "AI suggestion" tag.
  title             text check (char_length(title) <= 60),
  intro             text check (char_length(intro) <= 400),
  model_id          text,
  prompt_version    text,
  generated_at      timestamptz,
  check_failures    jsonb not null default '[]' check (jsonb_typeof(check_failures) = 'array'),
  review_notes      text, -- Claude review flags
  reviewed_at       timestamptz,
  approved_by       text,
  approved_at       timestamptz,
  provenance        jsonb not null default '{}', -- per-stop source URL, revision ID, lastedit
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (status <> 'owner_approved' or (approved_at is not null and title is not null))
);
create index day_blocks_destination_status_idx on public.day_blocks (destination_id, status);
create index day_blocks_area_idx on public.day_blocks (area_id) where area_id is not null;

create table public.day_block_stops (
  block_id    uuid not null references public.day_blocks (id) on delete cascade,
  position    smallint not null check (position > 0),
  -- RESTRICT: places are soft-deleted (status 'removed' → block needs_recheck), never silently dropped from an approved block.
  place_id    uuid not null references public.places (id) on delete restrict,
  min_minutes smallint not null check (min_minutes > 0),
  max_minutes smallint not null,
  tip         text check (char_length(tip) <= 200), -- AI suggestion, ≤ 30 words
  primary key (block_id, position),
  unique (block_id, place_id),
  check (max_minutes >= min_minutes)
);
create index day_block_stops_place_idx on public.day_block_stops (place_id);

-- Walking and road times between places of one city, from OSRM run on an
-- OpenStreetMap extract during the monthly import. Credit: © OpenStreetMap contributors.
-- Treated as an ODbL derivative database: supplied under the ODbL on request.
create table public.travel_times (
  destination_id uuid not null references public.destinations (id) on delete cascade,
  from_place_id  uuid not null references public.places (id) on delete cascade,
  to_place_id    uuid not null references public.places (id) on delete cascade,
  mode           text not null check (mode in ('foot', 'car')),
  duration_s     integer not null check (duration_s >= 0), -- free-flow; no traffic
  distance_m     integer not null check (distance_m >= 0),
  osm_data_date  date not null,
  computed_at    timestamptz not null default now(),
  primary key (from_place_id, to_place_id, mode),
  check (from_place_id <> to_place_id)
);
create index travel_times_destination_idx on public.travel_times (destination_id);
create index travel_times_to_place_idx on public.travel_times (to_place_id);

create trigger day_blocks_updated_at before update on public.day_blocks
  for each row execute function public.set_updated_at();

alter table public.day_blocks      enable row level security;
alter table public.day_block_stops enable row level security;
alter table public.travel_times    enable row level security;
