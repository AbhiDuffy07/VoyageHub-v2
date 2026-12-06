// What the Trip screen shows for one day, worked out from the plan: walking legs, weather chips and stop sources.
// Pure, so it is tested without rendering.

import type { Condition, PlanDay, PlanStop, SavedPlace, WeatherDay } from '../../services/backendTypes';
import type { CityFile } from '../../services/catalogue/types';
import type { CategoryKey } from '../../services/catalogue/categories';
import { categorise, cleanName } from '../catalogue/interimCategory';
import { metresBetween } from '../catalogue/showcasePlaces';

// DESIGN.md Trip "Day summary": straight-line distance × 1.3 for streets, at 4.8 km/h.
const STREET_FACTOR = 1.3;
const WALK_KMH = 4.8;
/** Further apart than this, a leg is a ride, not a walk: shown as a distance only and left out of "on foot". */
export const MAX_WALK_KM = 3;

export type Leg = { km: number; minutes: number; walk: boolean } | null;

/** The leg from each stop to the next (one fewer than the stops); null where either end has no location. */
export function walkLegs(stops: readonly Pick<PlanStop, 'lat' | 'long'>[]): Leg[] {
  return stops.slice(1).map((stop, index) => {
    const metres = metresBetween(stops[index], stop);
    if (!Number.isFinite(metres)) {
      return null;
    }
    const km = (metres * STREET_FACTOR) / 1000;
    return { km, minutes: Math.round((km / WALK_KMH) * 60), walk: km <= MAX_WALK_KM };
  });
}

/** The day's stops in order, across its blocks. */
export function dayStops(day: PlanDay): PlanStop[] {
  return day.free_day ? [] : day.blocks.flatMap(block => block.stops);
}

/** "5 stops · about 4.5 km on foot". Walking only counts legs that are walks and have both locations. */
export function daySummary(stops: readonly PlanStop[]): string {
  const count = `${stops.length} ${stops.length === 1 ? 'stop' : 'stops'}`;
  const km = walkLegs(stops).reduce((total, leg) => total + (leg?.walk ? leg.km : 0), 0);
  return km > 0 ? `${count} · about ${km.toFixed(1)} km on foot` : count;
}

/** Dates worth asking about: today or later (a past day gets no chip), at most 14, in order, no repeats. */
export function weatherDates(days: readonly Pick<PlanDay, 'date'>[], today: string): string[] {
  const dates = days.map(d => d.date).filter((d): d is string => typeof d === 'string' && d >= today);
  return [...new Set(dates)].sort().slice(0, 14);
}

/** The caption under the day tabs (api-contract.md GET /v1/weather), or null when no day has weather. */
export function weatherCaption(days: readonly WeatherDay[]): string | null {
  const modes = new Set(days.map(d => d.mode));
  if (modes.size === 0) {
    return null;
  }
  if (modes.size === 2) {
    return 'Forecast for the next days, then typical weather (average of past years)';
  }
  return modes.has('forecast') ? 'Forecast' : 'Typical weather for these dates (average of past years)';
}

export const CONDITION_WORDS: Record<Condition, string> = {
  clear: 'Clear',
  partly_cloudy: 'Partly cloudy',
  cloudy: 'Cloudy',
  fog: 'Fog',
  drizzle: 'Drizzle',
  rain: 'Rain',
  snow: 'Snow',
  thunderstorm: 'Thunderstorm',
};

export type StopSource = 'saved' | 'ai' | null;

const normalise = (name: string) => name.trim().toLowerCase();

/**
 * The catalogue place keys of this city that the user has saved, keyed by the place's cleaned name, so a plan stop
 * (which carries only its name) can be matched. Matching by name inside one city file is exact for catalogue stops.
 */
export function savedStopNames(city: CityFile | undefined, saved: readonly SavedPlace[] | undefined): Set<string> {
  if (!city || !saved) {
    return new Set();
  }
  const keys = new Set(saved.filter(p => p.city_slug === city.slug).map(p => p.place_key));
  return new Set(city.places.filter(p => keys.has(p.key)).map(p => normalise(cleanName(p.name))));
}

/** "saved" when the user saved this place; otherwise "ai" when an AI made the plan; null for the rules plans. */
export function stopSource(stopName: string, savedNames: ReadonlySet<string>, provider: string): StopSource {
  if (savedNames.has(normalise(stopName))) {
    return 'saved';
  }
  return provider === 'rules' ? null : 'ai';
}

/** Each place's category by its cleaned name, for the stop cards (the catalogue's own, or the interim sorting). */
export function stopCategories(city: CityFile | undefined): Map<string, CategoryKey> {
  const byName = new Map<string, CategoryKey>();
  for (const place of city?.places ?? []) {
    const name = cleanName(place.name);
    const category = place.category === undefined ? categorise(name, place.kind ?? '', city?.slug ?? '') : place.category;
    if (category) {
      byName.set(normalise(name), category);
    }
  }
  return byName;
}

// Google Maps' documented URL scheme allows up to 9 waypoints between origin and destination.
const MAX_WAYPOINTS = 9;

/** Walking directions through the day's located stops on Google Maps (we link out; there is no in-app map yet). */
export function directionsUrl(stops: readonly Pick<PlanStop, 'lat' | 'long'>[]): string | null {
  const located = stops.filter(s => s.lat !== null && s.long !== null).map(s => `${s.lat},${s.long}`);
  if (located.length === 0) {
    return null;
  }
  if (located.length === 1) {
    return `https://www.google.com/maps/search/?api=1&query=${located[0]}`;
  }
  const middle = located.slice(1, -1).slice(0, MAX_WAYPOINTS);
  const waypoints = middle.length ? `&waypoints=${encodeURIComponent(middle.join('|'))}` : '';
  return `https://www.google.com/maps/dir/?api=1&origin=${located[0]}&destination=${located[located.length - 1]}${waypoints}&travelmode=walking`;
}

/** One point to ask the weather for: the middle of the plan's located stops (a city is one cache cell, about 1 km). */
export function planCentre(days: readonly PlanDay[]): { lat: number; lon: number } | null {
  const located = days.flatMap(dayStops).filter(s => s.lat !== null && s.long !== null);
  if (located.length === 0) {
    return null;
  }
  const mid = (values: number[]) => {
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  };
  return { lat: mid(located.map(s => s.lat as number)), lon: mid(located.map(s => s.long as number)) };
}
