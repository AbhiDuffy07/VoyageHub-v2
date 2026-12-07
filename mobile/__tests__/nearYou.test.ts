import { centreOf, chooseNearYou, nearestCity, NEAR_YOU_MAX_METRES } from '../src/features/home/nearYou';
import type { ShowcasePlace } from '../src/features/catalogue/showcasePlaces';
import type { IndexCity, Photo } from '../src/services/catalogue/types';

const photo = { thumb_url: 'https://x/y.jpg' } as Photo;

function place(key: string, citySlug: string, lat: number | null, long: number | null): ShowcasePlace {
  return {
    key,
    name: key,
    category: 'landmarks', secondaryCategory: null,
    citySlug,
    cityTitle: citySlug,
    countryName: null,
    lat,
    long,
    photo,
    wikidataQid: null,
    cardWorthy: true,
  };
}

const palace = place('palace', 'mysore', 12.3052, 76.6552);
const temple = place('temple', 'mysore', 12.2725, 76.6714);
const noCoords = place('gate', 'mysore', null, null);
const eiffel = place('eiffel', 'paris', 48.8584, 2.2945);
const all = [palace, temple, noCoords, eiffel];

describe('centreOf', () => {
  it('is the average of the places that have coordinates', () => {
    expect(centreOf([palace, temple, noCoords])).toEqual({ lat: (12.3052 + 12.2725) / 2, long: (76.6552 + 76.6714) / 2 });
  });

  it('is null when no place has coordinates', () => {
    expect(centreOf([noCoords])).toBeNull();
  });
});

describe('chooseNearYou', () => {
  it('without a location: the example city, measured from the centre of its places, nearest first', () => {
    const result = chooseNearYou(all, 'mysore', null);
    expect(result.mode).toBe('example');
    expect(result.places.map(p => p.place.key)).toEqual(['palace', 'temple']);
  });

  it('with a location: the loaded places nearest to it, from any city', () => {
    const result = chooseNearYou(all, 'mysore', { lat: 48.86, long: 2.3 });
    expect(result.mode).toBe('located');
    expect(result.places[0].place.key).toBe('eiffel');
    expect(result.places[0].metres).toBeLessThan(1000);
  });

  it('with a location far from every loaded place: says so and keeps the example city', () => {
    const result = chooseNearYou(all, 'mysore', { lat: -33.87, long: 151.21 }); // Sydney
    expect(result.mode).toBe('far');
    expect(result.places.map(p => p.place.key)).toEqual(['palace', 'temple']);
  });

  it('treats a place just inside the limit as near', () => {
    const justInside = { lat: 12.3052 + (NEAR_YOU_MAX_METRES - 1000) / 110_540, long: 76.6552 };
    expect(chooseNearYou(all, 'mysore', justInside).mode).toBe('located');
  });

  it('within 2 km, a strong sight with a good photo leads a weaker place that is closer', () => {
    const museum = { ...place('railway-museum', 'mysore', 12.31, 76.645), category: 'museums' as const };
    const bigPalace = {
      ...place('mysore-palace', 'mysore', 12.3052, 76.6552),
      category: 'castles_palaces' as const,
      photo: { ...photo, width: 4000 },
    };
    const far = { ...place('chamundi', 'mysore', 12.2725, 76.6714), category: 'religious' as const, photo: { ...photo, width: 4000 } };
    const from = { lat: 12.31, long: 76.646 }; // ~110 m from the museum, ~1.2 km from the palace, ~4.5 km from Chamundi
    const result = chooseNearYou([museum, bigPalace, far], 'mysore', from);
    expect(result.places.map(p => p.place.key)).toEqual(['mysore-palace', 'railway-museum', 'chamundi']);
  });

  it("within 2 km, the city's iconic sight (its hero) leads the other strong sights", () => {
    const big = { ...photo, width: 4000 };
    const cathedral = { ...place('cathedral', 'mysore', 12.31, 76.645), category: 'religious' as const, photo: big };
    const heroPalace = { ...place('palace', 'mysore', 12.3052, 76.6552), category: 'castles_palaces' as const, photo: big };
    const from = { lat: 12.31, long: 76.646 };
    const heroes = new Set(['mysore/palace']);
    const result = chooseNearYou([cathedral, heroPalace], 'mysore', from, heroes);
    expect(result.places.map(p => p.place.key)).toEqual(['palace', 'cathedral']);
  });

  it('a hero more than 2 km away is sorted by distance like any other place', () => {
    const big = { ...photo, width: 4000 };
    const cathedral = { ...place('cathedral', 'mysore', 12.31, 76.645), category: 'religious' as const, photo: big };
    const farPalace = { ...place('palace', 'mysore', 12.35, 76.6552), category: 'castles_palaces' as const, photo: big }; // ~4.5 km
    const result = chooseNearYou([cathedral, farPalace], 'mysore', { lat: 12.31, long: 76.646 }, new Set(['mysore/palace']));
    expect(result.places.map(p => p.place.key)).toEqual(['cathedral', 'palace']);
  });

  it('a strong category with a small or unknown photo does not jump the queue', () => {
    const museum = { ...place('museum', 'mysore', 12.31, 76.645), category: 'museums' as const };
    const fort = { ...place('fort', 'mysore', 12.3052, 76.6552), category: 'castles_palaces' as const }; // photo width unknown
    const result = chooseNearYou([museum, fort], 'mysore', { lat: 12.31, long: 76.646 });
    expect(result.places.map(p => p.place.key)).toEqual(['museum', 'fort']);
  });

  it('has no places at all when nothing loaded', () => {
    expect(chooseNearYou([], 'mysore', null)).toEqual({ mode: 'example', places: [] });
  });
});

const indexCity = (slug: string, lat: number | null, long: number | null, tier: IndexCity['tier'] = 'plannable'): IndexCity =>
  ({ slug, title: slug, country_iso: 'IN', country_name: 'India', tier, hero: null, lat, long });

describe('nearestCity', () => {
  const cities = [
    indexCity('mysore', 12.3, 76.65),
    indexCity('delhi', 28.6377, 77.2058),
    indexCity('new-delhi', 28.61383, 77.21599),
    indexCity('nowhere', null, null),
    indexCity('not-ready', 28.64, 77.21, 'not_ready'),
  ];

  it('is the closest city, so a location in Delhi finds Delhi and not the 12 featured cities', () => {
    expect(nearestCity(cities, { lat: 28.6139, long: 77.209 })?.slug).toBe('new-delhi');
  });

  it('skips cities without coordinates and cities that are not ready', () => {
    expect(nearestCity(cities, { lat: 28.64, long: 77.21 })?.slug).toBe('delhi');
  });

  it('is null when nothing is within 100 km', () => {
    expect(nearestCity(cities, { lat: -33.87, long: 151.21 })).toBeNull(); // Sydney
  });

  it('is null before the index has loaded', () => {
    expect(nearestCity(undefined, { lat: 28.6, long: 77.2 })).toBeNull();
  });
});
