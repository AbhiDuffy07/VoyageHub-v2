import { CATEGORY_IDS, readCategory } from '../src/services/catalogue/categories';
import { CATEGORY_ICONS, CATEGORY_LABELS } from '../src/features/catalogue/categoryDisplay';

describe('catalogue categories', () => {
  test('reads every catalogue id, and "activities" as "adventure"', () => {
    for (const id of CATEGORY_IDS) {
      expect(readCategory(id)).toBe(id);
    }
    expect(readCategory('activities')).toBe('adventure');
  });

  test('anything else is not a category', () => {
    expect(readCategory('spaceports')).toBeUndefined();
    expect(readCategory('Museums')).toBeUndefined();
    expect(readCategory(42)).toBeUndefined();
    expect(readCategory(null)).toBeUndefined();
  });

  test('every category has one sentence-case label and an icon', () => {
    for (const id of CATEGORY_IDS) {
      const label = CATEGORY_LABELS[id];
      expect(label).toMatch(/^[A-Z][^A-Z]*$/); // DESIGN.md: sentence case, no caps labels
      expect(CATEGORY_ICONS[id]).toBeDefined();
    }
    expect(new Set(Object.values(CATEGORY_LABELS)).size).toBe(CATEGORY_IDS.length);
  });
});
