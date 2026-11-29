import { CATEGORY_IDS, type CategoryKey } from '../../services/catalogue/categories';
import type { CityFile, Photo } from '../../services/catalogue/types';
import { buildShowcasePlaces, heroFor, type ShowcasePlace } from './showcasePlaces';

/** Category rows and chips always come in this order (beaches first, as in the mockups); empty ones are left out. */
export const CATEGORY_ORDER: readonly CategoryKey[] = CATEGORY_IDS;

export interface CityPlaces {
  /** Card-worthy places: their number is the one place count shown everywhere (Home card, City, Explore). */
  shown: ShowcasePlace[];
  /** The city's iconic place, or null. */
  hero: ShowcasePlace | null;
}

/** The one rule for which of a city's places the app shows, shared by Home, Explore and City. */
export function cityPlaces(file: CityFile): CityPlaces {
  const places = buildShowcasePlaces(file);
  return { shown: places.filter(p => p.cardWorthy), hero: heroFor(file, places) };
}

export interface ShowcaseCategory {
  key: CategoryKey;
  places: ShowcasePlace[];
}

export interface ShowcaseCity {
  slug: string;
  title: string;
  countryName: string | null;
  /** The hero's photo, else the first card photo; null when the city has nothing to show. */
  photo: Photo | null;
  photoLabel: string | null;
  /** Card-worthy places: the one place count shown everywhere. */
  placeCount: number;
}

export interface Showcase {
  heroes: ShowcasePlace[];
  categories: ShowcaseCategory[];
  /** Every card-worthy place, mixed across cities (Explore's "All"). */
  allPlaces: ShowcasePlace[];
  cities: ShowcaseCity[];
}

/** One item from each city in turn, keeping each city's own order. */
export function interleaveByCity<T extends { citySlug: string }>(items: T[]): T[] {
  const queues = new Map<string, T[]>();
  for (const item of items) {
    queues.set(item.citySlug, [...(queues.get(item.citySlug) ?? []), item]);
  }
  const out: T[] = [];
  const lists = [...queues.values()];
  for (let i = 0; out.length < items.length; i++) {
    for (const list of lists) {
      if (i < list.length) {
        out.push(list[i]);
      }
    }
  }
  return out;
}

export function buildShowcase(files: CityFile[]): Showcase {
  const heroes: ShowcasePlace[] = [];
  const cities: ShowcaseCity[] = [];
  const cards: ShowcasePlace[] = [];
  for (const file of files) {
    const { shown, hero } = cityPlaces(file);
    if (hero) {
      heroes.push(hero);
    }
    const cover = hero ?? shown[0] ?? null;
    cities.push({
      slug: file.slug,
      title: file.title,
      countryName: file.country_name,
      photo: cover?.photo ?? null,
      photoLabel: cover?.name ?? null,
      placeCount: shown.length,
    });
    cards.push(...shown);
  }
  const allPlaces = interleaveByCity(cards);
  const categories = CATEGORY_ORDER.map(key => ({ key, places: allPlaces.filter(p => p.category === key) })).filter(
    c => c.places.length > 0,
  );
  return { heroes, categories, allPlaces, cities };
}
