// TEMPORARY: the featured cities and their iconic sights, ported from the mockups' owner-reviewed picks
// (_design-mockups-v2/scripts/fetch_data.py, 2026-11-28). Replace with catalogue data once the pipeline
// publishes featured cities and a hero place per city.

/** The 12 cities Home and Explore load up front (about 163 KB gzipped in total, checked 2026-11-29). */
export const FEATURED_CITIES = [
  'paris',
  'kyoto',
  'agra',
  'venice',
  'rio-de-janeiro',
  'jaipur',
  'udaipur',
  'lucerne',
  'hampi',
  'ubud',
  'alappuzha',
  'mysore',
] as const;

/** The Home hero rotates through the first five featured cities that have a hero. */
export const HERO_COUNT = 5;

/** City -> part of the name of its iconic place, whose photo is the hero. */
export const HERO_PICKS: Readonly<Record<string, string>> = {
  paris: 'Eiffel Tower',
  mysore: 'Mysore Palace',
  jaipur: 'Hawa Mahal',
  agra: 'Taj Mahal',
  kyoto: 'Kinkaku',
  // Hampi/Udaipur: the catalogue has no boulder, chariot, City Palace or Lake Palace photo; best outdoor shots.
  udaipur: 'Bagore-ki-Haveli',
  hampi: 'Lotus Mahal',
  venice: 'Ponte di Rialto',
  lucerne: 'Chapel Bridge',
  'rio-de-janeiro': 'Sugar Loaf',
  ubud: 'Tegenungan',
  alappuzha: 'Alappuzha Beach',
};

/** When the iconic place has no photo of its own, the city photo is used if its file shows that place. */
export const HERO_FALLBACK: Readonly<Record<string, { place: string; fileHint: string }>> = {
  agra: { place: 'Taj Mahal', fileHint: 'taj_mahal' },
};

/** "Near you" before the user shares a location: the centre of this city's catalogue places. */
export const EXAMPLE_CITY = 'mysore';
