import type { CopySite, Device, FloorData, Pt } from '@el-karta/core';
import { alongWallSite, copyAnchor, copySite } from './replicate';

export type ArrayMode = 'row' | 'grid';

/**
 * A row's direction. `a` and `b` run along a wall device's wall toward that end; the compass ones
 * are in plan coordinates (x right, y down) for ceiling and floor devices.
 */
export type ArrayDirection = 'a' | 'b' | 'east' | 'south' | 'west' | 'north';

export interface ArrayParams {
  mode: ArrayMode;
  /** Devices in a row, the original included. */
  count: number;
  /** Metres between neighbours in a row. */
  spacing: number;
  direction: ArrayDirection;
  columns: number;
  rows: number;
  /** Metres between columns (plan x) and between rows (plan y) of a grid. */
  spacingX: number;
  spacingY: number;
}

export const ARRAY_MIN_COUNT = 2;
/** At most this many devices in a row, or columns times rows in a grid, the original included. */
export const ARRAY_MAX_COUNT = 200;

export const DEFAULT_ARRAY: ArrayParams = {
  mode: 'row',
  count: 5,
  spacing: 1,
  direction: 'b',
  columns: 3,
  rows: 2,
  spacingX: 1,
  spacingY: 1,
};

const UNITS: Readonly<Record<ArrayDirection, Pt>> = {
  a: { x: -1, y: 0 },
  b: { x: 1, y: 0 },
  east: { x: 1, y: 0 },
  south: { x: 0, y: 1 },
  west: { x: -1, y: 0 },
  north: { x: 0, y: -1 },
};

/** A wall device can only run along its wall, others only in plan directions; a wall has no grid. */
export function effectiveParams(device: Device, params: ArrayParams): ArrayParams {
  const wall = device.placement.kind === 'wall';
  const along = params.direction === 'a' || params.direction === 'b';
  return {
    ...params,
    mode: wall ? 'row' : params.mode,
    direction: wall === along ? params.direction : wall ? 'b' : 'east',
  };
}

/** How many devices the array makes, the original included. */
export const arrayTotal = (p: ArrayParams): number =>
  p.mode === 'row' ? p.count : p.columns * p.rows;

/**
 * Where each copy lies from the original, as a displacement: in plan coordinates, except for a
 * wall device, whose `x` is the distance along its wall toward `b`. The original is not listed.
 */
export function arrayPoints(p: ArrayParams): Pt[] {
  const points: Pt[] = [];
  if (p.mode === 'row') {
    const unit = UNITS[p.direction];
    for (let k = 1; k < p.count; k++) {
      points.push({ x: unit.x * k * p.spacing, y: unit.y * k * p.spacing });
    }
    return points;
  }
  for (let row = 0; row < p.rows; row++) {
    for (let col = 0; col < p.columns; col++) {
      if (row === 0 && col === 0) continue;
      points.push({ x: col * p.spacingX, y: row * p.spacingY });
    }
  }
  return points;
}

export interface ArraySites {
  sites: CopySite[];
  /** Copies that have no site: outside every room, past the wall's end. */
  skipped: number;
}

/** The sites of the array's copies of `original`, placed by the shared rules of `replicate.ts`. */
export function arraySites(
  floor: Pick<FloorData, 'walls' | 'rooms'>,
  original: Device,
  params: ArrayParams,
): ArraySites {
  const points = arrayPoints(effectiveParams(original, params));
  const { placement } = original;
  const anchor = placement.kind === 'wall' ? null : copyAnchor(floor, original);
  const sites: CopySite[] = [];
  for (const d of points) {
    const site =
      placement.kind === 'wall'
        ? alongWallSite(floor, original, placement.offset + d.x)
        : anchor && copySite(floor, original, { x: anchor.x + d.x, y: anchor.y + d.y }, 0);
    if (site) sites.push(site);
  }
  return { sites, skipped: points.length - sites.length };
}
