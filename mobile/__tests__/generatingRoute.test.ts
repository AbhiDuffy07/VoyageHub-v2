import { generatingRoute } from '../src/features/planner/generatingRoute';

const at = (key: string, lat: number | null, long: number | null) => ({ key, lat, long });

describe('generatingRoute', () => {
  test('takes the places nearest the middle, in nearest-next order, skipping places without a location', () => {
    const places = [at('far', 49.5, 2.35), at('a', 48.86, 2.35), at('x', null, null), at('c', 48.88, 2.35), at('b', 48.87, 2.35), at('d', 48.85, 2.35)];
    const route = generatingRoute(places, 4).map(p => p.key);
    expect(route).toHaveLength(4);
    expect(route).not.toContain('far');
    expect(route).not.toContain('x');
    // Each step goes to the nearest place left, so the line never doubles back across the middle.
    expect(route).toEqual(['b', 'a', 'd', 'c']);
  });

  test('no located place, no route', () => {
    expect(generatingRoute([at('x', null, null)], 5)).toEqual([]);
  });
});
