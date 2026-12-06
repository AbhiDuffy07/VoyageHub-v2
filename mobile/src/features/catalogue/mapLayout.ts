// Where MapPreview draws each place: a flat projection of real coordinates fitted to the frame, with pins that
// would overlap merged into count bubbles (DESIGN.md "Map"). Pure, so it is tested without rendering.

import { metresBetween } from './showcasePlaces';

/** Pins and bubbles are 52 dp wide (DESIGN.md), so closer centres would overlap. */
export const CLUSTER_DISTANCE = 52;
/** The selected pin is 68 dp: other markers keep their centres this far from it (half of each, side by side). */
export const SELECTED_CLEARANCE = (68 + CLUSTER_DISTANCE) / 2;
/**
 * The selected pin's name label, relative to the pin's centre: below the 68 dp pin and its pointer, up to 200 dp
 * wide (MapPreview draws it from these). Its real width depends on the name, so the widest is kept clear.
 */
export const SELECTED_LABEL = { top: 68 / 2 + 5, height: 36, width: 200 };
/** Keeps a whole pin (and its pointer) inside the frame. */
export const MAP_PADDING = 44;
/** A place further from the middle than this many "typical" distances is a day trip: counted, not drawn. */
const OUTLIER_FACTOR = 4;
/** Never trims inside this radius: Jaipur's Amber Fort (about 11 km out) stays; Versailles from Paris (17 km) may not. */
const MIN_RADIUS_METRES = 15_000;

export interface Located {
  key: string;
  lat: number | null;
  long: number | null;
}

export type Marker<T> = { kind: 'pin'; item: T; x: number; y: number } | { kind: 'cluster'; items: T[]; x: number; y: number };

export interface MapLayout<T> {
  markers: Marker<T>[];
  /** Places with coordinates too far out to draw (said under the map, never hidden silently). */
  offMap: number;
}

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

function withoutOutliers<T extends Located>(items: T[]): T[] {
  if (items.length < 3) {
    return items;
  }
  const centre = { lat: median(items.map(i => i.lat as number)), long: median(items.map(i => i.long as number)) };
  const distances = items.map(i => metresBetween(centre, i));
  const limit = Math.max(OUTLIER_FACTOR * median(distances), MIN_RADIUS_METRES);
  return items.filter((_, index) => distances[index] <= limit);
}

interface Group {
  /** Indexes into the projected points, in their original order. */
  members: number[];
  x: number;
  y: number;
}

const apart = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * One greedy pass: each group joins the first earlier group it overlaps. A grid of pin-sized cells means only
 * neighbouring cells are compared, so a pass is about linear in the number of places.
 */
function mergePass(groups: Group[]): { groups: Group[]; merged: boolean } {
  const cellOf = (g: Group) => [Math.floor(g.x / CLUSTER_DISTANCE), Math.floor(g.y / CLUSTER_DISTANCE)];
  const grid = new Map<string, Group[]>();
  const kept: Group[] = [];
  let merged = false;
  for (const group of groups) {
    const [cx, cy] = cellOf(group);
    let target: Group | undefined;
    for (let dx = -1; dx <= 1 && !target; dx++) {
      for (let dy = -1; dy <= 1 && !target; dy++) {
        target = grid.get(`${cx + dx},${cy + dy}`)?.find(other => apart(other, group) < CLUSTER_DISTANCE);
      }
    }
    if (target) {
      // Weighted by size, so a big bubble barely moves when one more place joins it. (Its grid cell may now be
      // stale; that only matters within this pass, and a pass with no merges moves nothing, so its check is exact.)
      const total = target.members.length + group.members.length;
      target.x = (target.x * target.members.length + group.x * group.members.length) / total;
      target.y = (target.y * target.members.length + group.y * group.members.length) / total;
      target.members = [...target.members, ...group.members].sort((m, n) => m - n);
      merged = true;
      continue;
    }
    kept.push(group);
    const key = `${cx},${cy}`;
    grid.set(key, [...(grid.get(key) ?? []), group]);
  }
  return { groups: kept, merged };
}

/** Merges groups closer than a pin is wide until no two overlap. */
function mergeOverlaps(groups: Group[]): { groups: Group[]; merged: boolean } {
  let current = groups;
  let mergedAny = false;
  for (;;) {
    const pass = mergePass(current);
    current = pass.groups;
    if (!pass.merged) {
      return { groups: current, merged: mergedAny };
    }
    mergedAny = true;
  }
}

/** Pushes groups out of the selected pin's way and back inside the frame. Returns whether anything moved. */
function makeRoom(groups: Group[], selected: { x: number; y: number } | null, size: { width: number; height: number }): boolean {
  let moved = false;
  const half = CLUSTER_DISTANCE / 2;
  for (const group of groups) {
    let { x, y } = group;
    if (selected && apart(group, selected) < SELECTED_CLEARANCE) {
      const d = apart(group, selected);
      // Exactly on top of it: move up, the way a pin's label is not.
      const [ux, uy] = d === 0 ? [0, -1] : [(x - selected.x) / d, (y - selected.y) / d];
      x = selected.x + ux * SELECTED_CLEARANCE;
      y = selected.y + uy * SELECTED_CLEARANCE;
    }
    if (selected) {
      // Under the name label: move below it, so the label never hides a marker.
      const labelTop = selected.y + SELECTED_LABEL.top - half;
      const labelBottom = selected.y + SELECTED_LABEL.top + SELECTED_LABEL.height + half;
      if (Math.abs(x - selected.x) < SELECTED_LABEL.width / 2 + half && y > labelTop && y < labelBottom) {
        y = labelBottom;
      }
    }
    x = Math.min(Math.max(x, half), size.width - half);
    y = Math.min(Math.max(y, half), size.height - half);
    if (x !== group.x || y !== group.y) {
      group.x = x;
      group.y = y;
      moved = true;
    }
  }
  return moved;
}

// Each round can only merge (fewer groups) or move groups outwards, so it settles quickly; this is a safety cap.
const MAX_ROUNDS = 20;

function cluster<T extends Located>(
  points: { item: T; x: number; y: number }[],
  selectedKey: string | null,
  size: { width: number; height: number },
): Marker<T>[] {
  // The selected place stays alone and where it really is, so it never disappears into a bubble.
  const selectedIndex = points.findIndex(p => p.item.key === selectedKey);
  const selected = selectedIndex >= 0 ? points[selectedIndex] : null;
  let groups: Group[] = points.flatMap((p, i) => (i === selectedIndex ? [] : [{ members: [i], x: p.x, y: p.y }]));
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const result = mergeOverlaps(groups);
    groups = result.groups;
    const merged = result.merged;
    // shortcut: a pushed-aside marker can sit up to ~60 dp from its true spot; only the selected pin is exact.
    const moved = makeRoom(groups, selected, size);
    if (!merged && !moved) {
      break;
    }
  }
  const markers: Marker<T>[] = selected ? [{ kind: 'pin', ...selected }] : [];
  for (const group of groups) {
    markers.push(
      group.members.length === 1
        ? { kind: 'pin', item: points[group.members[0]].item, x: group.x, y: group.y }
        : { kind: 'cluster', items: group.members.map(i => points[i].item), x: group.x, y: group.y },
    );
  }
  return markers;
}

/**
 * Which place a tap on a bubble selects: the first one after the current selection (in the places' own order),
 * wrapping round. Always picking the first member would bounce between two places and never reach the rest.
 */
export function nextInCluster<T extends Located>(members: T[], places: T[], selectedKey: string | null): string {
  const order = (key: string | null) => places.findIndex(p => p.key === key);
  const current = order(selectedKey);
  return (members.find(m => order(m.key) > current) ?? members[0]).key;
}

/** Projects places with real coordinates into a width × height frame, north up, keeping true proportions. */
export function layoutMap<T extends Located>(items: T[], size: { width: number; height: number }, selectedKey: string | null): MapLayout<T> {
  const { points, offMap } = project(items, size);
  return { markers: points.length ? cluster(points, selectedKey, size) : [], offMap };
}

/** DESIGN.md "Numbered stops": centres at least this far apart, so the numbers never overlap. */
export const STOP_SPACING = 34;
const NUDGE_ROUNDS = 30;

export interface RouteLayout<T> {
  /** In route order, where each pin is drawn (nudged apart, so the route line joins the pins, not the exact spots). */
  stops: { item: T; x: number; y: number }[];
  offMap: number;
}

/** A day's stops for a route map: no clustering; pins pushed apart until no two are closer than STOP_SPACING. */
export function layoutRoute<T extends Located>(items: T[], size: { width: number; height: number }): RouteLayout<T> {
  // Every stop stays: the pins are numbered like the stop list, so dropping a far stop would shift the numbers.
  const { points, offMap } = project(items, size, false);
  const half = STOP_SPACING / 2;
  const clamp = (v: number, max: number) => Math.min(Math.max(v, half), max - half);
  let pins = points.map(p => ({ x: p.x, y: p.y }));
  for (let round = 0; round < NUDGE_ROUNDS; round++) {
    let moved = false;
    for (let i = 0; i < pins.length; i++) {
      for (let j = i + 1; j < pins.length; j++) {
        const d = apart(pins[i], pins[j]);
        if (d >= STOP_SPACING - 0.01) {
          continue;
        }
        // Same spot: separate sideways. Otherwise push both apart along the line between them.
        const [ux, uy] = d === 0 ? [1, 0] : [(pins[j].x - pins[i].x) / d, (pins[j].y - pins[i].y) / d];
        const push = (STOP_SPACING - d) / 2;
        pins[i] = { x: pins[i].x - ux * push, y: pins[i].y - uy * push };
        pins[j] = { x: pins[j].x + ux * push, y: pins[j].y + uy * push };
        moved = true;
      }
    }
    pins = pins.map(p => ({ x: clamp(p.x, size.width), y: clamp(p.y, size.height) }));
    if (!moved) {
      break;
    }
  }
  return { stops: points.map((p, i) => ({ item: p.item, x: pins[i].x, y: pins[i].y })), offMap };
}

function project<T extends Located>(
  items: T[],
  size: { width: number; height: number },
  dropOutliers = true,
): { points: { item: T; x: number; y: number }[]; offMap: number } {
  const located = items.filter(i => i.lat !== null && i.long !== null);
  const kept = dropOutliers ? withoutOutliers(located) : located;
  if (kept.length === 0) {
    return { points: [], offMap: located.length };
  }
  const midLat = (median(kept.map(i => i.lat as number)) * Math.PI) / 180;
  const flat = kept.map(item => ({ item, fx: (item.long as number) * Math.cos(midLat), fy: -(item.lat as number) }));
  const minX = Math.min(...flat.map(f => f.fx));
  const maxX = Math.max(...flat.map(f => f.fx));
  const minY = Math.min(...flat.map(f => f.fy));
  const maxY = Math.max(...flat.map(f => f.fy));
  const innerW = size.width - 2 * MAP_PADDING;
  const innerH = size.height - 2 * MAP_PADDING;
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const scale = spanX === 0 && spanY === 0 ? 0 : Math.min(spanX ? innerW / spanX : Infinity, spanY ? innerH / spanY : Infinity);
  // Centre the drawing in the frame, whichever side is the tighter fit.
  const offsetX = (size.width - spanX * scale) / 2;
  const offsetY = (size.height - spanY * scale) / 2;
  const points = flat.map(f => ({ item: f.item, x: offsetX + (f.fx - minX) * scale, y: offsetY + (f.fy - minY) * scale }));
  return { points, offMap: located.length - kept.length };
}
