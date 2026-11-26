import { countryName, featuredFirst, searchCities } from '../src/features/catalogue/search';
import type { IndexCity } from '../src/services/catalogue/types';

const city = (title: string, tier: IndexCity['tier'] = 'plannable'): IndexCity => ({
  slug: title.toLowerCase().replace(/\W+/g, '-'),
  title,
  country_iso: 'IN',
  tier,
  hero: null,
});

const cities = [city('Udaipur'), city('Pune'), city('Puducherry'), city('Kanpur'), city('Bhopal', 'browse_only')];

describe('searchCities', () => {
  test('lists every city A to Z when the query is empty', () => {
    expect(searchCities(cities, '  ').map(c => c.title)).toEqual(['Bhopal', 'Kanpur', 'Puducherry', 'Pune', 'Udaipur']);
  });

  test('puts names that start with the query before names that only contain it', () => {
    expect(searchCities(cities, 'pu').map(c => c.title)).toEqual(['Puducherry', 'Pune', 'Kanpur', 'Udaipur']);
  });

  test('ignores capitals and accents', () => {
    expect(searchCities([city('Bogotá'), city('Zürich')], 'ZURICH').map(c => c.title)).toEqual(['Zürich']);
    expect(searchCities([city('Bogotá')], 'bogota').map(c => c.title)).toEqual(['Bogotá']);
  });

  test('finds nothing for a name that is not in the catalogue', () => {
    expect(searchCities(cities, 'Atlantis')).toEqual([]);
  });
});

describe('featuredFirst', () => {
  test('puts plannable cities first, each group A to Z, and keeps at most the limit', () => {
    const result = featuredFirst([city('Agra', 'browse_only'), city('Pune'), city('Kochi')], 2);

    expect(result.map(c => c.title)).toEqual(['Kochi', 'Pune']);
  });
});

describe('countryName', () => {
  test('names a country from its ISO code', () => {
    expect(countryName('IN')).toBe('India');
  });

  test('says nothing for a city with no country', () => {
    expect(countryName(null)).toBeNull();
  });
});
