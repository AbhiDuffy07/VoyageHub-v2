import { daySummary, directionsUrl, planCentre, savedStopNames, stopCategories, stopSource, walkLegs, weatherCaption, weatherDates } from '../src/features/trips/dayView';
import type { PlanStop, SavedPlace, WeatherDay } from '../src/services/backendTypes';
import type { CityFile } from '../src/services/catalogue/types';

const stop = (name: string, lat: number | null, long: number | null): PlanStop => ({
  name,
  lat,
  long,
  minutes_min: null,
  minutes_max: null,
  photo: null,
});

// About 1 km apart north–south (0.009° of latitude ≈ 995 m).
const A = stop('A', 48.85, 2.35);
const B = stop('B', 48.859, 2.35);

describe('walkLegs', () => {
  test('one leg per gap: straight line × 1.3, at 4.8 km/h', () => {
    const [leg] = walkLegs([A, B]);
    expect(leg?.km).toBeCloseTo(1.29, 1);
    expect(leg?.minutes).toBe(16);
    expect(leg?.walk).toBe(true);
  });

  test('a leg to or from a stop without a location is null', () => {
    expect(walkLegs([A, stop('X', null, null), B])).toEqual([null, null]);
  });

  test('a long leg is a ride, not a walk', () => {
    expect(walkLegs([A, stop('Far', 48.9, 2.35)])[0]?.walk).toBe(false);
  });
});

describe('daySummary', () => {
  test('counts stops and walking only', () => {
    expect(daySummary([A, B])).toBe('2 stops · about 1.3 km on foot');
    expect(daySummary([A, stop('Far', 48.9, 2.35)])).toBe('2 stops');
    expect(daySummary([A])).toBe('1 stop');
  });
});

describe('weatherDates', () => {
  test('skips past days and missing dates, sorted and unique', () => {
    const days = [{ date: '2026-12-05' }, { date: '2026-12-07' }, { date: null }, { date: '2026-12-06' }, { date: '2026-12-07' }];
    expect(weatherDates(days, '2026-12-06')).toEqual(['2026-12-06', '2026-12-07']);
  });
});

describe('weatherCaption', () => {
  const day = (mode: WeatherDay['mode']): WeatherDay => ({ date: '2026-12-10', mode, temp_max_c: 20, temp_min_c: 10, condition: 'clear' });

  test('says which kind of weather it is', () => {
    expect(weatherCaption([day('typical')])).toBe('Typical weather for these dates (average of past years)');
    expect(weatherCaption([day('forecast')])).toBe('Forecast');
    expect(weatherCaption([day('forecast'), day('typical')])).toMatch(/^Forecast for the next days, then typical/);
    expect(weatherCaption([])).toBeNull();
  });
});

describe('stop sources', () => {
  const city = {
    slug: 'paris',
    places: [
      { key: 'p1', name: '[[Paris#Q2981|Notre-Dame de Paris]]' },
      { key: 'p2', name: 'Panthéon' },
    ],
  } as unknown as CityFile;
  const saved = [
    { city_slug: 'paris', place_key: 'p1' },
    { city_slug: 'lyon', place_key: 'p2' },
  ] as SavedPlace[];

  test('a stop the user saved in this city is "saved", matched by the cleaned name', () => {
    const names = savedStopNames(city, saved);
    expect(stopSource('Notre-Dame de Paris', names, 'groq')).toBe('saved');
    expect(stopSource('Panthéon', names, 'groq')).toBe('ai'); // saved, but in another city
  });

  test('the rules plans are not AI suggestions', () => {
    expect(stopSource('Panthéon', new Set(), 'rules')).toBeNull();
  });

  test('nothing loaded yet means nothing is saved', () => {
    expect(savedStopNames(undefined, saved).size).toBe(0);
  });
});

describe('stopCategories', () => {
  test('uses the catalogue category, a published null means none, and older files fall back to the interim sorting', () => {
    const city = {
      slug: 'paris',
      places: [
        { key: 'a', name: 'Musée X', kind: 'see', category: 'museums' },
        { key: 'b', name: 'Something', kind: 'see', category: null },
      ],
    } as unknown as CityFile;
    const categories = stopCategories(city);
    expect(categories.get('musée x')).toBe('museums');
    expect(categories.has('something')).toBe(false);
  });
});

describe('directionsUrl', () => {
  test('walking directions through the located stops', () => {
    const url = directionsUrl([A, stop('X', null, null), stop('M', 48.855, 2.35), B]);
    expect(url).toBe('https://www.google.com/maps/dir/?api=1&origin=48.85,2.35&destination=48.859,2.35&waypoints=48.855%2C2.35&travelmode=walking');
  });

  test('one stop is a search, none is no link', () => {
    expect(directionsUrl([A])).toBe('https://www.google.com/maps/search/?api=1&query=48.85,2.35');
    expect(directionsUrl([stop('X', null, null)])).toBeNull();
  });
});

describe('planCentre', () => {
  test('the middle of the located stops, or null', () => {
    const day = (stops: PlanStop[]) => ({ day: 1, title: '', title_from_ai: false, free_day: false, minutes: 0, cost: null, blocks: [{ id: 'b', slot: 'morning', title: null, intro: null, minutes: 0, walk_km: null, day_trip: false, note: null, note_from_ai: false, stops }] });
    expect(planCentre([day([A, B, stop('X', null, null)])])).toEqual({ lat: 48.859, lon: 2.35 });
    expect(planCentre([day([stop('X', null, null)])])).toBeNull();
  });
});
