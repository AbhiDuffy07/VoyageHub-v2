import { cleanName } from '../src/features/catalogue/interimCategory';
import {
  buildShowcasePlaces,
  heroFor,
  metresBetween,
  nearestFirst,
  wikidataQid,
} from '../src/features/catalogue/showcasePlaces';
import type { CityFile, Photo, Place } from '../src/services/catalogue/types';

function photo(file: string): Photo {
  return {
    thumb_url: `https://upload.wikimedia.org/thumb/${file}.jpg`,
    width: 1280,
    height: 960,
    caption: null,
    credit: {
      author: 'Someone',
      licence: 'CC BY-SA 4.0',
      licence_url: 'https://creativecommons.org/licenses/by-sa/4.0',
      attribution: 'Someone, CC BY-SA 4.0',
      source_url: `https://commons.wikimedia.org/wiki/File:${file}.jpg`,
    },
  };
}

let spread = 0;
/** Each new place sits about 1.1 km from the last one, so none are deduplicated by distance unless a test says so. */
function place(key: string, name: string, extra: Partial<Place> = {}): Place {
  spread += 0.01;
  return { key, name, kind: 'see', lat: 12.3 + spread, long: 76.6, photo: photo(key), ...extra };
}

function cityFile(places: Place[], extra: Partial<CityFile> = {}): CityFile {
  return {
    slug: 'mysore',
    title: 'Mysore',
    country_iso: 'IN',
    country_name: 'India',
    tier: 'plannable',
    summary: null,
    hero: null,
    getting_around: { excerpt: null, ride_apps: null },
    places,
    blocks: [],
    price_bands: [],
    ...extra,
  };
}

describe('cleanName', () => {
  it('keeps only the last part of a "City/Place" link with no space in it, like the mockup rules', () => {
    expect(cleanName('[[Paris/Louvre]]')).toBe('Louvre');
  });

  it('leaves a name with a slash and spaces alone (it is not a link path)', () => {
    expect(cleanName('Bar / Café de Flore')).toBe('Bar / Café de Flore');
  });
});

describe('wikidataQid', () => {
  it('reads the QID from the link target in the name markup', () => {
    expect(wikidataQid('[[Paris/7th arrondissement#Q243|Eiffel Tower]]')).toBe('Q243');
  });

  it('is null when the name has no QID', () => {
    expect(wikidataQid('Amber Fort')).toBeNull();
    expect(wikidataQid('[[Paris#Louvre|Louvre]]')).toBeNull();
  });
});

describe('buildShowcasePlaces', () => {
  it('turns catalogue places into cards with a clean name, category, city and QID', () => {
    const [eiffel] = buildShowcasePlaces(
      cityFile([place('see:eiffel', '[[Paris/7th#Q243|Eiffel Tower]]')], { slug: 'paris', title: 'Paris', country_name: 'France' }),
    );
    expect(eiffel).toMatchObject({
      key: 'see:eiffel',
      name: 'Eiffel Tower',
      category: 'landmarks',
      citySlug: 'paris',
      cityTitle: 'Paris',
      countryName: 'France',
      wikidataQid: 'Q243',
      cardWorthy: true,
    });
  });

  it('drops places with no photo, excluded names, sign photos, and places no category fits', () => {
    const places = buildShowcasePlaces(
      cityFile([
        place('see:a', 'Mysore Palace'),
        place('see:b', 'Hidden Gem', { photo: null }),
        place('see:c', 'Mysore Railway Station'),
        place('see:d', 'Old Gate', { photo: photo('Old_gate_sign') }),
        place('eat:e', 'Some Café', { kind: 'eat' }),
      ]),
    );
    expect(places.map(p => p.key)).toEqual(['see:a']);
  });

  it('keeps the first of two entries with the same name, or within 150 m of each other', () => {
    const places = buildShowcasePlaces(
      cityFile([
        place('see:a', 'Mysore Palace', { lat: 12.3052, long: 76.6552 }),
        place('see:b', 'mysore palace', { lat: 12.4, long: 76.7 }),
        place('see:c', 'Palace Gate Garden', { lat: 12.306, long: 76.6552 }), // ~90 m away
        place('see:d', 'Chamundi Hill Temple', { lat: 12.2725, long: 76.6714 }),
      ]),
    );
    expect(places.map(p => p.key)).toEqual(['see:a', 'see:d']);
  });

  it('drops every place that uses one photo when they are 150 m or more apart (we cannot tell which it shows)', () => {
    const shared = photo('Shared');
    const places = buildShowcasePlaces(
      cityFile([
        place('see:a', 'North Temple', { lat: 12.3, long: 76.6, photo: shared }),
        place('see:b', 'South Fort', { lat: 12.2, long: 76.6, photo: shared }),
        place('see:c', 'Zoo Garden', { lat: 12.25, long: 76.7 }),
      ]),
    );
    expect(places.map(p => p.key)).toEqual(['see:c']);
  });

  it('marks zoos and cemeteries as real places that are not for showcase cards', () => {
    const [zoo] = buildShowcasePlaces(cityFile([place('see:z', 'Mysore Zoo')]));
    expect(zoo.cardWorthy).toBe(false);
  });

  it("uses the catalogue's category, and its secondary one, when the file publishes them", () => {
    const [palace] = buildShowcasePlaces(
      cityFile([place('see:a', 'Mysore Palace', { category: 'museums', category_secondary: 'castles_palaces' })]),
    );
    expect(palace).toMatchObject({ category: 'museums', secondaryCategory: 'castles_palaces' });
  });

  it('a place the catalogue gives no category is not a card, even if its name would match a keyword', () => {
    expect(buildShowcasePlaces(cityFile([place('see:a', 'Mysore Palace', { category: null })]))).toEqual([]);
  });

  it('falls back to keywords only when the file has no category field', () => {
    const [palace] = buildShowcasePlaces(cityFile([place('see:a', 'Mysore Palace')]));
    expect(palace).toMatchObject({ category: 'castles_palaces', secondaryCategory: null });
  });

  it('keeps a place with no coordinates (a card, never a map pin)', () => {
    const places = buildShowcasePlaces(cityFile([place('see:a', 'Mysore Palace', { lat: null, long: null })]));
    expect(places).toHaveLength(1);
  });
});

describe('metresBetween and nearestFirst', () => {
  it('measures short distances to within a few metres', () => {
    // Mysore Palace to Chamundi Hill top: about 4.2 km.
    const d = metresBetween({ lat: 12.3052, long: 76.6552 }, { lat: 12.2725, long: 76.6714 });
    expect(d).toBeGreaterThan(3900);
    expect(d).toBeLessThan(4300);
  });

  it('is infinite when either point has no coordinates', () => {
    expect(metresBetween({ lat: null, long: null }, { lat: 1, long: 1 })).toBe(Infinity);
  });

  it('sorts by distance and leaves out places with no coordinates', () => {
    const places = buildShowcasePlaces(
      cityFile([
        place('see:far', 'Far Fort', { lat: 12.5, long: 76.6 }),
        place('see:none', 'Nowhere Temple', { lat: null, long: null }),
        place('see:near', 'Near Temple', { lat: 12.31, long: 76.65 }),
      ]),
    );
    const sorted = nearestFirst(places, { lat: 12.3, long: 76.65 });
    expect(sorted.map(item => item.place.key)).toEqual(['see:near', 'see:far']);
    expect(sorted[0].metres).toBeLessThan(sorted[1].metres);
  });
});

describe('heroFor', () => {
  it('picks the city’s iconic place by name', () => {
    const city = cityFile([place('see:a', 'Lalitha Mahal Palace'), place('see:b', 'Mysore Palace')]);
    expect(heroFor(city, buildShowcasePlaces(city))?.key).toBe('see:b');
  });

  it('is null for a city with no hero pick', () => {
    const city = cityFile([place('see:a', 'Somewhere Fort')], { slug: 'nowhere' });
    expect(heroFor(city, buildShowcasePlaces(city))).toBeNull();
  });

  it('uses the city photo for Agra when the Taj Mahal has none of its own, but only if the file shows it', () => {
    const taj = place('see:taj', 'Taj Mahal', { photo: null });
    const agra = cityFile([taj], { slug: 'agra', title: 'Agra', hero: photo('Taj_Mahal_sunrise') });
    const hero = heroFor(agra, buildShowcasePlaces(agra));
    expect(hero).toMatchObject({ key: 'see:taj', name: 'Taj Mahal', citySlug: 'agra' });
    expect(hero?.photo.thumb_url).toContain('Taj_Mahal_sunrise');

    const other = cityFile([taj], { slug: 'agra', hero: photo('Agra_Fort') });
    expect(heroFor(other, buildShowcasePlaces(other))).toBeNull();
  });
});
