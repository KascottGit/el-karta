import { Group, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { glyphHit } from '@/features/floorplan/canvas/handle-layout';
import { HANDLE_GLYPH, WALL_HANDLE_MODES } from '@/ui/theme/handles';
import { TOUCH_RADIUS } from '@/features/floorplan/canvas/hit';
import { FloorFixture, pt } from '../geometry/test-fixtures';
import { distanceToSegment } from './ray';
import { gizmoHandles, handleNear, type GizmoHandle, type ScreenHandle } from './handles';
import { drawnAt, pixelSize, screenHandles, worldOf } from './screen';

const SIZE = { width: 800, height: 600 };

/** Each handle's centre grabs it, and no two touch areas meet. */
function expectApart(on: readonly ScreenHandle[]) {
  for (const [i, a] of on.entries()) {
    expect(handleNear(on, a.at, TOUCH_RADIUS)).toBe(a.name);
    for (const b of on.slice(i + 1)) {
      const gap = Math.min(
        distanceToSegment(a.from, b.from, b.to),
        distanceToSegment(a.to, b.from, b.to),
        distanceToSegment(b.from, a.from, a.to),
        distanceToSegment(b.to, a.from, a.to),
      );
      expect(
        gap - a.radius - b.radius - 2 * TOUCH_RADIUS,
        `${a.name} and ${b.name}`,
      ).toBeGreaterThan(0);
    }
  }
}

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

// A move arrow on a face, pointing across the screen (plan x), starting 32 px out along it.
const arrow: GizmoHandle = {
  name: 'move-left',
  at: { x: 0, y: 0, z: 1 },
  constraint: { kind: 'axis', dir: { x: 1, y: 0, z: 0 } },
  action: 'move',
  outset: { dir: { x: 1, y: 0, z: 0 }, px: 32 },
};
const ARROW = HANDLE_GLYPH.arrow.length;

describe('drawnAt and screenHandles', () => {
  it.each([0.3, 3, 30])('draw an outset the same number of pixels away at %d m', (d) => {
    const { group, camera } = view(d);
    const base = worldOf(group, arrow.at);
    const { centre, metres } = drawnAt(camera, SIZE, group, arrow);
    expect(metres).toBeCloseTo(pixelSize(camera, SIZE, base));
    expect(centre.distanceTo(base) / metres).toBeCloseTo(32);
    const [on] = screenHandles(camera, SIZE, group, [arrow]);
    // Drawn from its outset point outwards: its centre half its length further out.
    expect(on!.at.x - SIZE.width / 2).toBeCloseTo(32 + ARROW / 2, 0);
    expect(on!.at.y).toBeCloseTo(SIZE.height / 2, 0);
    // The grab capsule covers the arrow from its inner to its outer end.
    const hit = glyphHit('move');
    expect(on!.radius).toBe(hit.radius);
    expect(on!.from.x - hit.radius - SIZE.width / 2).toBeCloseTo(32, 0);
    expect(on!.to.x + hit.radius - SIZE.width / 2).toBeCloseTo(32 + ARROW, 0);
  });

  it('span a thickness bar’s length along its face for picking', () => {
    const { group, camera } = view(3);
    // Its normal along the view, so the face it lies on faces the camera.
    const plate: GizmoHandle = {
      name: 'face-left',
      at: { x: 0, y: 0, z: 1 },
      constraint: { kind: 'axis', dir: { x: 0, y: -1, z: 0 } },
      action: 'thickness',
    };
    const [on] = screenHandles(camera, SIZE, group, [plate]);
    expect(on!.action).toBe('thickness');
    expect(Math.abs(on!.to.x - on!.from.x)).toBeCloseTo(2 * glyphHit('thickness').along, 0);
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

  it('push a spread handle out to its least distance on screen, and leave it when farther', () => {
    const near: GizmoHandle = {
      name: 'end',
      at: { x: 0.1, y: 0, z: 1 },
      constraint: { kind: 'axis', dir: { x: 1, y: 0, z: 0 } },
      action: 'resize',
      spread: { from: { x: 0, y: 0, z: 1 }, dir: { x: 1, y: 0, z: 0 }, px: 40 },
    };
    const far = view(30);
    const [pushed] = screenHandles(far.camera, SIZE, far.group, [near]);
    expect(pushed!.at.x - SIZE.width / 2).toBeCloseTo(40, 0);
    const close = view(0.5);
    const [kept] = screenHandles(close.camera, SIZE, close.group, [near]);
    const plain: GizmoHandle = { ...near };
    delete plain.spread;
    const base = screenHandles(close.camera, SIZE, close.group, [plain]);
    expect(kept!.at.x).toBeCloseTo(base[0]!.at.x, 6);
    expect(kept!.at.x - SIZE.width / 2).toBeGreaterThan(40);
  });

  it.each([3, 30])(
    'keep a window’s handles apart on screen at %d m, so each glyph’s centre grabs it',
    (d) => {
      const f = new FloorFixture(2.5);
      const w = f.wall(pt(-2, 0), pt(2, 0));
      const win = f.opening(w.id, 'window', 1.6, 0.8, 1.2, 0.4);
      const { group, camera } = view(d);
      const on = screenHandles(
        camera,
        SIZE,
        group,
        gizmoHandles(f.data, { collection: 'openings', id: win.id }),
      );
      expect(on).toHaveLength(5);
      expectApart(on);
    },
  );

  it.each(WALL_HANDLE_MODES)(
    'keep a short far wall’s %s handles apart, seen from above at a slant',
    (mode) => {
      const f = new FloorFixture(2.5);
      const w = f.wall(pt(-0.5, 0), pt(0.5, 0), { thickness: 0.12 });
      const group = new Group();
      group.position.y = 3;
      group.updateMatrixWorld();
      const camera = new PerspectiveCamera(50, SIZE.width / SIZE.height, 0.01, 200);
      camera.position.set(0, 3 + 25, 40);
      camera.lookAt(0, 3 + 1, 0);
      camera.updateMatrixWorld();
      const handles = gizmoHandles(
        f.data,
        { collection: 'walls', id: w.id },
        { mode, detach: false },
      );
      expectApart(screenHandles(camera, SIZE, group, handles));
    },
  );
});
