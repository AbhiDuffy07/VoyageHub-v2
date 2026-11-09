-- VoyageHub v2 · migration 2 of 7: the public catalogue (read-only for the app).
-- Written 2026-11-09 as a reviewed file only. NOT applied to any Supabase project.
-- Rows are written only by the import pipeline (role catalogue_importer, migration 7).
-- Every source-derived field keeps where it came from and when it was read.

create table public.countries (
  code          char(2) primary key check (code ~ '^[A-Z]{2}$'),
  name          text not null,
  currency_code char(3) not null check (currency_code ~ '^[A-Z]{3}$'),
  continent     text not null,
  visa_info_url text, -- official government page, owner-curated (never a scraped visa dataset)
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.destinations (
  id                      uuid primary key default gen_random_uuid(),
  slug                    text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name                    text not null,
  region                  text, -- state or province
  country_code            char(2) not null references public.countries (code),
  lat                     double precision check (lat between -90 and 90),
  lng                     double precision check (lng between -180 and 180),
  timezone                text not null,
  wikidata_id             text unique check (wikidata_id ~ '^Q[0-9]+$'),
  wikivoyage_page         text,
  wikivoyage_status       text check (wikivoyage_status in ('outline', 'usable', 'guide', 'star')),
  wikivoyage_revid        bigint,
  category_tags           text[] not null default '{}', -- AI-drafted, owner-reviewed
  best_months             smallint[] not null default '{}'
                          check (best_months <@ array[1,2,3,4,5,6,7,8,9,10,11,12]::smallint[]),
  intro                   text, -- one owner-reviewed line
  wiki_summary            text,
  wiki_summary_url        text,
  wiki_summary_fetched_at timestamptz,
  hero_photo_id           uuid, -- FK added below, after photos exists
  featured_rank           smallint,
  popular_rank            smallint, -- "Popular picks", owner-curated
  status                  public.destination_status not null default 'draft',
  published_at            timestamptz,
  source_read_at          timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  check ((lat is null) = (lng is null)),
  check (status <> 'published' or published_at is not null),
  check ((wiki_summary is null) = (wiki_summary_url is null))
);
create index destinations_country_idx on public.destinations (country_code);

-- Walking-distance clusters of places, made by the pipeline (used by blocks and meal slots).
create table public.areas (
  id             uuid primary key default gen_random_uuid(),
  destination_id uuid not null references public.destinations (id) on delete cascade,
  slug           text not null check (slug ~ '^[a-z0-9-]+$'),
  name           text not null,
  lat            double precision not null check (lat between -90 and 90),
  lng            double precision not null check (lng between -180 and 180),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (destination_id, slug)
);

-- Attractions and other catalogue places. No coordinates = no map pin (product rule).
create table public.places (
  id                         uuid primary key default gen_random_uuid(),
  destination_id             uuid not null references public.destinations (id) on delete cascade,
  area_id                    uuid references public.areas (id) on delete set null,
  name                       text not null,
  kind                       public.place_kind not null default 'other',
  description                text,
  description_source_url     text,
  description_licence        text, -- e.g. 'CC BY-SA 4.0'
  lat                        double precision check (lat between -90 and 90),
  lng                        double precision check (lng between -180 and 180),
  wikidata_id                text check (wikidata_id ~ '^Q[0-9]+$'),
  wikivoyage_listing_key     text, -- page title + listing name: the import's upsert key
  is_unesco                  boolean not null default false,
  fee_body                   public.fee_body, -- null = not known yet
  hours_text                 text,
  hours_source               public.data_source,
  hours_source_url           text,
  hours_as_of                date,
  closed_weekdays            smallint[] check (closed_weekdays <@ array[1,2,3,4,5,6,7]::smallint[]), -- ISO: 1 = Monday
  closed_weekdays_source_url text,
  duration_min_minutes       smallint check (duration_min_minutes > 0),
  duration_max_minutes       smallint,
  is_indoor                  boolean,
  is_day_trip                boolean not null default false,
  status                     public.place_status not null default 'active',
  source_url                 text not null,
  source_revid               bigint,
  source_read_at             timestamptz not null,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now(),
  check ((lat is null) = (lng is null)),
  check (num_nulls(hours_text, hours_source, hours_source_url, hours_as_of) in (0, 4)),
  check ((closed_weekdays is null) = (closed_weekdays_source_url is null)),
  check (duration_max_minutes is null or duration_max_minutes >= duration_min_minutes),
  unique (destination_id, wikivoyage_listing_key),
  unique (destination_id, wikidata_id)
);
create index places_destination_idx on public.places (destination_id);
create index places_area_idx on public.places (area_id);

-- Entry prices. Official fees (ASI, state departments) beat Wikivoyage prices.
create table public.place_prices (
  id            uuid primary key default gen_random_uuid(),
  place_id      uuid not null references public.places (id) on delete cascade,
  audience      text not null check (audience in ('all', 'indian', 'foreigner', 'saarc_bimstec', 'child', 'student')),
  amount_minor  bigint not null check (amount_minor >= 0), -- 0 = free
  currency_code char(3) not null check (currency_code ~ '^[A-Z]{3}$'),
  source        public.data_source not null,
  set_by        public.fee_body, -- which body set the fee, when known
  source_url    text not null,
  as_of         date not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (place_id, audience, source)
);

-- Photos: Wikimedia Commons (or Openverse CC) files, owner-approved, copied to our storage.
create table public.photos (
  id             uuid primary key default gen_random_uuid(),
  destination_id uuid references public.destinations (id) on delete cascade,
  place_id       uuid references public.places (id) on delete cascade,
  commons_file   text not null, -- 'File:…' title; the hotlink fallback is built from it
  file_page_url  text not null,
  author         text not null,
  licence_code   text not null check (licence_code ~ '^(CC0|PD|FAL|CC-BY(-SA)?-[234]\.[05])$'),
  licence_url    text not null,
  width          integer not null check (width > 0),
  height         integer not null check (height > 0),
  is_cropped     boolean not null default false,
  storage_path   text, -- null until copied to Supabase Storage
  sort_order     smallint not null default 0,
  status         public.photo_status not null default 'candidate',
  rejected_reason text,
  approved_by    text,
  approved_at    timestamptz,
  last_checked_at timestamptz, -- monthly file + licence check
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (num_nonnulls(destination_id, place_id) = 1),
  check (status <> 'approved' or approved_at is not null),
  unique (destination_id, commons_file),
  unique (place_id, commons_file)
);
create index photos_place_idx on public.photos (place_id);

alter table public.destinations
  add constraint destinations_hero_photo_fk
  foreign key (hero_photo_id) references public.photos (id) on delete set null;
create index destinations_hero_photo_idx on public.destinations (hero_photo_id) where hero_photo_id is not null;

-- Stay and food price bands, aggregated from dated Wikivoyage Sleep/Eat prices.
create table public.price_bands (
  id                 uuid primary key default gen_random_uuid(),
  destination_id     uuid not null references public.destinations (id) on delete cascade,
  category           text not null check (category in ('stay', 'food')),
  band               public.price_band not null,
  unit               text not null check (unit in ('per_room_night', 'per_person_meal')),
  min_minor          bigint not null check (min_minor >= 0),
  max_minor          bigint not null,
  currency_code      char(3) not null check (currency_code ~ '^[A-Z]{3}$'),
  sample_count       smallint not null check (sample_count > 0),
  newest_source_year smallint not null,
  sources            jsonb not null default '[]' check (jsonb_typeof(sources) = 'array'),
  computed_at        timestamptz not null default now(),
  check (max_minor >= min_minor),
  unique (destination_id, category, band)
);

-- Labelled daily-cost estimate per person per day (owner answer 2026-11-09): anchors + ICP scaling.
create table public.cost_estimates (
  destination_id uuid not null references public.destinations (id) on delete cascade,
  band           public.price_band not null,
  category       public.budget_category not null check (category <> 'flights'),
  amount_minor   bigint not null check (amount_minor >= 0),
  currency_code  char(3) not null check (currency_code ~ '^[A-Z]{3}$'),
  method         text not null, -- e.g. 'wikivoyage-anchors' or 'icp-scaled-from:jaipur'
  sources        jsonb not null default '[]' check (jsonb_typeof(sources) = 'array'),
  source_year    smallint not null,
  computed_at    timestamptz not null default now(),
  primary key (destination_id, band, category)
);

-- Editorial content, owner-reviewed in the Supabase dashboard.
create table public.collections (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique check (slug ~ '^[a-z0-9-]+$'),
  title          text not null,
  intro          text,
  cover_photo_id uuid references public.photos (id) on delete set null,
  status         public.editorial_status not null default 'draft',
  sort_order     smallint not null default 0,
  published_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index collections_cover_photo_idx on public.collections (cover_photo_id) where cover_photo_id is not null;

create table public.collection_items (
  collection_id  uuid not null references public.collections (id) on delete cascade,
  destination_id uuid not null references public.destinations (id) on delete cascade,
  position       smallint not null,
  primary key (collection_id, destination_id),
  unique (collection_id, position)
);
create index collection_items_destination_idx on public.collection_items (destination_id);

create table public.stories (
  id             uuid primary key default gen_random_uuid(),
  destination_id uuid not null references public.destinations (id) on delete cascade,
  slug           text not null unique check (slug ~ '^[a-z0-9-]+$'),
  title          text not null,
  chapters       jsonb not null default '[]' check (jsonb_typeof(chapters) = 'array'), -- [{heading, text, photo_ids, place_ids}]
  status         public.editorial_status not null default 'draft',
  ai_drafted     boolean not null default true,
  reviewed_by    text,
  reviewed_at    timestamptz,
  published_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (status = 'draft' or reviewed_at is not null) -- "reviewed" is required before publishing
);
create index stories_destination_idx on public.stories (destination_id);

-- updated_at triggers
create trigger countries_updated_at before update on public.countries for each row execute function public.set_updated_at();
create trigger destinations_updated_at before update on public.destinations for each row execute function public.set_updated_at();
create trigger areas_updated_at before update on public.areas for each row execute function public.set_updated_at();
create trigger places_updated_at before update on public.places for each row execute function public.set_updated_at();
create trigger place_prices_updated_at before update on public.place_prices for each row execute function public.set_updated_at();
create trigger photos_updated_at before update on public.photos for each row execute function public.set_updated_at();
create trigger collections_updated_at before update on public.collections for each row execute function public.set_updated_at();
create trigger stories_updated_at before update on public.stories for each row execute function public.set_updated_at();

-- What the app may show, with the owner's rules applied in ONE place:
-- Wikivoyage hours and prices only when ≤ 2 years old; official fees beat other sources.
-- Clients get NO grant on the base tables `places` and `place_prices` (migration 7), so these
-- views are the only way in. They therefore run with the view owner's rights (not
-- security_invoker) and carry the "active place of a published destination" filter themselves.
-- The Supabase security advisor flags definer views; this one is deliberate and read-only.
create view public.places_visible as
select
  p.id, p.destination_id, p.area_id, p.name, p.kind, p.description,
  p.description_source_url, p.description_licence, p.lat, p.lng, p.wikidata_id,
  p.is_unesco, p.fee_body, p.is_indoor, p.is_day_trip,
  p.duration_min_minutes, p.duration_max_minutes,
  case when p.hours_source <> 'wikivoyage' or p.hours_as_of >= current_date - interval '2 years'
       then p.hours_text end as hours_text,
  case when p.hours_source <> 'wikivoyage' or p.hours_as_of >= current_date - interval '2 years'
       then p.hours_source end as hours_source,
  case when p.hours_source <> 'wikivoyage' or p.hours_as_of >= current_date - interval '2 years'
       then p.hours_source_url end as hours_source_url,
  case when p.hours_source <> 'wikivoyage' or p.hours_as_of >= current_date - interval '2 years'
       then p.hours_as_of end as hours_as_of,
  p.closed_weekdays, p.closed_weekdays_source_url
from public.places p
join public.destinations d on d.id = p.destination_id and d.status = 'published'
where p.status = 'active';

create view public.place_prices_visible as
select distinct on (pp.place_id, pp.audience)
  pp.id, pp.place_id, pp.audience, pp.amount_minor, pp.currency_code,
  pp.source, pp.set_by, pp.source_url, pp.as_of
from public.place_prices pp
join public.places p on p.id = pp.place_id and p.status = 'active'
join public.destinations d on d.id = p.destination_id and d.status = 'published'
where pp.source <> 'wikivoyage' or pp.as_of >= current_date - interval '2 years'
order by pp.place_id, pp.audience,
  case pp.source when 'official' then 0 when 'owner' then 1 else 2 end,
  pp.as_of desc;

-- RLS: on for every table. The app (anon + authenticated) reads published rows only.
-- Importer and backend policies are in migration 7, next to the roles they name.
alter table public.countries        enable row level security;
alter table public.destinations     enable row level security;
alter table public.areas            enable row level security;
alter table public.places           enable row level security;
alter table public.place_prices     enable row level security;
alter table public.photos           enable row level security;
alter table public.price_bands      enable row level security;
alter table public.cost_estimates   enable row level security;
alter table public.collections      enable row level security;
alter table public.collection_items enable row level security;
alter table public.stories          enable row level security;

create policy "countries are public" on public.countries
  for select to anon, authenticated using (true);

create policy "published destinations are public" on public.destinations
  for select to anon, authenticated using (status = 'published');

-- The sub-selects below run under the destinations policy, so they only match published rows.
create policy "areas of published destinations" on public.areas
  for select to anon, authenticated
  using (exists (select 1 from public.destinations d where d.id = destination_id));

-- places and place_prices: no client policies on purpose (clients read the two views above).

create policy "approved photos of visible items" on public.photos
  for select to anon, authenticated
  using (
    status = 'approved'
    and (
      exists (select 1 from public.destinations d where d.id = destination_id)
      or exists (select 1 from public.places_visible p where p.id = place_id)
    )
  );

create policy "price bands of published destinations" on public.price_bands
  for select to anon, authenticated
  using (exists (select 1 from public.destinations d where d.id = destination_id));

create policy "cost estimates of published destinations" on public.cost_estimates
  for select to anon, authenticated
  using (exists (select 1 from public.destinations d where d.id = destination_id));

create policy "published collections" on public.collections
  for select to anon, authenticated using (status = 'published');

create policy "items of published collections" on public.collection_items
  for select to anon, authenticated
  using (
    exists (select 1 from public.collections c where c.id = collection_id)
    and exists (select 1 from public.destinations d where d.id = destination_id)
  );

create policy "published stories of published destinations" on public.stories
  for select to anon, authenticated
  using (status = 'published' and exists (select 1 from public.destinations d where d.id = destination_id));
