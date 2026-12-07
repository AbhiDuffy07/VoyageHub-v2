import { parseCity, parseIndex } from '../src/services/catalogue/validate';
import jaipur from './fixtures/city-jaipur.json';
import index from './fixtures/index.json';

// A loose copy, so a test can break the file in ways its JSON type does not allow.
const clone = (value: unknown): any => JSON.parse(JSON.stringify(value));

describe('parseIndex', () => {
  test('reads a flat index into its cities', () => {
    const result = parseIndex(index);

    expect(result).toEqual({ kind: 'cities', cities: expect.any(Array) });
    expect(result.kind === 'cities' && result.cities.map(c => c.slug)).toEqual(['agra', 'jaipur', 'kochi']);
  });

  test('keeps the published country name, and treats a missing or non-text one as missing', () => {
    const raw = clone(index);
    raw.cities[0].country_name = 'India';
    raw.cities[1].country_name = 42;

    const result = parseIndex(raw);

    expect(result.kind === 'cities' && result.cities.map(c => c.country_name)).toEqual(['India', null, null]);
  });

  test('keeps the published city coordinates; missing, non-numeric or impossible ones become null for both', () => {
    const raw = clone(index);
    raw.cities[0].lat = 26.9;
    raw.cities[0].long = 75.8;
    raw.cities[1].lat = 'north';
    raw.cities[1].long = 75.8;
    raw.cities[2].lat = 95; // not on Earth
    raw.cities[2].long = 10;

    const result = parseIndex(raw);

    expect(result.kind === 'cities' && result.cities.map(c => [c.lat, c.long])).toEqual([
      [26.9, 75.8],
      [null, null],
      [null, null],
    ]);
  });

  test('drops a city entry that is not usable instead of failing the whole list', () => {
    const raw = clone(index);
    raw.cities[0].slug = '../etc/passwd';
    raw.cities[1].tier = 'secret';

    const result = parseIndex(raw);

    expect(result.kind === 'cities' && result.cities.map(c => c.slug)).toEqual(['kochi']);
  });

  test('reads a sharded index, accepting both "/v1/..." and "v1/..." file paths', () => {
    const raw = {
      schema_version: 1,
      shards: [
        { country_iso: 'IN', file: '/v1/index/in.json', cities: 2 },
        { country_iso: null, file: 'v1/index/unknown.json', cities: 1 },
      ],
    };

    expect(parseIndex(raw)).toEqual({ kind: 'shards', files: ['v1/index/in.json', 'v1/index/unknown.json'] });
  });

  test('accepts a shard named like a slug', () => {
    const raw = { schema_version: 1, shards: [{ country_iso: 'IN', file: 'v1/index/in-north.json', cities: 1 }] };

    expect(parseIndex(raw)).toEqual({ kind: 'shards', files: ['v1/index/in-north.json'] });
  });

  test('never follows a shard path outside the catalogue index folder', () => {
    const raw = {
      schema_version: 1,
      shards: [
        { country_iso: 'IN', file: 'https://evil.example/x.json', cities: 1 },
        { country_iso: 'FR', file: '/v1/index/../../x.json', cities: 1 },
      ],
    };

    expect(() => parseIndex(raw)).toThrow('index shard');
  });

  test('refuses a file from another schema version', () => {
    expect(() => parseIndex({ ...clone(index), schema_version: 2 })).toThrow('schema version');
  });

  test('refuses something that is not an index at all', () => {
    expect(() => parseIndex('<html>')).toThrow();
    expect(() => parseIndex({ schema_version: 1 })).toThrow();
  });
});

describe('parseCity', () => {
  test('reads a real city file', () => {
    const city = parseCity(jaipur, 'jaipur');

    expect(city.title).toBe('Jaipur');
    expect(city.places.map(p => p.name)).toEqual(['Amber Fort', 'Dalaram Bagh']);
    expect(city.blocks).toHaveLength(1);
    expect(city.blocks[0].minutes).toBe(207);
    expect(city.price_bands).toHaveLength(2);
    expect(city.getting_around.ride_apps?.apps.map(a => a.name)).toContain('Uber');
  });

  test('a block length that is missing, zero or not a number is null (the planner skips that block)', () => {
    const raw = clone(jaipur);
    for (const bad of [undefined, 0, -5, '207']) {
      raw.blocks[0].minutes = bad;
      expect(parseCity(raw, 'jaipur').blocks[0].minutes).toBeNull();
    }
  });

  test('reads each place kind and its real coordinates', () => {
    const place = parseCity(jaipur, 'jaipur').places[0];

    expect(place).toMatchObject({ key: 'see:amber-fort', kind: 'see', lat: 26.985486, long: 75.851345 });
  });

  test('a place without usable coordinates keeps no coordinates (a card, never a made-up pin)', () => {
    const raw = clone(jaipur);
    raw.places[0].lat = null;
    raw.places[0].long = 75.85;
    raw.places[1].lat = 91; // not on Earth
    delete raw.places[1].kind;

    const [first, second] = parseCity(raw, 'jaipur').places;

    expect(first).toMatchObject({ lat: null, long: null });
    expect(second).toMatchObject({ lat: null, long: null, kind: null });
  });

  describe('place category (published after the Track 3 world run)', () => {
    const withCategories = (category: unknown, secondary?: unknown) => {
      const raw = clone(jaipur);
      raw.places[0].category = category;
      if (secondary !== undefined) {
        raw.places[0].category_secondary = secondary;
      }
      return parseCity(raw, 'jaipur').places[0];
    };

    test('reads a published category and its secondary one', () => {
      expect(withCategories('castles_palaces', 'museums')).toMatchObject({ category: 'castles_palaces', category_secondary: 'museums' });
    });

    test('reads "activities" and "adventure" as the same category', () => {
      expect(withCategories('activities').category).toBe('adventure');
      expect(withCategories('adventure').category).toBe('adventure');
    });

    test('a file without the field leaves the category undecided, so the app sorts the place itself', () => {
      const place = parseCity(jaipur, 'jaipur').places[0];

      expect(place.category).toBeUndefined();
      expect(place.category_secondary).toBeNull();
    });

    test('a published null means the place has no category', () => {
      expect(withCategories(null).category).toBeNull();
    });

    test('an id this app does not know yet is treated as undecided, never shown raw', () => {
      expect(withCategories('spaceports', 'spaceports')).toMatchObject({ category: undefined, category_secondary: null });
    });
  });

  test('refuses a file for a different city than the one asked for', () => {
    expect(() => parseCity(jaipur, 'agra')).toThrow('slug');
  });

  test('refuses a file from another schema version', () => {
    expect(() => parseCity({ ...clone(jaipur), schema_version: 2 }, 'jaipur')).toThrow('schema version');
  });

  test('drops a photo whose link is not https, so the app never loads it', () => {
    const raw = clone(jaipur);
    raw.hero.thumb_url = 'http://upload.wikimedia.org/x.jpg';
    raw.places[0].photo.credit.source_url = ['javascript', 'alert(1)'].join(':'); // built, so lint does not read it as code

    const city = parseCity(raw, 'jaipur');

    expect(city.hero).toBeNull();
    expect(city.places[0].photo).toBeNull();
  });

  test('drops a link whose address hides another host behind "user@"', () => {
    const raw = clone(jaipur);
    raw.places[0].photo.credit.source_url = 'https://commons.wikimedia.org@evil.example/x';

    expect(parseCity(raw, 'jaipur').places[0].photo).toBeNull();
  });

  describe('credit.licence_url', () => {
    const credit = (raw: any) => parseCity(raw, 'jaipur').places[0].photo!.credit;

    test('is read as published', () => {
      expect(parseCity(clone(jaipur), 'jaipur').hero!.credit).toMatchObject({
        author: 'Chetan',
        licence: 'CC BY-SA 3.0',
        licence_url: 'https://creativecommons.org/licenses/by-sa/3.0',
        source_url: expect.stringMatching(/^https:\/\//),
      });
      // Wikivoyage text credits carry the same field.
      expect(parseCity(clone(jaipur), 'jaipur').getting_around.excerpt!.credit.licence_url).toBe('https://creativecommons.org/licenses/by-sa/4.0/');
    });

    test('is null for public domain, and when an older file has no such field', () => {
      const raw = clone(jaipur);
      raw.places[0].photo.credit.licence = 'Public domain';
      raw.places[0].photo.credit.licence_url = null;
      expect(credit(raw).licence_url).toBeNull();

      delete raw.places[0].photo.credit.licence_url;
      expect(credit(raw).licence_url).toBeNull();
    });

    test('upgrades the http Creative Commons links the catalogue still has to https', () => {
      const raw = clone(jaipur);
      raw.places[0].photo.credit.licence_url = 'http://creativecommons.org/licenses/by-sa/3.0/';

      expect(credit(raw).licence_url).toBe('https://creativecommons.org/licenses/by-sa/3.0/');
    });

    test('drops any other link that is not https, or hides another host behind "user@"', () => {
      for (const bad of ['http://licences.example/x', ['javascript', 'alert(1)'].join(':'), 'https://creativecommons.org@evil.example/x', 'ftp://creativecommons.org/x']) {
        const raw = clone(jaipur);
        raw.places[0].photo.credit.licence_url = bad;

        expect(credit(raw).licence_url).toBeNull();
      }
    });

    test('a bad licence link does not drop the photo; the licence name is still shown, as text', () => {
      const raw = clone(jaipur);
      raw.places[0].photo.credit.licence_url = 42;

      expect(parseCity(raw, 'jaipur').places[0].photo).not.toBeNull();
    });
  });

  test('loads photos only from Wikimedia, so a bad file cannot track users through images', () => {
    const raw = clone(jaipur);
    raw.hero.thumb_url = 'https://tracker.example/pixel.png';
    raw.places[0].photo.thumb_url = 'https://upload.wikimedia.org/wikipedia/commons/a/ab/X.jpg';

    const city = parseCity(raw, 'jaipur');

    expect(city.hero).toBeNull();
    expect(city.places[0].photo).not.toBeNull();
  });

  test('drops a ride-app link that is not https', () => {
    const raw = clone(jaipur);
    raw.getting_around.ride_apps.apps[0].url = 'intent://evil';

    const city = parseCity(raw, 'jaipur');

    expect(city.getting_around.ride_apps?.apps.map(a => a.name)).not.toContain('Uber');
  });

  test('drops a price band whose amounts are not whole minor units or whose currency is not an ISO code', () => {
    const raw = clone(jaipur);
    raw.price_bands[0].low_minor = 10.5;
    raw.price_bands[1].currency = 'rupees';

    expect(parseCity(raw, 'jaipur').price_bands).toEqual([]);
  });

  test('keeps a missing summary as missing, never invents one', () => {
    const raw = clone(jaipur);
    raw.summary = null;

    expect(parseCity(raw, 'jaipur').summary).toBeNull();
  });
});
