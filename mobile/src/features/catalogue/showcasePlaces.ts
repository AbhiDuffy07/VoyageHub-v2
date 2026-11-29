// TEMPORARY rules (with interimCategory.ts): turns a published city file into the places Home and Explore show.
// Ported from the mockups' owner-reviewed builder (_design-mockups-v2/scripts/fetch_data.py, 2026-11-28).
// The catalogue's own category is used when the file has one; replace the rest (hero, cleaned names, deduplicated
// places) once Track 3 publishes them.

import type { CategoryKey } from '../../services/catalogue/categories';
import type { CityFile, Photo, Place } from '../../services/catalogue/types';
import { HERO_FALLBACK, HERO_PICKS } from './featuredCities';
import { categorise, cleanName, isCardWorthy, isExcludedPlace } from './interimCategory';

/** Two catalogue entries closer than this are one place listed twice. */
const SAME_PLACE_METRES = 150;

export interface ShowcasePlace {
  key: string;
  name: string;
  category: CategoryKey;
  /** The catalogue's second category for the place (a palace with a museum inside); null when none. */
  secondaryCategory: CategoryKey | null;
  citySlug: string;
  cityTitle: string;
  countryName: string | null;
  lat: number | null;
  long: number | null;
  photo: Photo;
  /** From the name markup ("#Q243|"); saved places are matched by QID first. Null for most places today. */
  wikidataQid: string | null;
  /** False for real places that don't belong on showcase cards (zoos, cemeteries…). */
  cardWorthy: boolean;
}

export interface Point {
  lat: number | null;
  long: number | null;
}

/** "[[Paris/7th arrondissement#Q243|Eiffel Tower]]" -> "Q243". Same rule as the backend. */
export function wikidataQid(raw: string): string | null {
  return /\[\[[^\]|]*#(Q[1-9][0-9]{0,11})\|/.exec(raw)?.[1] ?? null;
}

/** Flat-earth distance: accurate to a few metres at city scale, which is all "near you" and dedupe need. */
export function metresBetween(a: Point, b: Point): number {
  if (a.lat === null || a.long === null || b.lat === null || b.long === null) {
    return Infinity;
  }
  const midLat = (((a.lat + b.lat) / 2) * Math.PI) / 180;
  const dx = (a.long - b.long) * 111_320 * Math.cos(midLat);
  const dy = (a.lat - b.lat) * 110_540;
  return Math.hypot(dx, dy);
}

function toShowcase(city: CityFile, place: Place, photo: Photo, name: string, category: CategoryKey): ShowcasePlace {
  return {
    key: place.key,
    name,
    category,
    secondaryCategory: place.category_secondary ?? null,
    citySlug: city.slug,
    cityTitle: city.title,
    countryName: city.country_name,
    lat: place.lat,
    long: place.long,
    photo,
    wikidataQid: wikidataQid(place.name),
    cardWorthy: isCardWorthy(name),
  };
}

export function buildShowcasePlaces(city: CityFile): ShowcasePlace[] {
  const candidates: ShowcasePlace[] = [];
  for (const place of city.places) {
    if (!place.photo) {
      continue;
    }
    const name = cleanName(place.name);
    if (!name || isExcludedPlace(name, place.photo.credit.source_url)) {
      continue;
    }
    // undefined: an older file without the field, so the keywords decide. null: the catalogue says "no category".
    const category = place.category === undefined ? categorise(name, place.kind ?? '', city.slug) : place.category;
    if (category) {
      candidates.push(toShowcase(city, place, place.photo, name, category));
    }
  }
  // One image on entries 150 m or more apart: we can't tell which place it shows, so all of them go.
  const byPhoto = new Map<string, ShowcasePlace[]>();
  for (const item of candidates) {
    byPhoto.set(item.photo.thumb_url, [...(byPhoto.get(item.photo.thumb_url) ?? []), item]);
  }
  const reused = new Set(
    [...byPhoto].filter(([, group]) => group.slice(1).some(o => metresBetween(group[0], o) >= SAME_PLACE_METRES)).map(([url]) => url),
  );
  const kept: ShowcasePlace[] = [];
  for (const item of candidates) {
    const duplicate = kept.some(
      other => other.name.toLowerCase() === item.name.toLowerCase() || metresBetween(item, other) < SAME_PLACE_METRES,
    );
    if (!reused.has(item.photo.thumb_url) && !duplicate) {
      kept.push(item);
    }
  }
  return kept;
}

/** The city's iconic place (HERO_PICKS), or null when it has none worth featuring. */
export function heroFor(city: CityFile, places: ShowcasePlace[]): ShowcasePlace | null {
  const pick = HERO_PICKS[city.slug]?.toLowerCase();
  const found = pick ? places.find(p => p.name.toLowerCase().includes(pick)) : undefined;
  if (found) {
    return found;
  }
  const fallback = HERO_FALLBACK[city.slug];
  if (!fallback || !city.hero || !city.hero.credit.source_url.toLowerCase().includes(fallback.fileHint)) {
    return null;
  }
  const label = fallback.place.toLowerCase();
  const raw = city.places.find(p => cleanName(p.name).toLowerCase().includes(label));
  return raw ? toShowcase(city, raw, city.hero, fallback.place, categorise(fallback.place, 'see', city.slug) ?? 'landmarks') : null;
}

export interface NearbyPlace {
  place: ShowcasePlace;
  metres: number;
}

/** Places with coordinates, nearest first. */
export function nearestFirst(places: ShowcasePlace[], from: Point): NearbyPlace[] {
  return places
    .map(place => ({ place, metres: metresBetween(from, place) }))
    .filter(item => Number.isFinite(item.metres))
    .sort((a, b) => a.metres - b.metres);
}
