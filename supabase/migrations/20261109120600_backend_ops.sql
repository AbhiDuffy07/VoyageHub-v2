-- VoyageHub v2 · migration 6 of 7: backend and pipeline bookkeeping.
-- Written 2026-11-09 as a reviewed file only. NOT applied to any Supabase project.
-- No client access: RLS is on with no anon/authenticated policies; the backend and
-- importer policies are in migration 7.

-- One row per currency per day per provider. History is never overwritten.
create table public.fx_rates (
  rate_date  date not null, -- exactly as the provider returned it (Frankfurter v2 blended rates carry the request date)
  base       char(3) not null check (base ~ '^[A-Z]{3}$'),
  quote      char(3) not null check (quote ~ '^[A-Z]{3}$'),
  rate       numeric(24, 12) not null check (rate > 0),
  provider   text not null, -- 'frankfurter-v2', 'exchangerate-api-open'
  fetched_at timestamptz not null default now(),
  primary key (rate_date, base, quote, provider)
);
create index fx_rates_latest_idx on public.fx_rates (base, quote, rate_date desc);

-- Shared cache for outbound calls (weather, flights, tours). In the database so it
-- survives Cloud Run scaling to zero. The key includes every input that changes the result.
create table public.ext_cache (
  key        text primary key,
  source     text not null,
  payload    jsonb not null,
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index ext_cache_expires_idx on public.ext_cache (expires_at);

-- Validated AI output only. key = sha256 of every input the model receives + model + prompt version.
create table public.ai_cache (
  key            text primary key check (key ~ '^[0-9a-f]{64}$'),
  kind           text not null check (kind in ('suggestions', 'packing', 'block_text')),
  inputs         jsonb not null,
  output         jsonb not null,
  model          text not null,
  prompt_version text not null,
  created_at     timestamptz not null default now(),
  expires_at     timestamptz
);

-- Token budget guard shared by the API and the nightly batch (Groq free: 200,000 tokens/day per model).
create table public.ai_usage (
  day        date not null,
  provider   text not null,
  model      text not null,
  requests   integer not null default 0 check (requests >= 0),
  tokens_in  bigint not null default 0 check (tokens_in >= 0),
  tokens_out bigint not null default 0 check (tokens_out >= 0),
  primary key (day, provider, model)
);

-- Daily plan limit and "one generation in flight per user".
create table public.plan_requests (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  destination_id uuid references public.destinations (id) on delete set null,
  status         text not null default 'running' check (status in ('running', 'succeeded', 'failed')),
  trip_id        uuid references public.trips (id) on delete set null,
  error_code     text,
  created_at     timestamptz not null default now(),
  finished_at    timestamptz,
  check (status = 'running' or finished_at is not null)
);
create unique index plan_requests_one_running on public.plan_requests (user_id) where status = 'running';
create index plan_requests_user_day_idx on public.plan_requests (user_id, created_at);
create index plan_requests_trip_idx on public.plan_requests (trip_id) where trip_id is not null;
create index plan_requests_destination_idx on public.plan_requests (destination_id) where destination_id is not null;

create table public.import_runs (
  id          uuid primary key default gen_random_uuid(),
  job         text not null,
  city_slug   text,
  status      text not null default 'running' check (status in ('running', 'succeeded', 'failed')),
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  stats       jsonb not null default '{}',
  report      jsonb, -- readiness report and other summaries
  error       text,
  check (status = 'running' or finished_at is not null)
);
create index import_runs_job_idx on public.import_runs (job, started_at desc);

alter table public.fx_rates      enable row level security;
alter table public.ext_cache     enable row level security;
alter table public.ai_cache      enable row level security;
alter table public.ai_usage      enable row level security;
alter table public.plan_requests enable row level security;
alter table public.import_runs   enable row level security;
