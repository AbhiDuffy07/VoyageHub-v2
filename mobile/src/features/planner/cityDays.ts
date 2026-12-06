import type { Block } from '../../services/catalogue/types';

/**
 * How many days the city's checked plan blocks can fill, shown before the user picks a length. The planner's day
 * is a morning + afternoon pair or one full-day block, and it places only blocks with a known length (backend
 * `Block.is_plannable`). Longer trips get free days.
 * shortcut: ignores the pace cap. A pair too long for a relaxed day is split over two days, so a slow trip can
 * fill a day or two more; revisit if the hint is ever used to cap the stepper.
 */
export function checkedPlanDays(blocks: readonly Block[]): number {
  const count = (slot: string) => blocks.filter(b => b.slot === slot && b.minutes !== null && b.minutes > 0).length;
  return count('full_day') + Math.max(count('morning'), count('afternoon'));
}
