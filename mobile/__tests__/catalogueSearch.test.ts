import { countryName, featuredFirst, searchCities, searchPlaces } from '../src/features/catalogue/search';
import type { IndexCity } from '../src/services/catalogue/types';

const city = (title: string, tier: IndexCity['tier'] = 'plannable'): IndexCity => ({
  slug: title.toLowerCase().replace(/\W+/g, '-'),
  title,
  country_iso: 'IN',
  country_name: 'India',
  tier,
  hero: null,
  lat: null,
  long: null,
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
  test('uses the country name the catalogue published', () => {
    expect(countryName({ country_name: 'India', country_iso: 'IN' })).toBe('India');
  });

  test('falls back to the ISO code when the catalogue has no name yet', () => {
    expect(countryName({ country_name: null, country_iso: 'IN' })).toBe('IN');
  });

  test('says nothing for a city with no country', () => {
    expect(countryName({ country_name: null, country_iso: null })).toBeNull();
  });
});

describe('searchPlaces', () => {
  const places = ['Musée d’Orsay', 'Louvre Museum', 'Mysore Palace', 'Amber Fort'].map(name => ({ name }));

  test('finds places whose name contains the words, ignoring accents and case', () => {
    expect(searchPlaces(places, 'MUSEE', 10).map(p => p.name)).toEqual(['Musée d’Orsay']);
    expect(searchPlaces(places, 'muse', 10).map(p => p.name)).toEqual(['Musée d’Orsay', 'Louvre Museum']);
  });

  test('an empty query finds nothing (the city list is shown instead)', () => {
    expect(searchPlaces(places, '   ', 10)).toEqual([]);
  });

  test('stops at the limit', () => {
    expect(searchPlaces(places, 'o', 2)).toHaveLength(2);
  });
});
