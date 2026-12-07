import type { Favourite, SavedPlace } from '../../services/backendTypes';
import type { IndexCity, Photo } from '../../services/catalogue/types';

export type FavouriteFilter = 'all' | 'cities' | 'places';

/** One line of the Favourites list: a hearted city or a hearted place. */
export interface FavouriteRow {
  kind: 'city' | 'place';
  /** Unique across both kinds. */
  key: string;
  /** The city to open when the row is tapped (for a place, the city it is in). */
  citySlug: string;
  title: string;
  /** A city: its country. A place: "City, Country". Null when the catalogue has no country. */
  subtitle: string | null;
  /** The city's hero for a city row. Never set on a place row: a place does not borrow another photo. */
  photo: Photo | null;
  createdAt: string;
}

/** "mount-abu" → "Mount Abu": only used when the city is not in the loaded index. */
function wordsFromSlug(slug: string): string {
  return slug.replace(/-/g, ' ').replace(/\b\p{L}/gu, letter => letter.toLocaleUpperCase());
}

/** Hearted cities and places as one list, newest first. `index` may still be loading. */
export function buildFavouriteRows(
  cities: readonly Favourite[],
  places: readonly SavedPlace[],
  index: readonly IndexCity[] | undefined,
): FavouriteRow[] {
  const bySlug = new Map((index ?? []).map(entry => [entry.slug, entry]));
  const titleOf = (slug: string) => bySlug.get(slug)?.title ?? wordsFromSlug(slug);

  const cityRows = cities.map<FavouriteRow>(favourite => {
    const entry = bySlug.get(favourite.city_slug);
    return {
      kind: 'city',
      key: `city:${favourite.city_slug}`,
      citySlug: favourite.city_slug,
      title: titleOf(favourite.city_slug),
      subtitle: entry?.country_name ?? null,
      photo: entry?.hero ?? null,
      createdAt: favourite.created_at,
    };
  });
  const placeRows = places.map<FavouriteRow>(saved => {
    const country = bySlug.get(saved.city_slug)?.country_name;
    const city = titleOf(saved.city_slug);
    return {
      kind: 'place',
      key: `place:${saved.city_slug}/${saved.place_key}`,
      citySlug: saved.city_slug,
      title: saved.place_name,
      subtitle: country ? `${city}, ${country}` : city,
      photo: null,
      createdAt: saved.created_at,
    };
  });
  return [...cityRows, ...placeRows].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function filterFavouriteRows(rows: readonly FavouriteRow[], filter: FavouriteFilter): FavouriteRow[] {
  if (filter === 'all') {
    return [...rows];
  }
  const kind = filter === 'cities' ? 'city' : 'place';
  return rows.filter(row => row.kind === kind);
}
