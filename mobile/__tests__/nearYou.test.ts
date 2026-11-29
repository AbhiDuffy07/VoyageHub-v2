import { centreOf, chooseNearYou, NEAR_YOU_MAX_METRES } from '../src/features/home/nearYou';
import type { ShowcasePlace } from '../src/features/catalogue/showcasePlaces';
import type { Photo } from '../src/services/catalogue/types';

const photo = { thumb_url: 'https://x/y.jpg' } as Photo;

function place(key: string, citySlug: string, lat: number | null, long: number | null): ShowcasePlace {
  return {
    key,
    name: key,
    category: 'landmarks',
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

  it('has no places at all when nothing loaded', () => {
    expect(chooseNearYou([], 'mysore', null)).toEqual({ mode: 'example', places: [] });
  });
});
