import type { PlaceRef } from '../../services/favouritePlacesApi';
import type { ShowcasePlace } from './showcasePlaces';

/** "Paris, France", or just the city when the catalogue has no country name. */
export function placeSubtitle(place: Pick<ShowcasePlace, 'cityTitle' | 'countryName'>): string {
  return place.countryName ? `${place.cityTitle}, ${place.countryName}` : place.cityTitle;
}

export function toPlaceRef(place: ShowcasePlace): PlaceRef {
  return { citySlug: place.citySlug, key: place.key, wikidataQid: place.wikidataQid, name: place.name };
}

const KM = 1000;
const ONE_DECIMAL_BELOW_KM = 10;

/** Straight-line distance: "350 m away", "1.4 km away", "23 km away". */
export function distanceText(metres: number): string {
  if (metres < KM) {
    return `${Math.round(metres / 10) * 10} m away`;
  }
  const tenths = Math.round(metres / (KM / 10)) / 10; // round first, so 9.96 km reads "10 km", not "10.0 km"
  return `${tenths < ONE_DECIMAL_BELOW_KM ? tenths.toFixed(1) : Math.round(tenths)} km away`;
}
