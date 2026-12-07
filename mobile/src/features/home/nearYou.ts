import type { CategoryKey } from '../../services/catalogue/categories';
import type { IndexCity } from '../../services/catalogue/types';
import { metresBetween, nearestFirst, type NearbyPlace, type Point, type ShowcasePlace } from '../catalogue/showcasePlaces';

// Within walking range, lead with the sights people come for (owner, 2026-11-29): first the city's iconic sight
// (its hero), then palaces and forts, religious sites and landmarks whose photo is big enough to show well.
// Further out: distance only.
const LEAD_WITHIN_METRES = 2000;
const STRONG_CATEGORIES: ReadonlySet<CategoryKey> = new Set(['castles_palaces', 'religious', 'landmarks']);
const GOOD_PHOTO_WIDTH = 1600; // the original's width; the card shows a 1280 px thumb

/** "mysore/see:mysore-palace": how a hero is named in the set of heroes. */
export const placeId = (place: Pick<ShowcasePlace, 'citySlug' | 'key'>) => `${place.citySlug}/${place.key}`;

function rank(item: NearbyPlace, heroes: ReadonlySet<string>): number {
  if (item.metres > LEAD_WITHIN_METRES) {
    return 2;
  }
  if (heroes.has(placeId(item.place))) {
    return 0;
  }
  const { category, photo } = item.place;
  return STRONG_CATEGORIES.has(category) && (photo.width ?? 0) >= GOOD_PHOTO_WIDTH ? 1 : 2;
}

/** Nearest first, except that within 2 km the hero, then strong sights, come first (each group by distance). */
export function rankNearby(nearby: NearbyPlace[], heroes: ReadonlySet<string> = new Set()): NearbyPlace[] {
  // Array sort is stable, so each group keeps its distance order.
  return [...nearby].sort((a, b) => rank(a, heroes) - rank(b, heroes));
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

/**
 * The published city nearest to the user, within 100 km, from the city index (which carries each city's centre).
 * Its file is then loaded for its places, so "Near you" works in any catalogue city, not only the featured ones.
 */
export function nearestCity(cities: readonly IndexCity[] | undefined, from: Point): IndexCity | null {
  let best: { city: IndexCity; metres: number } | null = null;
  for (const city of cities ?? []) {
    if (city.tier === 'not_ready') {
      continue;
    }
    const metres = metresBetween(from, city);
    if (metres <= NEAR_YOU_MAX_METRES && (best === null || metres < best.metres)) {
      best = { city, metres };
    }
  }
  return best?.city ?? null;
}

/** Real places by distance from the user (from the featured cities and the user's nearest city), else an example city. */
export function chooseNearYou(
  places: ShowcasePlace[],
  exampleCity: string,
  location: Point | null,
  heroes: ReadonlySet<string> = new Set(),
): NearYou {
  if (location) {
    const nearby = nearestFirst(places, location);
    if (nearby.length > 0 && nearby[0].metres <= NEAR_YOU_MAX_METRES) {
      const within = nearby.filter(n => n.metres <= NEAR_YOU_MAX_METRES);
      return { mode: 'located', places: rankNearby(within, heroes).slice(0, NEAR_YOU_COUNT) };
    }
  }
  const examplePlaces = places.filter(p => p.citySlug === exampleCity);
  const centre = centreOf(examplePlaces);
  return {
    mode: location ? 'far' : 'example',
    places: centre ? rankNearby(nearestFirst(examplePlaces, centre), heroes).slice(0, NEAR_YOU_COUNT) : [],
  };
}
