import { CLUSTER_DISTANCE, layoutMap, layoutRoute, MAP_PADDING, nextInCluster, SELECTED_CLEARANCE, SELECTED_LABEL, STOP_SPACING, type Marker } from '../src/features/catalogue/mapLayout';

const SIZE = { width: 300, height: 300 };
const at = (key: string, lat: number | null, long: number | null) => ({ key, lat, long });

describe('layoutMap', () => {
  test('north is up and east is right, inside the padding', () => {
    const { markers } = layoutMap([at('north', 48.87, 2.35), at('south', 48.85, 2.35), at('east', 48.86, 2.37)], SIZE, null);
    const xy = Object.fromEntries(markers.map(m => [m.kind === 'pin' ? m.item.key : 'cluster', m]));

    expect(xy.north.y).toBeLessThan(xy.south.y);
    expect(xy.east.x).toBeGreaterThan(xy.north.x);
    for (const m of markers) {
      expect(m.x).toBeGreaterThanOrEqual(MAP_PADDING);
      expect(m.x).toBeLessThanOrEqual(SIZE.width - MAP_PADDING);
      expect(m.y).toBeGreaterThanOrEqual(MAP_PADDING);
      expect(m.y).toBeLessThanOrEqual(SIZE.height - MAP_PADDING);
    }
  });

  test('keeps real proportions: a degree of longitude is shorter than a degree of latitude away from the equator', () => {
    const { markers } = layoutMap([at('a', 60, 10), at('b', 60.01, 10), at('c', 60, 10.01)], SIZE, null);
    const [a, b, c] = markers;
    const north = Math.abs(a.y - b.y);
    const east = Math.abs(c.x - a.x);
    expect(east / north).toBeCloseTo(Math.cos((60 * Math.PI) / 180), 1);
  });

  test('one place sits in the middle', () => {
    const { markers } = layoutMap([at('only', 26.98, 75.85)], SIZE, null);
    expect(markers).toEqual([{ kind: 'pin', item: at('only', 26.98, 75.85), x: 150, y: 150 }]);
  });

  test('places without coordinates are never pins', () => {
    const { markers, offMap } = layoutMap([at('a', 1, 1), at('b', null, null)], SIZE, null);
    expect(markers).toHaveLength(1);
    expect(offMap).toBe(0); // no coordinates is not "off the map": it was never on it
  });

  test('pins that would overlap merge into one count bubble', () => {
    const { markers } = layoutMap(
      [at('a', 48.86, 2.35), at('b', 48.86001, 2.35001), at('c', 48.86002, 2.35), at('far', 48.9, 2.4)],
      SIZE,
      null,
    );
    const cluster = markers.find(m => m.kind === 'cluster');
    expect(cluster?.kind === 'cluster' && cluster.items.map(i => i.key)).toEqual(['a', 'b', 'c']);
    expect(markers.filter(m => m.kind === 'pin').map(m => m.kind === 'pin' && m.item.key)).toEqual(['far']);
  });

  test('the selected place never clusters', () => {
    const { markers } = layoutMap([at('a', 48.86, 2.35), at('b', 48.86001, 2.35001), at('far', 48.9, 2.4)], SIZE, 'b');
    const pins = markers.filter(m => m.kind === 'pin').map(m => m.kind === 'pin' && m.item.key);
    expect(pins).toEqual(expect.arrayContaining(['a', 'b', 'far']));
    expect(markers.some(m => m.kind === 'cluster')).toBe(false);
  });

  test('a far-away outlier is left off the map and counted, so the city is not squashed into a corner', () => {
    const city = Array.from({ length: 8 }, (_, i) => at(`p${i}`, 48.85 + i * 0.003, 2.33 + i * 0.003));
    const { markers, offMap } = layoutMap([...city, at('versailles-far', 48.2, 1.5)], SIZE, null);
    expect(offMap).toBe(1);
    const keys = markers.flatMap(m => (m.kind === 'pin' ? [m.item.key] : m.items.map(i => i.key)));
    expect(keys).not.toContain('versailles-far');
    expect(keys).toHaveLength(8);
  });

  test('pins merge when they are closer than a pin is wide', () => {
    expect(CLUSTER_DISTANCE).toBeGreaterThanOrEqual(52); // DESIGN.md: 52 dp bubbles and photo pins
  });

  // A dense city centre (like Paris): a grid of places about 300 m apart, plus a wider ring.
  const dense = [
    ...Array.from({ length: 60 }, (_, i) => at(`c${i}`, 48.85 + (i % 8) * 0.0027, 2.33 + Math.floor(i / 8) * 0.004)),
    ...Array.from({ length: 12 }, (_, i) => at(`r${i}`, 48.86 + 0.05 * Math.sin(i), 2.35 + 0.07 * Math.cos(i))),
  ];
  const BIG = { width: 340, height: 440 };
  const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

  test('no two markers overlap, even in a dense centre', () => {
    const { markers } = layoutMap(dense, BIG, null);
    for (const [i, a] of markers.entries()) {
      for (const b of markers.slice(i + 1)) {
        expect(distance(a, b)).toBeGreaterThanOrEqual(CLUSTER_DISTANCE);
      }
    }
  });

  test('every place is still on the map exactly once', () => {
    const { markers } = layoutMap(dense, BIG, 'c20');
    const keys = markers.flatMap(m => (m.kind === 'pin' ? [m.item.key] : m.items.map(i => i.key)));
    expect(keys.sort()).toEqual(dense.map(p => p.key).sort());
  });

  test('markers stand clear of the larger selected pin, which keeps its real position', () => {
    const plain = layoutMap(dense, BIG, null);
    const { markers } = layoutMap(dense, BIG, 'c20');
    const selected = markers.find(m => m.kind === 'pin' && m.item.key === 'c20');
    const before = plain.markers.flatMap(m => (m.kind === 'pin' ? [m] : [])).find(m => m.item.key === 'c20');
    expect(selected).toBeDefined();
    if (before) {
      expect(selected).toMatchObject({ x: before.x, y: before.y });
    }
    for (const m of markers) {
      if (m !== selected) {
        expect(distance(m, selected!)).toBeGreaterThanOrEqual(SELECTED_CLEARANCE - 1e-9); // floating-point slack
      }
    }
  });

  test("markers never sit under the selected pin's name label", () => {
    const { markers } = layoutMap(dense, BIG, 'c20');
    const selected = markers.find(m => m.kind === 'pin' && m.item.key === 'c20')!;
    const half = CLUSTER_DISTANCE / 2;
    for (const m of markers) {
      if (m === selected) {
        continue;
      }
      const besideLabel = Math.abs(m.x - selected.x) >= SELECTED_LABEL.width / 2 + half;
      const clearVertically = m.y <= selected.y + SELECTED_LABEL.top - half || m.y >= selected.y + SELECTED_LABEL.top + SELECTED_LABEL.height + half;
      expect(besideLabel || clearVertically).toBe(true);
    }
  });

  test('tapping a bubble again and again reaches every place in it', () => {
    const close = [at('a', 48.86, 2.35), at('b', 48.86001, 2.35001), at('c', 48.86002, 2.35), at('far', 48.9, 2.4)];
    let selected: string | null = 'far';
    const seen = new Set<string>();
    for (let tap = 0; tap < 6; tap++) {
      const bubble: Marker<ReturnType<typeof at>> | undefined = layoutMap(close, SIZE, selected).markers.find(m => m.kind === 'cluster');
      if (bubble?.kind !== 'cluster') {
        break; // the last two are now a pin each side of the selected one
      }
      selected = nextInCluster(bubble.items, close, selected);
      seen.add(selected);
    }
    expect([...seen].sort()).toEqual(['a', 'b', 'c']);
  });

  test('lays out a big city quickly enough to re-run on every pin tap', () => {
    let seed = 1;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const many = Array.from({ length: 400 }, (_, i) => at(`p${i}`, 48.82 + random() * 0.08, 2.25 + random() * 0.17));
    const started = Date.now();
    const { markers } = layoutMap(many, BIG, 'p7');
    expect(Date.now() - started).toBeLessThan(150); // was about 1.7 s with the closest-pair search
    expect(markers.flatMap(m => (m.kind === 'pin' ? [m.item] : m.items))).toHaveLength(400);
  });

  test('markers stay inside the frame', () => {
    const { markers } = layoutMap(dense, BIG, 'c20');
    for (const m of markers) {
      expect(m.x).toBeGreaterThanOrEqual(CLUSTER_DISTANCE / 2);
      expect(m.x).toBeLessThanOrEqual(BIG.width - CLUSTER_DISTANCE / 2);
      expect(m.y).toBeGreaterThanOrEqual(CLUSTER_DISTANCE / 2);
      expect(m.y).toBeLessThanOrEqual(BIG.height - CLUSTER_DISTANCE / 2);
    }
  });
});

describe('layoutRoute', () => {
  test('keeps route order and the map position of each stop', () => {
    const { stops } = layoutRoute([at('b', 48.85, 2.37), at('a', 48.87, 2.35)], SIZE);
    expect(stops.map(s => s.item.key)).toEqual(['b', 'a']);
    expect(stops[0].y).toBeGreaterThan(stops[1].y); // b is further south
  });

  test('pins that would overlap are nudged at least STOP_SPACING apart', () => {
    const { stops } = layoutRoute([at('a', 48.86, 2.35), at('b', 48.86, 2.35001), at('c', 48.9, 2.4)], SIZE);
    expect(Math.hypot(stops[0].x - stops[1].x, stops[0].y - stops[1].y)).toBeGreaterThanOrEqual(STOP_SPACING - 0.5);
  });

  test('a far-away stop stays on the route, so pin numbers match the stop list (review finding)', () => {
    const near = [at('a', 48.86, 2.35), at('b', 48.861, 2.351), at('c', 48.862, 2.352), at('d', 48.863, 2.353)];
    const { stops, offMap } = layoutRoute([...near, at('far', 49.4, 2.8)], SIZE);
    expect(stops.map(s => s.item.key)).toEqual(['a', 'b', 'c', 'd', 'far']);
    expect(offMap).toBe(0);
  });

  test('stops with no location are left out, and none is clustered', () => {
    const { stops, offMap } = layoutRoute([at('a', 48.86, 2.35), at('x', null, null), at('b', 48.87, 2.36)], SIZE);
    expect(stops).toHaveLength(2);
    expect(offMap).toBe(0);
  });
});
