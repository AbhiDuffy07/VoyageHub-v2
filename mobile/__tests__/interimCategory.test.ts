import { categorise, cleanName, isCardWorthy, isExcludedPlace } from '../src/features/catalogue/interimCategory';

// Cases ported from the mockups' selfcheck.py (_design-mockups-v2/scripts), plus the accent cases JS needs.
describe('cleanName', () => {
  test('strips wiki links, keeping the shown text', () => {
    expect(cleanName('[[Paris/7th arrondissement#Q243|Eiffel Tower]]')).toBe('Eiffel Tower');
    expect(cleanName("[[Barcelona/Gràcia#Park Güell|''Parc Güell'']]")).toBe('Parc Güell');
    expect(cleanName('Hike the [[Bruce Trail]]')).toBe('Hike the Bruce Trail');
  });

  test('collapses extra spaces', () => {
    expect(cleanName('  Amber   Fort ')).toBe('Amber Fort');
  });
});

describe('categorise', () => {
  test.each([
    ['Fort Kochi Beach', 'see', 'kochi', 'beaches'],
    ['Isola Tiberina', 'see', 'rome', 'landmarks'],
    ['Fushimi Inari Taisha', 'see', 'kyoto', 'religious'],
    ['Galtaji', 'see', 'jaipur', 'religious'],
    ['Mysore Zoo', 'see', 'mysore', 'nature'],
    ['Colle Oppio Hill', 'see', 'rome', 'landmarks'],
    ['Observatory Hill', 'see', 'darjeeling', 'mountains'],
    ['Toei Kyoto Studio Park', 'see', 'kyoto', 'landmarks'],
    ['Sacré-Cœur', 'see', 'paris', 'religious'],
    ['Notre-Dame de Paris', 'see', 'paris', 'religious'],
    ['Jardin des Tuileries', 'see', 'paris', 'nature'],
    ['Église de la Madeleine', 'see', 'paris', 'religious'],
    ['Jama Masjid', 'see', 'agra', 'religious'],
    ['Musée d’Orsay', 'see', 'paris', 'museums'],
    ['Château de Vincennes', 'see', 'paris', 'castles_palaces'],
    ['Amber Fort', 'see', 'jaipur', 'castles_palaces'],
    ['Sugar Loaf Mountain', 'see', 'rio-de-janeiro', 'mountains'],
    ['The Chapel Bridge', 'see', 'lucerne', 'landmarks'], // a bridge, not a chapel (seen on the emulator)
  ])('%s (%s, %s) is %s', (name, kind, slug, expected) => {
    expect(categorise(name, kind, slug)).toBe(expected);
  });

  test('an unmatched place that is not a sight has no category', () => {
    expect(categorise('Random Thing', 'do', 'paris')).toBeNull();
  });

  test('a word inside another word does not match ("Fortune" is not a fort)', () => {
    expect(categorise('Fortune Café', 'eat', 'paris')).toBeNull();
  });
});

describe('isExcludedPlace and isCardWorthy', () => {
  test('brand attractions, stadiums and stations are left out', () => {
    expect(isExcludedPlace('Madame Tussauds', 'File:Tussauds.jpg')).toBe(true);
    expect(isExcludedPlace('Gare du Nord station', 'File:Gare.jpg')).toBe(true);
    expect(isExcludedPlace('Eiffel Tower', 'File:Tour_Eiffel.jpg')).toBe(false);
  });

  test('a photo of a sign, plaque or map is left out', () => {
    expect(isExcludedPlace('Hawa Mahal', 'File:Hawa_Mahal_sign.jpg')).toBe(true);
    expect(isExcludedPlace('Hawa Mahal', 'File:Hawa_Mahal_2011.jpg')).toBe(false);
  });

  test('real but unsuitable places stay off showcase cards', () => {
    expect(isCardWorthy('Père Lachaise Cemetery')).toBe(false);
    expect(isCardWorthy('Mysore Zoo')).toBe(false);
    expect(isCardWorthy('Mysore Palace')).toBe(true);
  });
});
