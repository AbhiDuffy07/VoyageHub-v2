import { activePillLayout, tabBarBottom, tabBarClearance } from '../src/navigation/tabBarLayout';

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

describe('activePillLayout', () => {
  // gutter 20 each side, bar padding 4 each side, 76dp raised-button ring in the middle, 40dp idle tabs
  test('on a 412dp phone the pill gets the room beside the button and shows its label', () => {
    const { maxWidth, showLabel } = activePillLayout(412);

    expect(maxWidth).toBe(((412 - 40 - 8 - 76) / 2) - 40 - 4);
    expect(showLabel).toBe(true);
  });

  test('the pill plus the idle tab beside it always ends before the button ring', () => {
    for (const width of [320, 360, 393, 412, 480]) {
      const { maxWidth } = activePillLayout(width);
      const group = (width - 40 - 8 - 76) / 2;

      expect(maxWidth + 40 + 4).toBeLessThanOrEqual(group); // 4dp of air before the ring
    }
  });

  test('on a narrow phone the active tab becomes an icon-only pill instead of overlapping the button', () => {
    expect(activePillLayout(360).showLabel).toBe(false);
    expect(activePillLayout(360).maxWidth).toBeGreaterThan(0);
  });
});
