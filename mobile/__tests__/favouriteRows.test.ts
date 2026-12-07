import { buildFavouriteRows, filterFavouriteRows } from '../src/features/favourites/favouriteRows';
import type { IndexCity } from '../src/services/catalogue/types';

const index = [
  { slug: 'jaipur', title: 'Jaipur', country_iso: 'IN', country_name: 'India', tier: 'plannable', hero: null },
  { slug: 'new-york-city', title: 'New York City', country_iso: 'US', country_name: null, tier: 'browse_only', hero: null },
] as IndexCity[];

const city = (slug: string, created_at: string) => ({ city_slug: slug, created_at });
const place = (city_slug: string, place_key: string, place_name: string, created_at: string) => ({
  city_slug,
  place_key,
  wikidata_qid: null,
  place_name,
  created_at,
});

describe('buildFavouriteRows', () => {
  test('puts cities and places in one list, newest first', () => {
    const rows = buildFavouriteRows(
      [city('jaipur', '2026-11-01T10:00:00Z')],
      [place('jaipur', 'see:amer', 'Amer Fort', '2026-11-03T10:00:00Z'), place('jaipur', 'see:hawa', 'Hawa Mahal', '2026-10-01T10:00:00Z')],
      index,
    );

    expect(rows.map(row => [row.kind, row.title])).toEqual([
      ['place', 'Amer Fort'],
      ['city', 'Jaipur'],
      ['place', 'Hawa Mahal'],
    ]);
  });

  test('a city row shows the index title and country; a place row names its city', () => {
    const [cityRow, placeRow] = buildFavouriteRows(
      [city('jaipur', '2026-11-02T10:00:00Z')],
      [place('jaipur', 'see:amer', 'Amer Fort', '2026-11-01T10:00:00Z')],
      index,
    );

    expect(cityRow).toMatchObject({ kind: 'city', citySlug: 'jaipur', title: 'Jaipur', subtitle: 'India' });
    expect(placeRow).toMatchObject({ kind: 'place', citySlug: 'jaipur', title: 'Amer Fort', subtitle: 'Jaipur, India' });
  });

  test('a city missing from the index falls back to its slug as words, never to an invented name', () => {
    const rows = buildFavouriteRows([city('mount-abu', '2026-11-01T10:00:00Z')], [place('mount-abu', 'see:x', 'Nakki Lake', '2026-11-02T10:00:00Z')], index);

    expect(rows.map(row => [row.title, row.subtitle])).toEqual([
      ['Nakki Lake', 'Mount Abu'],
      ['Mount Abu', null],
    ]);
  });

  test('a city without a country shows just its name', () => {
    const [row] = buildFavouriteRows([], [place('new-york-city', 'see:y', 'Central Park', '2026-11-01T10:00:00Z')], index);

    expect(row.subtitle).toBe('New York City');
  });

  test('works before the index has loaded', () => {
    const [row] = buildFavouriteRows([city('jaipur', '2026-11-01T10:00:00Z')], [], undefined);

    expect(row).toMatchObject({ title: 'Jaipur', subtitle: null });
  });

  test('a city and a place with the same text do not share a key', () => {
    const rows = buildFavouriteRows([city('jaipur', '2026-11-01T10:00:00Z')], [place('jaipur', 'see:amer', 'Amer', '2026-11-01T10:00:00Z')], index);

    expect(new Set(rows.map(row => row.key)).size).toBe(2);
  });
});

describe('filterFavouriteRows', () => {
  const rows = buildFavouriteRows([city('jaipur', '2026-11-01T10:00:00Z')], [place('jaipur', 'see:amer', 'Amer Fort', '2026-11-02T10:00:00Z')], index);

  test.each([
    ['all', 2],
    ['cities', 1],
    ['places', 1],
  ] as const)('%s keeps %i row(s)', (filter, count) => {
    expect(filterFavouriteRows(rows, filter)).toHaveLength(count);
  });
});
