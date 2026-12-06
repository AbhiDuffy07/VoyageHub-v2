import { buildCityView, creditLine, inCategory, leadSentences, readableText } from '../src/features/city/cityView';
import { buildShowcase } from '../src/features/catalogue/showcase';
import type { CategoryKey } from '../src/services/catalogue/categories';
import type { CityFile, Credit, Photo, Place } from '../src/services/catalogue/types';

function photo(file: string, caption: string | null = null): Photo {
  return {
    thumb_url: `https://upload.wikimedia.org/thumb/${file}.jpg`,
    width: 1280,
    height: 960,
    caption,
    credit: { author: 'A', licence: 'CC0', licence_url: null, attribution: 'A', source_url: `https://commons.wikimedia.org/wiki/File:${file}.jpg` },
  };
}

let step = 0;
function place(key: string, name: string, category?: CategoryKey | null, secondary: CategoryKey | null = null): Place {
  step += 0.01;
  return { key, name, kind: 'see', lat: 48.8 + step, long: 2.3, photo: photo(key), category, category_secondary: secondary };
}

function city(slug: string, places: Place[], extra: Partial<CityFile> = {}): CityFile {
  return {
    slug,
    title: slug,
    country_iso: null,
    country_name: 'France',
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

const paris = city('paris', [
  place('see:eiffel', 'Eiffel Tower', 'landmarks'),
  place('see:arc', 'Arc de Triomphe', 'landmarks'),
  place('see:opera', 'Opéra Garnier', 'performing_arts', 'landmarks'),
  place('see:orsay', "Musée d'Orsay", 'museums'),
  place('see:rodin', 'Musée Rodin', 'museums'),
  place('see:louvre', 'Louvre', 'museums', 'castles_palaces'),
  place('see:luxembourg', 'Palais du Luxembourg', 'castles_palaces'),
  place('see:zoo', 'Paris Zoo', 'entertainment'), // a real place, but not for cards
]);

describe('buildCityView', () => {
  const view = buildCityView(paris);

  test('the one place count is the same number Home shows on the city card', () => {
    expect(view.placeCount).toBe(7);
    expect(view.placeCount).toBe(buildShowcase([paris]).cities[0].placeCount);
    expect(view.places).toHaveLength(view.placeCount);
  });

  test("the hero is the city's main sight, with its own photo and name", () => {
    expect(view.hero).toMatchObject({ name: 'Eiffel Tower', photo: { thumb_url: expect.stringContaining('see:eiffel') } });
  });

  test('without a main sight, the hero is the city photo named by its caption, else the first place', () => {
    const lyon = city('lyon', [place('see:a', 'Old Town', 'historic_sites')], { hero: photo('Lyon_view', 'Fourvière') });
    expect(buildCityView(lyon).hero).toMatchObject({ name: 'Fourvière', photo: { thumb_url: expect.stringContaining('Lyon_view') } });

    const plain = city('plain', [place('see:a', 'Old Town', 'historic_sites')]);
    expect(buildCityView(plain).hero?.name).toBe('Old Town');
  });

  test('three thumbnails, never the hero or a place twice', () => {
    expect(view.thumbs.map(p => p.key)).toEqual(['see:arc', 'see:opera', 'see:orsay']);
  });

  test('the top categories are the two with the most places (by main category)', () => {
    expect(view.topCategories).toEqual(['museums', 'landmarks']);
  });

  test('a category counts places by their main category only', () => {
    expect(view.categoryCounts.get('landmarks')).toBe(2); // Eiffel, Arc; Opéra's secondary does not count
    expect(view.categoryCounts.get('castles_palaces')).toBe(1); // Louvre's secondary does not count
    expect(view.categoryCounts.get('entertainment')).toBeUndefined(); // the zoo is not shown
    expect(view.categories).toEqual(['castles_palaces', 'museums', 'landmarks', 'performing_arts']);
  });

  test('overview rows show each place once, by main category, leaving out the hero and the thumbnails', () => {
    const rows = view.overviewRows.map(row => [row.key, row.places.map(p => p.key)]);
    expect(rows).toEqual([
      ['castles_palaces', ['see:luxembourg']],
      ['museums', ['see:rodin', 'see:louvre']],
    ]);
    const counts = Object.fromEntries(view.overviewRows.map(row => [row.key, row.count]));
    expect(counts).toEqual({ castles_palaces: 1, museums: 3 }); // the row header still shows the full count
  });

  test('a city with no shown places has no hero from places, no thumbs and a zero count', () => {
    const empty = buildCityView(city('empty', []));
    expect(empty).toMatchObject({ placeCount: 0, hero: null, thumbs: [], topCategories: [], overviewRows: [] });
  });
});

describe('inCategory', () => {
  test('matches the main category only; "all" matches everything', () => {
    const [opera] = buildCityView(city('x', [place('see:opera', 'Opéra Garnier', 'performing_arts', 'landmarks')])).places;
    expect(inCategory(opera, 'performing_arts')).toBe(true);
    expect(inCategory(opera, 'landmarks')).toBe(false);
    expect(inCategory(opera, 'museums')).toBe(false);
    expect(inCategory(opera, 'all')).toBe(true);
  });
});

describe('readableText', () => {
  test('shows square units as superscripts, only where they are units', () => {
    expect(readableText('an area of 105.4 km2, as of 2026')).toBe('an area of 105.4 km², as of 2026');
    expect(readableText('about 40 sq mi2 and 3 m2')).toBe('about 40 sq mi² and 3 m²');
    expect(readableText('the km2 road and K2')).toBe('the km2 road and K2');
  });
});

describe('creditLine', () => {
  const credit = (source_url: string): Credit => ({ author: null, licence: 'CC BY-SA 4.0', licence_url: null, attribution: 'From the article', source_url });

  test('names Wikipedia or Wikivoyage briefly, with the licence', () => {
    expect(creditLine(credit('https://en.wikipedia.org/w/index.php?title=Paris'))).toBe('Based on Wikipedia · CC BY-SA 4.0');
    expect(creditLine(credit('https://en.wikivoyage.org/wiki/Paris'))).toBe('Based on Wikivoyage · CC BY-SA 4.0');
  });

  test('any other source keeps its full attribution', () => {
    expect(creditLine(credit('https://example.org/paris'))).toBe('From the article');
  });
});

describe('leadSentences', () => {
  test('keeps the first two complete sentences', () => {
    expect(leadSentences('One. Two! Three? Four.')).toBe('One. Two!');
  });

  test('keeps only the first when two would be too long', () => {
    const long = 'A'.repeat(200) + '. ' + 'B'.repeat(200) + '. Tail.';
    expect(leadSentences(long)).toBe('A'.repeat(200) + '.');
  });

  test('returns the whole text when it is one sentence or has no sentence end', () => {
    expect(leadSentences('Just one sentence.')).toBe('Just one sentence.');
    expect(leadSentences('No end')).toBe('No end');
  });

  test('does not split inside numbers or after St.', () => {
    expect(leadSentences('It covers 105.4 km². Saint St. Denis is north. More.')).toBe('It covers 105.4 km². Saint St. Denis is north.');
  });

  // The abbreviation sits in sentence one. Kept apart, the summary is "one + Then rest."; split
  // wrongly, it would stop at "<abbreviation> <Name>." instead.
  test.each([
    ['Mt.', 'Climb Mt. Fuji at dawn.'],
    ['Ft.', 'Walk to Ft. Worth gate.'],
    ['No.', 'Take bus No. 12 to the fort.'],
    ['vs.', 'Old town vs. New town is a short walk.'],
    ['e.g.', 'Try local food, e.g. Dal Baati.'],
    ['e.g.', 'Try local food (e.g. Dal Baati).'],
    ['i.e.', 'It is small, i.e. Compact.'],
    ['E.g.', 'E.g. Dal Baati is local.'],
  ])('does not end the sentence after %s', (_abbreviation, first) => {
    expect(leadSentences(`${first} Then rest. Last one.`)).toBe(`${first} Then rest.`);
  });

  test('still ends a sentence after a longer word before a capital', () => {
    expect(leadSentences('The fort is old. Visit early. Then rest.')).toBe('The fort is old. Visit early.');
  });
});
