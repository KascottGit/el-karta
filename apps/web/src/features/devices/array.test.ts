import type { Device, FloorData, Pt, Room } from '@el-karta/core';
import { describe, expect, it } from 'vitest';
import { pt, wall } from '@/features/floorplan/walls/test-fixtures';
import {
  arrayPoints,
  arraySites,
  arrayTotal,
  DEFAULT_ARRAY,
  effectiveParams,
  type ArrayParams,
} from './array';
import { devicesExtension } from './extension';

const top = wall(pt(0, 0), pt(4, 0), 0.2, 'top');
const square = (side: number): Pt[] => [pt(0, 0), pt(side, 0), pt(side, side), pt(0, side)];
const room: Room = {
  id: 'kitchen',
  name: 'kitchen',
  type: 'other',
  polygon: square(4),
  provenance: { status: 'manual' },
};
const floor: Pick<FloorData, 'walls' | 'rooms'> = { walls: { top }, rooms: { kitchen: room } };

const device = (placement: Device['placement']): Device => ({
  id: 'orig',
  domain: 'power',
  type: 'x',
  label: '',
  placement,
  props: {},
  ports: [],
  provenance: { status: 'manual' },
});
const outlet = device({ kind: 'wall', wallId: 'top', offset: 1, side: 'right', height: 0.4 });
const light = device({ kind: 'ceiling', roomId: 'kitchen', at: pt(1, 1) });
const row = (patch: Partial<ArrayParams>): ArrayParams => ({
  ...DEFAULT_ARRAY,
  mode: 'row',
  count: 3,
  spacing: 0.5,
  ...patch,
});

describe('arrayPoints', () => {
  it('lays a row out in each plan direction, without the original', () => {
    expect(arrayPoints(row({ direction: 'east' }))).toEqual([pt(0.5, 0), pt(1, 0)]);
    expect(arrayPoints(row({ direction: 'south' }))).toEqual([pt(0, 0.5), pt(0, 1)]);
    expect(arrayPoints(row({ direction: 'west' }))).toEqual([pt(-0.5, 0), pt(-1, 0)]);
    expect(arrayPoints(row({ direction: 'north' }))).toEqual([pt(0, -0.5), pt(0, -1)]);
  });

  it('runs along a wall toward either end', () => {
    expect(arrayPoints(row({ direction: 'b' }))).toEqual([pt(0.5, 0), pt(1, 0)]);
    expect(arrayPoints(row({ direction: 'a' }))).toEqual([pt(-0.5, 0), pt(-1, 0)]);
  });

  it('lays a grid out by columns and rows, original at the corner', () => {
    const grid: ArrayParams = {
      ...DEFAULT_ARRAY,
      mode: 'grid',
      columns: 3,
      rows: 2,
      spacingX: 1,
      spacingY: 0.5,
    };
    expect(arrayPoints(grid)).toEqual([pt(1, 0), pt(2, 0), pt(0, 0.5), pt(1, 0.5), pt(2, 0.5)]);
    expect(arrayTotal(grid)).toBe(6);
    expect(arrayTotal(row({ count: 10 }))).toBe(10);
  });
});

describe('effectiveParams', () => {
  it('turns a direction and mode that do not fit the device into ones that do', () => {
    expect(
      effectiveParams(outlet, { ...DEFAULT_ARRAY, mode: 'grid', direction: 'south' }),
    ).toMatchObject({
      mode: 'row',
      direction: 'b',
    });
    expect(effectiveParams(light, { ...DEFAULT_ARRAY, direction: 'a' }).direction).toBe('east');
    expect(effectiveParams(light, { ...DEFAULT_ARRAY, direction: 'north' }).direction).toBe(
      'north',
    );
  });
});

describe('arraySites', () => {
  it('places a wall device along its wall both ways and skips what is past an end', () => {
    const toB = arraySites(floor, outlet, row({ count: 5, spacing: 1, direction: 'b' }));
    expect(toB.sites.map((s) => s.placement)).toEqual(
      [2, 3, 4].map((offset) => ({
        kind: 'wall',
        wallId: 'top',
        offset,
        side: 'right',
        height: 0.4,
      })),
    );
    expect(toB.skipped).toBe(1);
    const toA = arraySites(floor, outlet, row({ count: 4, spacing: 0.5, direction: 'a' }));
    expect(toA.sites.map((s) => (s.placement.kind === 'wall' ? s.placement.offset : -1))).toEqual([
      0.5, 0,
    ]);
    expect(toA.skipped).toBe(1);
  });

  it('keeps a copy that lands exactly on the wall end', () => {
    const { sites, skipped } = arraySites(
      floor,
      outlet,
      row({ count: 4, spacing: 1, direction: 'b' }),
    );
    expect(sites).toHaveLength(3);
    expect(skipped).toBe(0);
  });

  it('keeps a copy whose summed offset misses the wall end by float error', () => {
    const nearEnd = device({
      kind: 'wall',
      wallId: 'top',
      offset: 0.3,
      side: 'right',
      height: 0.4,
    });
    expect(0.3 - 3 * 0.1).toBeLessThan(0);
    const { sites, skipped } = arraySites(
      floor,
      nearEnd,
      row({ count: 4, spacing: 0.1, direction: 'a' }),
    );
    expect(skipped).toBe(0);
    const last = sites[2]?.placement;
    expect(last?.kind === 'wall' && last.offset).toBe(0);
  });

  it('skips ceiling copies that fall outside every room', () => {
    const { sites, skipped } = arraySites(
      floor,
      light,
      row({ count: 5, spacing: 1, direction: 'east' }),
    );
    expect(sites.map((s) => s.placement.kind === 'ceiling' && s.placement.at.x)).toEqual([2, 3]);
    expect(sites.every((s) => s.roomId === 'kitchen')).toBe(true);
    expect(skipped).toBe(2);
  });

  it('skips grid copies outside the room and counts them', () => {
    const grid: ArrayParams = {
      ...DEFAULT_ARRAY,
      mode: 'grid',
      columns: 4,
      rows: 2,
      spacingX: 1,
      spacingY: 3,
    };
    const { sites, skipped } = arraySites(floor, light, grid);
    expect(sites).toHaveLength(2);
    expect(skipped).toBe(5);
  });
});

describe('the preview layer', () => {
  it('is on the overlays, so a field change does not redraw the devices layer', () => {
    const layer = (id: string) => devicesExtension.layers?.find((l) => l.id === id);
    expect(layer('array-preview')?.layer).toBe('overlays');
    expect(layer('devices')?.layer).toBe('openings');
  });
});
