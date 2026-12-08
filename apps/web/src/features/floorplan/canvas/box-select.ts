import {
  add,
  leftNormal,
  normalize,
  pointInPolygon,
  scale,
  sub,
  type FloorData,
  type Id,
  type Pt,
  type Wall,
} from '@el-karta/core';
import { boundsOf, contains, intersects, type Rect } from './rect';
import type { SelectionItem } from './selection';

/** `inside` picks what lies fully in the box, `touching` what the box meets at all. */
export type BoxMode = 'inside' | 'touching';

/** Where a device is drawn on the plan (`DeviceMark` from `features/devices/device-marks.ts`). */
export interface BoxMark {
  at: Pt;
  /** The corners of a device drawn at its own size; null for a marker at `at`. */
  footprint: readonly Pt[] | null;
}

/** The CAD convention: a box drawn left to right picks what is inside it, right to left what it touches. */
export const boxMode = (start: Pt, end: Pt): BoxMode => (end.x >= start.x ? 'inside' : 'touching');

export const boxBetween = (a: Pt, b: Pt): Rect => ({
  minX: Math.min(a.x, b.x),
  minY: Math.min(a.y, b.y),
  maxX: Math.max(a.x, b.x),
  maxY: Math.max(a.y, b.y),
});

/** Whether the segment a–b meets the rectangle (Liang–Barsky clipping). */
function segmentMeetsRect(a: Pt, b: Pt, r: Rect): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;
  const clip = (p: number, q: number): boolean => {
    if (p === 0) return q >= 0;
    const t = q / p;
    if (p < 0) {
      if (t > t1) return false;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return false;
      if (t < t1) t1 = t;
    }
    return true;
  };
  return (
    clip(-dx, a.x - r.minX) &&
    clip(dx, r.maxX - a.x) &&
    clip(-dy, a.y - r.minY) &&
    clip(dy, r.maxY - a.y)
  );
}

/** Whether a point, polyline or (`closed`) polygon lies in or touches the box, per `mode`. */
export function shapeInBox(
  points: readonly Pt[],
  closed: boolean,
  box: Rect,
  mode: BoxMode,
): boolean {
  const bounds = boundsOf(points);
  if (!bounds || !intersects(bounds, box)) return false;
  if (contains(box, bounds)) return true;
  if (mode === 'inside') return false;
  const n = points.length;
  if (n === 1) return false;
  const edges = closed ? n : n - 1;
  for (let i = 0; i < edges; i++) {
    if (segmentMeetsRect(points[i]!, points[(i + 1) % n]!, box)) return true;
  }
  // The box lies wholly inside the polygon.
  return closed && pointInPolygon({ x: box.minX, y: box.minY }, points);
}

function wallBand(wall: Wall, from: number, to: number): Pt[] {
  const dir = normalize(sub(wall.b, wall.a));
  const half = scale(leftNormal(sub(wall.b, wall.a)), wall.thickness / 2);
  const start = add(wall.a, scale(dir, from));
  const end = add(wall.a, scale(dir, to));
  return [add(start, half), add(end, half), sub(end, half), sub(start, half)];
}

const wallLength = (wall: Wall) => Math.hypot(wall.b.x - wall.a.x, wall.b.y - wall.a.y);

/**
 * What a selection box picks on a floor: the devices drawn in or touching it (by their marker, or
 * their footprint when drawn at their own size); with none, the walls, openings, rooms and zones.
 * Devices inside a container (breakers) are never picked. `marks` are the floor's drawn devices.
 */
export function itemsInBox(
  floor: FloorData,
  marks: Readonly<Record<Id, BoxMark>>,
  box: Rect,
  mode: BoxMode,
): SelectionItem[] {
  const devices: SelectionItem[] = [];
  for (const [id, mark] of Object.entries(marks)) {
    const device = floor.devices[id];
    if (!device || device.placement.kind === 'container') continue;
    if (shapeInBox(mark.footprint ?? [mark.at], mark.footprint !== null, box, mode))
      devices.push({ collection: 'devices', id });
  }
  if (devices.length > 0) return devices;

  const items: SelectionItem[] = [];
  for (const wall of Object.values(floor.walls)) {
    if (shapeInBox(wallBand(wall, 0, wallLength(wall)), true, box, mode))
      items.push({ collection: 'walls', id: wall.id });
  }
  for (const opening of Object.values(floor.openings)) {
    const wall = floor.walls[opening.wallId];
    if (!wall) continue;
    const band = wallBand(wall, opening.offset, opening.offset + opening.width);
    if (shapeInBox(band, true, box, mode)) items.push({ collection: 'openings', id: opening.id });
  }
  for (const collection of ['rooms', 'zones'] as const) {
    for (const area of Object.values(floor[collection])) {
      if (shapeInBox(area.polygon, true, box, mode)) items.push({ collection, id: area.id });
    }
  }
  return items;
}
