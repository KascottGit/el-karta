import type { Device, FloorData, Pt, Room } from '@el-karta/core';
import { describe, expect, it } from 'vitest';
import { pt, wall } from '@/features/floorplan/walls/test-fixtures';
import { alongWallSite, copyAt, copySite } from './replicate';

const top = wall(pt(0, 0), pt(4, 0), 0.2, 'top');
const east = wall(pt(4, 0), pt(4, 4), 0.2, 'east');
const square = (x0: number, y0: number, side: number): Pt[] => [
  pt(x0, y0),
  pt(x0 + side, y0),
  pt(x0 + side, y0 + side),
  pt(x0, y0 + side),
];
const room = (id: string, polygon: Pt[]): Room => ({
  id,
  name: id,
  type: 'other',
  polygon,
  provenance: { status: 'manual' },
});
const floor: Pick<FloorData, 'walls' | 'rooms'> = {
  walls: { top, east },
  rooms: { kitchen: room('kitchen', square(0, 0, 4)) },
};

const device = (placement: Device['placement']): Device => ({
  id: 'orig',
  domain: 'power',
  type: 'x',
  label: 'L1',
  placement,
  props: {},
  ports: [{ id: 'p', domain: 'power', kind: 'power-in' }],
  provenance: { status: 'manual' },
});

const outlet = device({ kind: 'wall', wallId: 'top', offset: 1, side: 'right', height: 0.4 });
const light = device({ kind: 'ceiling', roomId: 'kitchen', at: pt(1, 1) });
const table = device({ kind: 'floor', at: pt(1, 1), rotation: 0.5, size: { x: 1, y: 2, z: 0.7 } });

describe('copySite', () => {
  it('puts a wall device on the nearest wall face in reach, keeping its height', () => {
    expect(copySite(floor, outlet, pt(3.85, 2), 0.2)).toEqual({
      placement: { kind: 'wall', wallId: 'east', offset: 2, side: 'right', height: 0.4 },
      roomId: 'kitchen',
    });
    expect(copySite(floor, outlet, pt(2, 2), 0.2)).toBeNull();
  });

  it('puts a ceiling device in the room under the point, and nowhere outside every room', () => {
    expect(copySite(floor, light, pt(3, 3), 0.2)).toEqual({
      placement: { kind: 'ceiling', roomId: 'kitchen', at: pt(3, 3) },
      roomId: 'kitchen',
    });
    expect(copySite(floor, light, pt(9, 9), 0.2)).toBeNull();
  });

  it('puts a floor device at the point, keeping its turn and size, in a room or none', () => {
    expect(copySite(floor, table, pt(2, 2), 0.2)).toEqual({
      placement: { ...table.placement, at: pt(2, 2) },
      roomId: 'kitchen',
    });
    expect(copySite(floor, table, pt(9, 9), 0.2)?.roomId).toBeUndefined();
  });

  it('never copies into a container', () => {
    expect(
      copySite(floor, device({ kind: 'container', parentId: 'p', slot: 0 }), pt(1, 1), 1),
    ).toBeNull();
  });
});

describe('alongWallSite', () => {
  it('stays on the wall and side, and stops past either end', () => {
    expect(alongWallSite(floor, outlet, 3.5)?.placement).toEqual({
      ...outlet.placement,
      offset: 3.5,
    });
    expect(alongWallSite(floor, outlet, 4 + 1e-9)?.placement).toMatchObject({ offset: 4 });
    expect(alongWallSite(floor, outlet, 4.01)).toBeNull();
    expect(alongWallSite(floor, outlet, -0.01)).toBeNull();
    expect(alongWallSite(floor, light, 1)).toBeNull();
  });
});

describe('copyAt', () => {
  it('makes a copy with fresh ids that remembers its original', () => {
    let n = 0;
    const site = copySite(floor, light, pt(2, 2), 0.2)!;
    const copy = copyAt(light, site, () => `id${++n}`);
    expect(copy.from).toBe('orig');
    expect(copy.device.id).toBe('id1');
    expect(copy.device.ports[0]!.id).toBe('id2');
    expect(copy.device.label).toBe('L1');
  });
});
