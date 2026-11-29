import { buildShowcase, CATEGORY_ORDER, interleaveByCity } from '../src/features/catalogue/showcase';
import type { CityFile, Photo, Place } from '../src/services/catalogue/types';

function photo(file: string): Photo {
  return {
    thumb_url: `https://upload.wikimedia.org/thumb/${file}.jpg`,
    width: 1280,
    height: 960,
    caption: null,
    credit: {
      author: 'A',
      licence: 'CC0',
      licence_url: null,
      attribution: 'A',
      source_url: `https://commons.wikimedia.org/wiki/File:${file}.jpg`,
    },
  };
}

let step = 0;
function place(key: string, name: string): Place {
  step += 0.01;
  return { key, name, kind: 'see', lat: 10 + step, long: 70, photo: photo(key) };
}

function city(slug: string, title: string, places: Place[]): CityFile {
  return {
    slug,
    title,
    country_iso: null,
    country_name: 'Somewhere',
    tier: 'plannable',
    summary: null,
    hero: null,
    getting_around: { excerpt: null, ride_apps: null },
    places,
    blocks: [],
    price_bands: [],
  };
}

const paris = city('paris', 'Paris', [
  place('see:eiffel', 'Eiffel Tower'),
  place('see:louvre', 'Louvre Museum'),
  place('see:orsay', "Musée d'Orsay"),
  place('see:zoo', 'Paris Zoo'),
]);
const mysore = city('mysore', 'Mysore', [place('see:palace', 'Mysore Palace'), place('see:museum', 'Rail Museum')]);
const quiet = city('quiet', 'Quiet', [place('see:gate', 'Old Gate')]);

describe('interleaveByCity', () => {
  it('takes one place from each city in turn, so a row is not all one city', () => {
    const items = [
      { citySlug: 'a', id: 1 },
      { citySlug: 'a', id: 2 },
      { citySlug: 'a', id: 3 },
      { citySlug: 'b', id: 4 },
      { citySlug: 'c', id: 5 },
      { citySlug: 'b', id: 6 },
    ];
    expect(interleaveByCity(items).map(i => i.id)).toEqual([1, 4, 5, 2, 6, 3]);
  });
});

describe('buildShowcase', () => {
  const showcase = buildShowcase([paris, mysore, quiet]);

  it('features a hero per city that has an iconic place, in the cities’ order', () => {
    expect(showcase.heroes.map(h => h.key)).toEqual(['see:eiffel', 'see:palace']);
  });

  it('groups card-worthy places by category, mixing cities, in the fixed category order', () => {
    const museums = showcase.categories.find(c => c.key === 'museums');
    expect(museums?.places.map(p => p.key)).toEqual(['see:louvre', 'see:museum', 'see:orsay']);
    expect(showcase.categories.map(c => c.key)).toEqual(CATEGORY_ORDER.filter(k => showcase.categories.some(c => c.key === k)));
  });

  it('never puts a place that is not for cards (a zoo) on a card', () => {
    expect(showcase.allPlaces.some(p => p.key === 'see:zoo')).toBe(false);
  });

  it('gives each city card its hero photo and the one place count used everywhere (card-worthy places)', () => {
    expect(showcase.cities.map(c => [c.slug, c.placeCount])).toEqual([
      ['paris', 3],
      ['mysore', 2],
      ['quiet', 1],
    ]);
    expect(showcase.cities[0].photo?.thumb_url).toContain('see:eiffel');
    expect(showcase.cities[2].photo?.thumb_url).toContain('see:gate'); // no hero: its first card photo
  });

  it('is empty, not broken, when no city loaded', () => {
    expect(buildShowcase([])).toEqual({ heroes: [], categories: [], allPlaces: [], cities: [] });
  });
});
