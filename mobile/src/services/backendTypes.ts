// Response shapes of the backend (/v1), as the app reads them. Mirrors the Pydantic models in
// backend/app/routers/favourites.py and account.py; the server validates every response against them.
// Fields the app does not read yet are left out; unknown fields are ignored (api-contract.md §6).

import type { Credit, Photo } from './catalogue/types';

export interface Favourite {
  city_slug: string;
  created_at: string;
}

export interface FavouriteList {
  favourites: Favourite[];
}

export interface FavouriteSet {
  city_slug: string;
  favourite: boolean;
}

/** A saved sight (backend/app/routers/favourite_places.py). Name and QID were taken from the catalogue when saved. */
export interface SavedPlace {
  city_slug: string;
  place_key: string;
  wikidata_qid: string | null;
  place_name: string;
  created_at: string;
}

export interface SavedPlaceList {
  places: SavedPlace[];
}

/** PUT's answer: the row that is really saved. Its key can differ from the one sent (same QID already saved). */
export interface PlaceSaved {
  city_slug: string;
  place_key: string;
  wikidata_qid: string | null;
  favourite: true;
}

export interface Deleted {
  deleted: boolean;
}

// Plans and trips: backend/app/planner/schemas.py and backend/app/trips/schemas.py.

export type Pace = 'relaxed' | 'standard' | 'packed';

/** The fixed interest list (api-contract.md); the backend refuses any other value. */
export const INTERESTS = [
  'history',
  'architecture',
  'spiritual',
  'food',
  'nature',
  'markets',
  'photography',
  'family',
  'nightlife',
  'shopping',
  'adventure',
  'relaxing',
] as const;
export type Interest = (typeof INTERESTS)[number];

export interface PlanDraftRequest {
  city: string;
  days: number;
  pace: Pace;
  interests: Interest[];
}

export interface PlanStop {
  name: string;
  lat: number | null;
  long: number | null;
  minutes_min: number | null;
  minutes_max: number | null;
  photo: Photo | null;
}

export interface PlanBlock {
  id: string;
  slot: string;
  title: string | null;
  intro: string | null;
  minutes: number;
  walk_km: number | null;
  day_trip: boolean;
  note: string | null;
  note_from_ai: boolean;
  stops: PlanStop[];
}

/** One side of a day's cost estimate. `complete: false` means some blocks had no price. */
export interface DayCostSide {
  currency: string;
  low_minor: number;
  high_minor: number;
  complete: boolean;
}

export interface DayCost {
  label: 'estimate';
  foreigner: DayCostSide | null;
  resident: DayCostSide | null;
}

export interface PlanDay {
  day: number;
  title: string;
  title_from_ai: boolean;
  free_day: boolean;
  minutes: number;
  blocks: PlanBlock[];
  cost: DayCost | null;
  /** Only on a saved trip with a start date: "2026-03-12". */
  date?: string | null;
}

export type Provider = 'groq' | 'gemini' | 'openrouter' | 'rules';

export interface PlanDraft {
  city: { slug: string; title: string; version: string; timezone: string | null; hero: Photo | null };
  days: PlanDay[];
  disclaimer: string;
  credits: Credit[];
  // fallback_reason is the draft's own extra (why the rules path answered); the save request refuses it.
  generated_by: { provider: Provider; prompt_version: string | null; fallback_reason?: string | null };
}

/** What the draft's choices look like when sent back to save: ids and AI text only, never facts. */
export interface SavedPlan {
  days: { title: string | null; blocks: { id: string; note: string | null }[] }[];
}

export interface SavePlanRequest extends PlanDraftRequest {
  plan: SavedPlan;
  generated_by: { provider: Provider; prompt_version: string | null };
  travellers: number;
  budget_minor: number;
  budget_currency: string;
  /** "2026-03-12"; left out for an undated trip (it lands under Saved). */
  start_date?: string;
}

export interface TripCreated {
  trip_id: string;
}

export interface TripSummary {
  id: string;
  city_slug: string;
  title: string;
  days: number;
  start_date: string | null;
  end_date: string | null;
  travellers: number;
  budget_minor: number;
  budget_currency: string;
  pace: string;
  created_at: string;
}

export interface TripPage {
  trips: TripSummary[];
  next_cursor: string | null;
}

export interface TripDetail {
  trip: TripSummary & {
    interests: string[];
    origin_code: string | null;
    catalogue_version: string | null;
    generated_by: { provider: string; prompt_version: string | null };
  };
  days: PlanDay[];
  disclaimer: string;
  credits: Credit[];
}

// GET /v1/weather (backend/app/routers/weather.py).

export type Condition = 'clear' | 'partly_cloudy' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'thunderstorm';

export interface WeatherDay {
  date: string;
  mode: 'forecast' | 'typical';
  temp_max_c: number;
  temp_min_c: number;
  /** Null when the code was not one the backend knows. */
  condition: Condition | null;
}

export interface WeatherAttribution {
  text: string;
  url: string;
  licence: string;
  licence_url: string;
  note: string;
}

export interface TripWeather {
  days: WeatherDay[];
  attribution: WeatherAttribution;
}
