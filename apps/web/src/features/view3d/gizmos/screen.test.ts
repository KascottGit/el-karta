import { Group, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { GizmoHandle } from './handles';
import { drawnAt, pixelSize, screenHandles, worldOf } from './screen';

const SIZE = { width: 800, height: 600 };

function view(distance: number) {
  const group = new Group();
  group.position.y = 3;
  group.updateMatrixWorld();
  const camera = new PerspectiveCamera(50, SIZE.width / SIZE.height, 0.01, 100);
  // Looking straight down the plan's -y axis (three.js -z) at the plan point (0, 0, 1).
  camera.position.set(0, 4, distance);
  camera.lookAt(0, 4, 0);
  camera.updateMatrixWorld();
  return { group, camera };
}

// A move arrow on a face, pointing across the screen (plan x), pushed out 32 px along it.
const arrow: GizmoHandle = {
  name: 'move-left',
  at: { x: 0, y: 0, z: 1 },
  constraint: { kind: 'axis', dir: { x: 1, y: 0, z: 0 } },
  shape: 'arrow',
  outset: { dir: { x: 1, y: 0, z: 0 }, px: 32 },
};

describe('drawnAt and screenHandles', () => {
  it.each([0.3, 3, 30])('draw an outset the same number of pixels away at %d m', (d) => {
    const { group, camera } = view(d);
    const base = worldOf(group, arrow.at);
    const { centre, metres } = drawnAt(camera, SIZE, group, arrow);
    expect(metres).toBeCloseTo(pixelSize(camera, SIZE, base));
    expect(centre.distanceTo(base) / metres).toBeCloseTo(32);
    const [on] = screenHandles(camera, SIZE, group, [arrow]);
    expect(on!.at.x - SIZE.width / 2).toBeCloseTo(32, 0);
    expect(on!.at.y).toBeCloseTo(SIZE.height / 2, 0);
    // The shaft starts 10 px out from the face: 32 minus half the 44 px arrow.
    expect(on!.from.x - SIZE.width / 2).toBeCloseTo(10, 0);
  });

  it('span a face plate’s width along its face for picking', () => {
    const { group, camera } = view(3);
    // Its normal along the view, so the face it lies on faces the camera.
    const plate: GizmoHandle = {
      name: 'face-left',
      at: { x: 0, y: 0, z: 1 },
      constraint: { kind: 'axis', dir: { x: 0, y: -1, z: 0 } },
      shape: 'plate',
    };
    const [on] = screenHandles(camera, SIZE, group, [plate]);
    expect(on!.shape).toBe('plate');
    expect(Math.abs(on!.to.x - on!.from.x)).toBeCloseTo(20, 0);
    expect(on!.to.y - on!.from.y).toBeCloseTo(0, 6);
    expect((on!.from.x + on!.to.x) / 2).toBeCloseTo(on!.at.x, 6);
  });

  it('leave a handle without an outset at its point', () => {
    const { group, camera } = view(3);
    const plain: GizmoHandle = { ...arrow };
    delete plain.outset;
    const { centre } = drawnAt(camera, SIZE, group, plain);
    expect(centre.distanceTo(new Vector3(0, 4, 0))).toBeLessThan(1e-9);
  });
});
