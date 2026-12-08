import { toBuilding } from '@el-karta/core';
import { Group, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { drawnFrame } from '../geometry/stacking';
import { toThree } from './merged';
import { drawnMatrix, placeObject } from './placement';

const point = (x: number, y: number, z: number) => ({ x, y, z });

describe('a placed floor’s group', () => {
  const frames = [
    drawnFrame(undefined, 0),
    drawnFrame({ offset: { x: 0, y: 0 }, rotation: 90 }, 0),
    drawnFrame({ offset: { x: 4.5, y: -2 }, rotation: 30 }, 2.8),
    drawnFrame({ offset: { x: -7, y: 3.25 }, rotation: -135 }, 5.6),
  ];

  it('draws each plan point where core’s toBuilding puts it, raised to the base', () => {
    for (const frame of frames) {
      const group = new Group();
      placeObject(group, frame);
      group.updateMatrixWorld();
      for (const p of [point(0, 0, 0), point(1, 0, 0), point(0, 1, 0), point(3, -2, 1.4)]) {
        const drawn = new Vector3(...toThree(p)).applyMatrix4(group.matrixWorld);
        const building = toBuilding(frame.placement, p);
        expect(drawn.x).toBeCloseTo(building.x, 9);
        expect(drawn.z).toBeCloseTo(building.y, 9);
        expect(drawn.y).toBeCloseTo(p.z + frame.base, 9);
      }
    }
  });

  it('turns clockwise on screen: a quarter turn takes plan +x to building +y', () => {
    const group = new Group();
    placeObject(group, drawnFrame({ offset: { x: 0, y: 0 }, rotation: 90 }, 0));
    group.updateMatrixWorld();
    const drawn = new Vector3(...toThree(point(1, 0, 0))).applyMatrix4(group.matrixWorld);
    // three.js z is plan y.
    expect(drawn.x).toBeCloseTo(0, 9);
    expect(drawn.z).toBeCloseTo(1, 9);
  });

  it('is a rigid, unmirrored transform', () => {
    for (const frame of frames) {
      const m = drawnMatrix(frame);
      expect(m.determinant()).toBeCloseTo(1, 9);
      const scale = new Vector3();
      m.decompose(new Vector3(), new Group().quaternion, scale);
      expect(scale.x).toBeCloseTo(1, 9);
      expect(scale.y).toBeCloseTo(1, 9);
      expect(scale.z).toBeCloseTo(1, 9);
    }
  });
});
