import { beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '@/model/store';
import { cornerHandle } from './corner-handle';
import { pointer, projectWith, pt, testCtx, wall } from './test-fixtures';
import { wallsStore } from './walls-store';
import { setSnapping } from '../snapping/snapping';
import { editorStore } from '../editor-store';

const top = wall(pt(0, 0), pt(4, 0), 0.2, 'top');
const side = wall(pt(4, 0), pt(4, 3), 0.2, 'side');
const other = wall(pt(10, 0), pt(10, 3), 0.2, 'other');
let floorId = '';

const wallsNow = () => modelStore.getState().model!.floors[floorId]!.data.walls;

/** Drags the top wall's end `b` from where it is now. */
function drag(to: { x: number; y: number }[], end = true) {
  const ctx = testCtx(floorId);
  const payload = { wallId: 'top', end: 'b' as const };
  const from = wallsNow()['top']!.b;
  cornerHandle.onDragStart!(payload, pointer(from), pointer(from), ctx);
  for (const p of to) cornerHandle.onDrag(payload, pointer(p), ctx);
  if (end) cornerHandle.onDragEnd!(payload, pointer(to.at(-1)!), ctx);
}

beforeEach(() => {
  const project = projectWith([top, side, other]);
  floorId = project.floorId;
  modelStore.getState().load(project.model, { discardUnsaved: true });
  wallsStore.setState({ drag: null, snap: null, detach: false });
  setSnapping(true);
});

describe('corner handle', () => {
  it('previews the moving walls during the drag and leaves the model alone', () => {
    drag([pt(5, 1)], false);
    const state = wallsStore.getState().drag;
    expect([...state!.moving].sort()).toEqual(['side', 'top']);
    expect(state!.preview).toEqual([
      { ...top, b: pt(5, 1) },
      { ...side, a: pt(5, 1) },
    ]);
    expect(wallsNow()['top']).toEqual(top);
    cornerHandle.onDragCancel!({ wallId: 'top', end: 'b' }, testCtx(floorId));
    expect(wallsStore.getState().drag).toBeNull();
    expect(modelStore.getState().past).toHaveLength(0);
  });

  it('moves every end at the corner as one undo step', () => {
    drag([pt(5, 1), pt(6, 2)]);
    expect(wallsNow()['top']?.b).toEqual(pt(6, 2));
    expect(wallsNow()['side']?.a).toEqual(pt(6, 2));
    expect(wallsStore.getState().drag).toBeNull();
    expect(modelStore.getState().past).toHaveLength(1);
    modelStore.getState().undo();
    expect(wallsNow()['top']).toEqual(top);
    expect(wallsNow()['side']).toEqual(side);
  });

  it('snaps to other walls but not to the walls it moves', () => {
    drag([pt(9.95, 1.5)]);
    expect(wallsNow()['top']?.b).toEqual(pt(10, 1.5));
    // Back near (4, 0), where only the moving walls were: angle steps from both far ends meet there.
    drag([pt(4.05, 0.04)]);
    expect(wallsNow()['top']?.b.x).toBeCloseTo(4, 9);
    expect(wallsNow()['top']?.b.y).toBeCloseTo(0, 9);
  });

  it('keeps the corner where it was grabbed from, so a dot pushed off a short wall does not jump', () => {
    const ctx = testCtx(floorId);
    const payload = { wallId: 'top', end: 'b' as const };
    const grabbed = pt(4.2, 0);
    cornerHandle.onDragStart!(payload, pointer(grabbed), pointer(grabbed), ctx);
    cornerHandle.onDrag(payload, pointer(pt(5.2, 1)), ctx);
    expect(wallsStore.getState().drag?.preview[0]?.b).toEqual(pt(5, 1));
    cornerHandle.onDragCancel!(payload, ctx);
  });

  it('ignores a drop that would leave a wall without length', () => {
    drag([pt(0.004, 0.003)]);
    expect(modelStore.getState().past).toHaveLength(0);
  });
});

describe('detached corner handle', () => {
  // A three-wall corner at (4, 0): top, side and east meet there.
  const east = wall(pt(4, 0), pt(8, 0), 0.2, 'east');

  beforeEach(() => {
    const project = projectWith([top, side, east, other]);
    floorId = project.floorId;
    modelStore.getState().load(project.model, { discardUnsaved: true });
    editorStore.getState().openFloor(floorId, [{ collection: 'walls', id: 'side' }]);
  });

  /** Drags the side wall's end `a` from where it is now. */
  function detachDrag(to: { x: number; y: number }, modKey = false) {
    const ctx = testCtx(floorId);
    const payload = { wallId: 'side', end: 'a' as const };
    const from = wallsNow()['side']!.a;
    const start = pointer(from, { modKey });
    cornerHandle.onDragStart!(payload, start, pointer(from), ctx);
    cornerHandle.onDrag(payload, pointer(to), ctx);
    cornerHandle.onDragEnd!(payload, pointer(to), ctx);
  }

  it('with the toggle on, frees the selected wall while the other two stay joined, undone in one step', () => {
    wallsStore.setState({ detach: true });
    detachDrag(pt(5, 1));
    expect(wallsNow()['side']?.a).toEqual(pt(5, 1));
    expect(wallsNow()['top']?.b).toEqual(pt(4, 0));
    expect(wallsNow()['east']?.a).toEqual(pt(4, 0));
    expect(modelStore.getState().past).toHaveLength(1);
    modelStore.getState().undo();
    expect(wallsNow()['side']).toEqual(side);
  });

  it('detaches with Ctrl/Cmd held at the start', () => {
    detachDrag(pt(5, 1), true);
    expect(wallsNow()['side']?.a).toEqual(pt(5, 1));
    expect(wallsNow()['top']?.b).toEqual(pt(4, 0));
  });

  it('moves the whole corner without the toggle or the modifier', () => {
    detachDrag(pt(5, 1));
    expect(wallsNow()['top']?.b).toEqual(pt(5, 1));
    expect(wallsNow()['east']?.a).toEqual(pt(5, 1));
  });

  it("frees both selected walls' ends", () => {
    editorStore.getState().select([
      { collection: 'walls', id: 'side' },
      { collection: 'walls', id: 'east' },
    ]);
    detachDrag(pt(5, 1), true);
    expect(wallsNow()['side']?.a).toEqual(pt(5, 1));
    expect(wallsNow()['east']?.a).toEqual(pt(5, 1));
    expect(wallsNow()['top']?.b).toEqual(pt(4, 0));
  });

  it('snaps back onto the corner it left, which re-joins it', () => {
    wallsStore.setState({ detach: true });
    detachDrag(pt(5, 1));
    detachDrag(pt(4.06, 0.05));
    expect(wallsNow()['side']?.a).toEqual(pt(4, 0));
  });

  it('refuses a drop that would make the wall too short', () => {
    wallsStore.setState({ detach: true });
    detachDrag(pt(4.004, 2.997));
    expect(wallsNow()['side']).toEqual(side);
    expect(modelStore.getState().past).toHaveLength(0);
  });
});
