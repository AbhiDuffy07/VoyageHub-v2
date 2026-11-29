import type { CategoryKey } from '../catalogue/interimCategory';
import { nearestFirst, type NearbyPlace, type Point, type ShowcasePlace } from '../catalogue/showcasePlaces';

// Within walking range, lead with the sights people come for (owner, 2026-11-29): palaces and forts,
// religious sites and landmarks, when their photo is big enough to show well. Further out: distance only.
const LEAD_WITHIN_METRES = 2000;
const STRONG_CATEGORIES: ReadonlySet<CategoryKey> = new Set(['forts', 'temples', 'landmarks']);
const GOOD_PHOTO_WIDTH = 1600; // the original's width; the card shows a 1280 px thumb

function leads(item: NearbyPlace): boolean {
  const { category, photo } = item.place;
  return item.metres <= LEAD_WITHIN_METRES && STRONG_CATEGORIES.has(category) && (photo.width ?? 0) >= GOOD_PHOTO_WIDTH;
}

/** Nearest first, except that strong sights within 2 km come before everything else (each group by distance). */
export function rankNearby(nearby: NearbyPlace[]): NearbyPlace[] {
  return [...nearby.filter(leads), ...nearby.filter(item => !leads(item))];
}

/** Further than this from every loaded place, "near you" has nothing honest to show. */
export const NEAR_YOU_MAX_METRES = 100_000;
/** Cards in the "Near you" row. */
export const NEAR_YOU_COUNT = 8;

export interface LatLong {
  lat: number;
  long: number;
}

export interface NearYou {
  /** example: no location yet; located: real places near the user; far: a location, but no loaded place within 100 km. */
  mode: 'example' | 'located' | 'far';
  places: NearbyPlace[];
}

/** The centre of a city's catalogue places (the example location: computed, not a guessed point). */
export function centreOf(places: ShowcasePlace[]): LatLong | null {
  const located = places.filter((p): p is ShowcasePlace & LatLong => p.lat !== null && p.long !== null);
  if (located.length === 0) {
    return null;
  }
  return {
    lat: located.reduce((sum, p) => sum + p.lat, 0) / located.length,
    long: located.reduce((sum, p) => sum + p.long, 0) / located.length,
  };
}

// shortcut: distances come from the featured cities' places only, because the catalogue index has no city
// coordinates yet. Swap to catalogue city centres when the pipeline publishes them (owner decision 2026-11-29).
export function chooseNearYou(places: ShowcasePlace[], exampleCity: string, location: Point | null): NearYou {
  if (location) {
    const nearby = nearestFirst(places, location);
    if (nearby.length > 0 && nearby[0].metres <= NEAR_YOU_MAX_METRES) {
      return { mode: 'located', places: rankNearby(nearby.filter(n => n.metres <= NEAR_YOU_MAX_METRES)).slice(0, NEAR_YOU_COUNT) };
    }
  }
  const examplePlaces = places.filter(p => p.citySlug === exampleCity);
  const centre = centreOf(examplePlaces);
  return {
    mode: location ? 'far' : 'example',
    places: centre ? rankNearby(nearestFirst(examplePlaces, centre)).slice(0, NEAR_YOU_COUNT) : [],
  };
}
