-- VoyageHub v2 · migration 1 of 7: shared helpers and enum types.
-- Written 2026-11-09 as a reviewed file only. NOT applied to any Supabase project.
-- Design notes: docs/architecture/database.md

-- Keeps updated_at honest on every table that has one.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- For tables with a version column (trips, activities): every update bumps it,
-- so two editors (v1.1) or a stale offline copy can detect a conflict.
create or replace function public.bump_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end;
$$;

-- Catalogue
create type public.destination_status as enum ('draft', 'ready', 'published');
create type public.place_kind as enum (
  'sight', 'museum', 'religious', 'fort_palace', 'park_nature',
  'market', 'viewpoint', 'neighbourhood', 'activity', 'other'
);
create type public.place_status as enum ('active', 'removed');
create type public.photo_status as enum ('candidate', 'approved', 'rejected');
create type public.fee_body as enum ('asi', 'state', 'other', 'none');
-- Where a price or opening hours came from. Only 'wikivoyage' values expire after 2 years.
create type public.data_source as enum ('official', 'owner', 'wikivoyage');
create type public.price_band as enum ('budget', 'mid', 'premium');
create type public.editorial_status as enum ('draft', 'reviewed', 'published');

-- Day blocks
create type public.day_slot as enum ('morning', 'afternoon', 'evening', 'full_day');
create type public.block_status as enum (
  'draft', 'auto_checked', 'claude_reviewed', 'owner_approved', 'needs_recheck'
);

-- Trips
create type public.trip_pace as enum ('relaxed', 'standard', 'packed');
create type public.member_role as enum ('owner', 'editor', 'viewer');
create type public.member_status as enum ('invited', 'active', 'left');
create type public.activity_kind as enum ('sight', 'meal', 'rest', 'travel', 'free_time', 'custom');
-- 'plan' = placed by the plan assembler (its text is an AI suggestion); 'user' = added by a person.
create type public.activity_source as enum ('plan', 'user');
create type public.packing_source as enum ('ai', 'user');
-- Fixed order from DESIGN.md: Stay, Food, Activities, Transport, Flights.
create type public.budget_category as enum ('stay', 'food', 'activities', 'transport', 'flights');
-- Expenses can also be 'other' (DESIGN.md: a sixth category goes into Other).
create type public.expense_category as enum ('stay', 'food', 'activities', 'transport', 'flights', 'other');
