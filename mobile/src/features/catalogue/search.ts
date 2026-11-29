import type { IndexCity } from '../../services/catalogue/types';

const COMBINING_MARKS = /[̀-ͯ]/g;

// "Zürich" and "ZURICH" match. If the engine cannot normalise, case-folding alone still works.
function fold(text: string): string {
  try {
    return text.normalize('NFD').replace(COMBINING_MARKS, '').toLowerCase();
  } catch {
    return text.toLowerCase();
  }
}

const byTitle = (a: IndexCity, b: IndexCity) => a.title.localeCompare(b.title);

/** Loaded places whose name contains the query (accents and case ignored), in their given order. Empty query: none. */
export function searchPlaces<T extends { name: string }>(places: readonly T[], query: string, limit: number): T[] {
  const wanted = fold(query.trim());
  return wanted ? places.filter(place => fold(place.name).includes(wanted)).slice(0, limit) : [];
}

/** Names starting with the query first, then names containing it; each group A to Z. Empty query: all, A to Z. */
export function searchCities(cities: readonly IndexCity[], query: string): IndexCity[] {
  const wanted = fold(query.trim());
  if (!wanted) {
    return [...cities].sort(byTitle);
  }
  const starts: IndexCity[] = [];
  const contains: IndexCity[] = [];
  for (const city of cities) {
    const title = fold(city.title);
    if (title.startsWith(wanted)) {
      starts.push(city);
    } else if (title.includes(wanted)) {
      contains.push(city);
    }
  }
  return [...starts.sort(byTitle), ...contains.sort(byTitle)];
}

/** Home's short list: plannable cities first, each group A to Z. Not "popular": there is no usage data. */
export function featuredFirst(cities: readonly IndexCity[], limit: number): IndexCity[] {
  const rank = (city: IndexCity) => (city.tier === 'plannable' ? 0 : 1);
  return [...cities].sort((a, b) => rank(a) - rank(b) || byTitle(a, b)).slice(0, limit);
}

/** The country name the catalogue published, else its ISO code. Not Intl.DisplayNames: Hermes on Android lacks it. */
export function countryName(city: Pick<IndexCity, 'country_name' | 'country_iso'>): string | null {
  return city.country_name ?? city.country_iso;
}
