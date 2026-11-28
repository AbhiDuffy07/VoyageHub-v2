import { tabBarBottom, tabBarClearance } from '../src/navigation/tabBarLayout';

describe('tabBarLayout', () => {
  test('the bar is 28dp from the bottom with no system inset', () => {
    expect(tabBarBottom(0)).toBe(28);
  });

  test('a tall system navigation bar (3 buttons, 48dp) lifts the bar above it', () => {
    expect(tabBarBottom(48)).toBe(56);
  });

  test('end padding never drops below the design minimum', () => {
    expect(tabBarClearance(0, 112)).toBe(112);
  });

  test('end padding grows with the inset, so the last item clears the bar', () => {
    expect(tabBarClearance(48, 112)).toBe(56 + 68 + 16);
  });
});
