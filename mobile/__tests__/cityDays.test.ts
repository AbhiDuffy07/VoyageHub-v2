import { checkedPlanDays } from '../src/features/planner/cityDays';
import type { Block } from '../src/services/catalogue/types';

const block = (slot: string, minutes: number | null = 180): Block => ({ id: `${slot}-${Math.random()}`, slot, minutes, title: null, intro: null, stops: [] });

describe('checkedPlanDays', () => {
  test('a day is a morning with an afternoon, or one full-day block (the planner\'s day shapes)', () => {
    expect(checkedPlanDays([block('morning'), block('afternoon'), block('morning'), block('full_day')])).toBe(3);
  });

  test('unpaired halves still make a day each', () => {
    expect(checkedPlanDays([block('afternoon'), block('afternoon')])).toBe(2);
  });

  test('blocks the planner cannot place do not count: other slots, unknown or zero length', () => {
    expect(checkedPlanDays([block('evening'), block('morning', null), block('morning', 0)])).toBe(0);
  });

  test('no blocks, no days', () => {
    expect(checkedPlanDays([])).toBe(0);
  });
});
