import type { Pt } from '@el-karta/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '@/model/store';
import type { CanvasPointer } from '../canvas/extension';
import { editorStore } from '../editor-store';
import { setSnapping } from '../snapping/snapping';
import type { Face } from './face-handles';
import { pointer, projectWith, pt, testCtx, wall } from './test-fixtures';
import { thicknessHandle } from './thickness-handle';
import { wallsStore } from './walls-store';

// A box's top and right side, and a parallel wall below the top whose upper face is at y = 0.4375.
const top = wall(pt(0, 0), pt(4, 0), 0.2, 'top');
const side = wall(pt(4, 0), pt(4, 3), 0.2, 'side');
const below = wall(pt(1, 0.5), pt(3, 0.5), 0.125, 'below');
let floorId = '';

const wallsNow = () => modelStore.getState().model!.floors[floorId]!.data.walls;

/** Drags the top wall's `face` grip from `from` through `to`. */
function drag(
  face: Face,
  from: Pt,
  to: Pt[],
  { end = true, ...extra }: { end?: boolean } & Partial<CanvasPointer> = {},
) {
  const ctx = testCtx(floorId);
  const payload = { wallId: 'top', face };
  thicknessHandle.onDragStart!(payload, pointer(from, extra), pointer(from, extra), ctx);
  for (const p of to) thicknessHandle.onDrag(payload, pointer(p, extra), ctx);
  if (end) thicknessHandle.onDragEnd!(payload, pointer(to.at(-1)!, extra), ctx);
}

beforeEach(() => {
  const project = projectWith([top, side, below]);
  floorId = project.floorId;
  modelStore.getState().load(project.model, { discardUnsaved: true });
  editorStore.getState().select([]);
  wallsStore.setState({ drag: null, snap: null, symmetric: false });
  setSnapping(false);
});

describe('wall thickness grip', () => {
  it('previews the thickness and the moved walls without touching the model, and cancels', () => {
    drag('right', pt(2, 0.12), [pt(2.5, 0.22)], { end: false });
    const state = wallsStore.getState().drag;
    expect(state?.kind === 'thickness' && state.thickness).toBeCloseTo(0.3, 9);
    expect([...state!.moving].sort()).toEqual(['side', 'top']);
    const preview = Object.fromEntries(state!.preview.map((w) => [w.id, w]));
    expect(preview['top']?.a.y).toBeCloseTo(0.05, 9);
    expect(preview['side']?.a.y).toBeCloseTo(0.05, 9);
    expect(wallsNow()['top']).toEqual(top);
    thicknessHandle.onDragCancel!({ wallId: 'top', face: 'right' }, testCtx(floorId));
    expect(wallsStore.getState().drag).toBeNull();
    expect(modelStore.getState().past).toHaveLength(0);
  });

  it('moves only the dragged face, in one undo step', () => {
    drag('left', pt(2, -0.13), [pt(2, -0.2), pt(2, -0.33)]);
    expect(wallsNow()['top']?.thickness).toBeCloseTo(0.4, 9);
    expect(wallsNow()['top']?.a.y).toBeCloseTo(-0.1, 9);
    expect(wallsNow()['side']?.a.y).toBeCloseTo(-0.1, 9);
    expect(modelStore.getState().past).toHaveLength(1);
    modelStore.getState().undo();
    expect(wallsNow()['top']).toEqual(top);
    expect(wallsNow()['side']).toEqual(side);
  });

  it('changes both faces with Shift held at the start or the symmetric toggle on', () => {
    drag('right', pt(2, 0.1), [pt(2, 0.2)], { shiftKey: true });
    expect(wallsNow()['top']).toEqual({ ...top, thickness: expect.closeTo(0.4, 9) as number });
    expect(wallsNow()['side']).toEqual(side);

    wallsStore.setState({ symmetric: true });
    drag('right', pt(2, 0.2), [pt(2, 0.1)], { end: false });
    const state = wallsStore.getState().drag;
    expect(state?.kind === 'thickness' && state.mode).toBe('symmetric');
    // The joined wall stays in the preview, since the layer hides it while the drag lasts.
    expect(state!.preview.map((w) => w.id).sort()).toEqual(['side', 'top']);
  });

  it('snaps the face to a parallel wall, else rounds to centimetres; Alt frees it', () => {
    setSnapping(true);
    drag('right', pt(2, 0.1), [pt(2, 0.43)]);
    expect(wallsNow()['top']?.thickness).toBeCloseTo(0.5375, 9);
    modelStore.getState().undo();

    drag('right', pt(2, 0.1), [pt(2, 0.2734)]);
    expect(wallsNow()['top']?.thickness).toBeCloseTo(0.37, 9);
    modelStore.getState().undo();

    drag('right', pt(2, 0.1), [pt(2, 0.2734)], { altKey: true });
    expect(wallsNow()['top']?.thickness).toBeCloseTo(0.3734, 9);
  });

  it('shows the snap target while dragging', () => {
    setSnapping(true);
    drag('right', pt(2, 0.1), [pt(2, 0.43)], { end: false });
    const state = wallsStore.getState().drag;
    expect(state?.kind === 'thickness' && state.snap?.target).toMatchObject({
      kind: 'face',
      wallId: 'below',
    });
  });

  it('ignores a drop that changes nothing', () => {
    drag('right', pt(2, 0.1), [pt(2, 0.1)]);
    expect(modelStore.getState().past).toHaveLength(0);
  });
});
