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

let regionNames: Intl.DisplayNames | null | undefined;

/** "IN" → "India". Falls back to the code where the engine has no region names. */
export function countryName(iso: string | null): string | null {
  if (!iso) {
    return null;
  }
  if (regionNames === undefined) {
    try {
      regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
    } catch {
      regionNames = null;
    }
  }
  try {
    return regionNames?.of(iso) ?? iso;
  } catch {
    return iso; // not a code the engine knows
  }
}
