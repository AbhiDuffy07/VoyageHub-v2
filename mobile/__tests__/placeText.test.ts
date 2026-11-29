import { distanceText, placeSubtitle } from '../src/features/catalogue/placeText';

describe('placeSubtitle', () => {
  it('is "City, Country", or the city alone when the catalogue has no country', () => {
    expect(placeSubtitle({ cityTitle: 'Paris', countryName: 'France' })).toBe('Paris, France');
    expect(placeSubtitle({ cityTitle: 'Paris', countryName: null })).toBe('Paris');
  });
});

describe('distanceText', () => {
  it.each([
    [347, '350 m away'],
    [1449, '1.4 km away'],
    [9_960, '10 km away'],
    [23_400, '23 km away'],
  ])('%d m reads "%s"', (metres, text) => {
    expect(distanceText(metres)).toBe(text);
  });
});
