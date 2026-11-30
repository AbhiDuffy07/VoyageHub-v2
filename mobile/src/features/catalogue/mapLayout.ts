// Where MapPreview draws each place: a flat projection of real coordinates fitted to the frame, with pins that
// would overlap merged into count bubbles (DESIGN.md "Map"). Pure, so it is tested without rendering.

import { metresBetween } from './showcasePlaces';

/** Pins and bubbles are 52 dp wide (DESIGN.md), so closer centres would overlap. */
export const CLUSTER_DISTANCE = 52;
/** The selected pin is 68 dp: other markers keep their centres this far from it (half of each, side by side). */
export const SELECTED_CLEARANCE = (68 + CLUSTER_DISTANCE) / 2;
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

/** Merges the closest pair of groups closer than a pin is wide, until no two overlap. */
function mergeOverlaps(groups: Group[]): boolean {
  let merged = false;
  for (;;) {
    let best: [number, number] | null = null;
    let bestDistance = CLUSTER_DISTANCE;
    for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        const d = apart(groups[i], groups[j]);
        if (d < bestDistance) {
          best = [i, j];
          bestDistance = d;
        }
      }
    }
    if (!best) {
      return merged;
    }
    const [a, b] = [groups[best[0]], groups[best[1]]];
    const total = a.members.length + b.members.length;
    // Weighted by size, so a big bubble barely moves when one more place joins it.
    groups[best[0]] = {
      members: [...a.members, ...b.members].sort((m, n) => m - n),
      x: (a.x * a.members.length + b.x * b.members.length) / total,
      y: (a.y * a.members.length + b.y * b.members.length) / total,
    };
    groups.splice(best[1], 1);
    merged = true;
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
  const groups: Group[] = points.flatMap((p, i) => (i === selectedIndex ? [] : [{ members: [i], x: p.x, y: p.y }]));
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const merged = mergeOverlaps(groups);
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

/** Projects places with real coordinates into a width × height frame, north up, keeping true proportions. */
export function layoutMap<T extends Located>(items: T[], size: { width: number; height: number }, selectedKey: string | null): MapLayout<T> {
  const located = items.filter(i => i.lat !== null && i.long !== null);
  const kept = withoutOutliers(located);
  if (kept.length === 0) {
    return { markers: [], offMap: located.length };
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
  return { markers: cluster(points, selectedKey, size), offMap: located.length - kept.length };
}
