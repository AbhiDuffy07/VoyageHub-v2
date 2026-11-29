// Where MapPreview draws each place: a flat projection of real coordinates fitted to the frame, with pins that
// would overlap merged into count bubbles (DESIGN.md "Map"). Pure, so it is tested without rendering.

import { metresBetween } from './showcasePlaces';

/** Pins and bubbles are 52 dp wide (DESIGN.md), so closer centres would overlap. */
export const CLUSTER_DISTANCE = 52;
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

function cluster<T extends Located>(points: { item: T; x: number; y: number }[], selectedKey: string | null): Marker<T>[] {
  const markers: Marker<T>[] = [];
  const used = new Set<number>();
  // The selected place goes first and alone, so it never disappears into a bubble.
  const order = points.map((_, i) => i).sort((a, b) => Number(points[b].item.key === selectedKey) - Number(points[a].item.key === selectedKey));
  for (const i of order) {
    if (used.has(i)) {
      continue;
    }
    used.add(i);
    const p = points[i];
    if (p.item.key === selectedKey) {
      markers.push({ kind: 'pin', ...p });
      continue;
    }
    const group = [p];
    for (const j of order) {
      const q = points[j];
      if (!used.has(j) && q.item.key !== selectedKey && Math.hypot(q.x - p.x, q.y - p.y) < CLUSTER_DISTANCE) {
        used.add(j);
        group.push(q);
      }
    }
    if (group.length === 1) {
      markers.push({ kind: 'pin', ...p });
    } else {
      const x = group.reduce((sum, g) => sum + g.x, 0) / group.length;
      const y = group.reduce((sum, g) => sum + g.y, 0) / group.length;
      markers.push({ kind: 'cluster', items: group.map(g => g.item), x, y });
    }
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
  return { markers: cluster(points, selectedKey), offMap: located.length - kept.length };
}
