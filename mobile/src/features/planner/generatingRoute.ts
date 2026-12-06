// Which real places the Generating map draws its route between. Pure, so it is tested without rendering.

import { metresBetween, type Point } from '../catalogue/showcasePlaces';

/**
 * Up to `count` real places near the middle of the city, in walking order (each next place is the nearest one
 * left). The route only shows that the plan is built from real places by area; the saved plan has its own map.
 */
export function generatingRoute<T extends Point & { key: string }>(places: readonly T[], count: number): T[] {
  const located = places.filter(p => p.lat !== null && p.long !== null);
  if (located.length === 0) {
    return [];
  }
  const mid = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
  const centre = { lat: mid(located.map(p => p.lat as number)), long: mid(located.map(p => p.long as number)) };
  const near = [...located].sort((a, b) => metresBetween(centre, a) - metresBetween(centre, b)).slice(0, count);
  const ordered = [near[0]];
  const left = near.slice(1);
  while (left.length) {
    const last = ordered[ordered.length - 1];
    left.sort((a, b) => metresBetween(last, a) - metresBetween(last, b));
    ordered.push(left.shift() as T);
  }
  return ordered;
}
