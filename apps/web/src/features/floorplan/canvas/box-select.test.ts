import { ModelBuilder } from '../../../../../../packages/core/test/builder';
import { generateProject, type FloorData, type Opening, type Zone } from '@el-karta/core';
import { describe, expect, it } from 'vitest';
import { fastest } from '@/features/view3d/fastest';
import { deviceMarks } from '@/features/devices/device-marks';
import { boxBetween, boxMode, itemsInBox, shapeInBox, type BoxMode } from './box-select';
import type { Rect } from './rect';

const box = (minX: number, minY: number, maxX: number, maxY: number): Rect => ({
  minX,
  minY,
  maxX,
  maxY,
});

/** A 4 × 4 m room with walls, a door, a zone, two lights at (1, 1) and (3, 1), a 1 × 1 m table at (2, 3) and a panel with a breaker. */
function floorWithDevices() {
  const b = new ModelBuilder();
  const north = b.wall(0, { x: 0, y: 0 }, { x: 4, y: 0 });
  b.wall(0, { x: 4, y: 0 }, { x: 4, y: 4 });
  const room = b.room(0, [
    { x: 0, y: 0 },
    { x: 4, y: 0 },
    { x: 4, y: 4 },
    { x: 0, y: 4 },
  ]);
  const left = b.device(0, 'light', { kind: 'floor', at: { x: 1, y: 1 } });
  const right = b.device(0, 'light', { kind: 'floor', at: { x: 3, y: 1 } });
  const table = b.device(
    0,
    'table',
    { kind: 'floor', at: { x: 2, y: 3 }, size: { x: 1, y: 1, z: 0.7 } },
    [],
    { domain: 'furniture' },
  );
  const panel = b.device(0, 'panel', { kind: 'floor', at: { x: 3.5, y: 3.5 } });
  const breaker = b.device(0, 'breaker', { kind: 'container', parentId: panel.id, slot: 0 });
  const floor = b.build().floors[b.floors[0]!.id]!.data;
  const door: Opening = {
    id: crypto.randomUUID(),
    wallId: north.id,
    kind: 'door',
    offset: 1,
    width: 0.9,
    height: 2,
    provenance: { status: 'manual' },
  };
  const zone: Zone = {
    id: crypto.randomUUID(),
    name: 'Zon',
    polygon: [
      { x: 10, y: 10 },
      { x: 12, y: 10 },
      { x: 12, y: 12 },
    ],
    provenance: { status: 'manual' },
  };
  floor.openings[door.id] = door;
  floor.zones[zone.id] = zone;
  return { floor, north, room, left, right, table, panel, breaker, door, zone };
}

const ids = (floor: FloorData, r: Rect, mode: BoxMode) =>
  itemsInBox(floor, deviceMarks(floor), r, mode).map((i) => `${i.collection}:${i.id}`);

describe('box mode', () => {
  it('picks what is inside when drawn left to right, and what it touches when drawn right to left', () => {
    expect(boxMode({ x: 0, y: 5 }, { x: 2, y: 0 })).toBe('inside');
    expect(boxMode({ x: 2, y: 0 }, { x: 0, y: 5 })).toBe('touching');
    expect(boxBetween({ x: 2, y: 0 }, { x: 0, y: 5 })).toEqual(box(0, 0, 2, 5));
  });
});

describe('shapeInBox', () => {
  const square = [
    { x: 0, y: 0 },
    { x: 2, y: 0 },
    { x: 2, y: 2 },
    { x: 0, y: 2 },
  ];

  it('needs the whole shape inside the box in inside mode', () => {
    expect(shapeInBox(square, true, box(-1, -1, 3, 3), 'inside')).toBe(true);
    expect(shapeInBox(square, true, box(1, -1, 3, 3), 'inside')).toBe(false);
  });

  it('takes any overlap in touching mode: a corner, an edge crossing, or the box inside the shape', () => {
    expect(shapeInBox(square, true, box(1.5, 1.5, 3, 3), 'touching')).toBe(true);
    expect(shapeInBox(square, true, box(-1, 0.5, 3, 1), 'touching')).toBe(true);
    expect(shapeInBox(square, true, box(0.5, 0.5, 1, 1), 'touching')).toBe(true);
    expect(shapeInBox(square, false, box(0.5, 0.5, 1, 1), 'touching')).toBe(false);
    expect(shapeInBox(square, true, box(3, 3, 4, 4), 'touching')).toBe(false);
  });

  it('misses a diagonal segment whose bounds overlap the box but which passes by it', () => {
    const diagonal = [
      { x: 0, y: 0 },
      { x: 4, y: 4 },
    ];
    expect(shapeInBox(diagonal, false, box(3, 0, 4, 1), 'touching')).toBe(false);
    expect(shapeInBox(diagonal, false, box(1.5, 1.5, 4, 2), 'touching')).toBe(true);
  });

  it('treats a point the same in both modes', () => {
    expect(shapeInBox([{ x: 1, y: 1 }], false, box(0, 0, 1, 1), 'inside')).toBe(true);
    expect(shapeInBox([{ x: 1, y: 1 }], false, box(0, 0, 1, 1), 'touching')).toBe(true);
    expect(shapeInBox([{ x: 1, y: 1 }], false, box(0, 0, 0.9, 2), 'touching')).toBe(false);
  });
});

describe('itemsInBox', () => {
  it('picks the device markers in the box, and only devices while there are any', () => {
    const { floor, left, right } = floorWithDevices();
    expect(ids(floor, box(0.5, 0.5, 3.2, 1.5), 'inside')).toEqual([
      `devices:${left.id}`,
      `devices:${right.id}`,
    ]);
  });

  it('picks a footprint fully inside in inside mode, or any part of it in touching mode', () => {
    const { floor, table } = floorWithDevices();
    expect(ids(floor, box(1.4, 2.4, 2.2, 3.6), 'inside')).not.toContain(`devices:${table.id}`);
    expect(ids(floor, box(1.4, 2.4, 2.2, 3.6), 'touching')).toEqual([`devices:${table.id}`]);
    expect(ids(floor, box(1.4, 2.4, 2.6, 3.6), 'inside')).toEqual([`devices:${table.id}`]);
  });

  it('never picks a device inside a container, even if it has a mark', () => {
    const { floor, panel, breaker } = floorWithDevices();
    const marks = {
      ...deviceMarks(floor),
      [breaker.id]: { at: { x: 3.5, y: 3.5 }, footprint: null },
    };
    const picked = itemsInBox(floor, marks, box(3.4, 3.4, 3.6, 3.6), 'touching');
    expect(picked).toEqual([{ collection: 'devices', id: panel.id }]);
  });

  it('falls back to walls, openings, rooms and zones when the box has no device', () => {
    const { floor, north, room, door, zone } = floorWithDevices();
    // Across the north wall between the lights' x positions, over the door.
    expect(ids(floor, box(1.2, -0.5, 1.8, 0.5), 'touching')).toEqual([
      `walls:${north.id}`,
      `openings:${door.id}`,
      `rooms:${room.id}`,
    ]);
    expect(ids(floor, box(0.9, -0.5, 2, 0.5), 'inside')).toEqual([`openings:${door.id}`]);
    expect(ids(floor, box(9, 9, 13, 13), 'inside')).toEqual([`zones:${zone.id}`]);
    expect(ids(floor, box(20, 20, 21, 21), 'touching')).toEqual([]);
  });

  // Measured at about 1 ms for a box over the busiest large floor.
  it('picks from a box over the busiest floor of the large project within 20 ms', () => {
    const floors = Object.values(generateProject('large').floors).map((f) => f.data);
    const floor = floors.sort(
      (a, b) => Object.keys(b.devices).length - Object.keys(a.devices).length,
    )[0]!;
    const marks = deviceMarks(floor);
    let picked = 0;
    const elapsed = fastest(
      3,
      () => null,
      () => {
        picked = itemsInBox(floor, marks, box(-1000, -1000, 1000, 1000), 'touching').length;
        itemsInBox(floor, {}, box(-1000, -1000, 1000, 1000), 'inside');
      },
    );
    expect(picked).toBeGreaterThan(100);
    expect(elapsed).toBeLessThan(20);
  });
});
