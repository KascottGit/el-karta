import { relativeFrame, toBuilding, type FloorFrame, type Pt, type Wall } from '@el-karta/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '@/model/store';
import { editorStore } from '../editor-store';
import { setSnapping } from '../snapping/snapping';
import { pointer, projectWith, pt, testCtx, wall } from '../walls/test-fixtures';
import { alignStateFor, resetAlign } from './align-store';
import { alignFineTuneHandle, type FineTuneKind } from './fine-tune-handles';
import { ALIGN_TOOL } from './tools';

const CORNERS = [pt(0, 0), pt(8, 0), pt(8, 5), pt(0, 5)];
const rectangle = (corners: readonly Pt[]): Wall[] =>
  corners.map((a, i) => wall(a, corners[(i + 1) % corners.length]!));

let lowerId = '';
let upperId = '';

/** The upper floor drawn as the ground floor's rectangle, shifted by `by` and turned by `turn`°. */
function load(by: Pt = pt(0, 0), turn = 0) {
  const { model, floorId, otherFloorId } = projectWith(rectangle(CORNERS));
  const frame: FloorFrame = { offset: by, rotation: turn };
  model.floors[otherFloorId]!.data.walls = Object.fromEntries(
    rectangle(CORNERS.map((p) => toBuilding(frame, p))).map((w) => [w.id, w]),
  );
  lowerId = floorId;
  upperId = otherFloorId;
  modelStore.getState().load(model, { discardUnsaved: true });
  editorStore.getState().openFloor(upperId);
  editorStore.getState().setTool(ALIGN_TOOL);
}

const data = (id: string) => modelStore.getState().model!.floors[id]!.data;
const ctx = () => testCtx(upperId);
const fineTune = () => alignStateFor(upperId).fineTune;
/** Where the ground floor's point `q` is drawn on the upper floor's plan. */
const underlayAt = (q: Pt, placement = fineTune()?.placement ?? data(upperId).placement) =>
  toBuilding(relativeFrame(data(lowerId).placement, placement), q);
const expectClose = (a: Pt, b: Pt, digits = 9) => {
  expect(a.x).toBeCloseTo(b.x, digits);
  expect(a.y).toBeCloseTo(b.y, digits);
};

function drag(kind: FineTuneKind, from: Pt, to: Pt, extra = {}) {
  const start = pointer(from, extra);
  alignFineTuneHandle.onDragStart!({ kind }, start, start, ctx());
  alignFineTuneHandle.onDrag({ kind }, pointer(to, extra), ctx());
}
/** A point 2,5 m from `centre`, `deg` degrees clockwise from straight up. */
const knobAt = (centre: Pt, deg: number) => {
  const rad = (deg * Math.PI) / 180;
  return pt(centre.x + 2.5 * Math.sin(rad), centre.y - 2.5 * Math.cos(rad));
};
const release = (kind: FineTuneKind, at: Pt) => {
  alignFineTuneHandle.onDragEnd!({ kind }, pointer(at), ctx());
};

beforeEach(() => {
  resetAlign();
  setSnapping(true);
});

describe('dragging the underlay', () => {
  it('previews the move live, stores it as one edit on release, and one undo restores it', () => {
    load(pt(3, 3));
    const lower = data(lowerId);
    drag('move', pt(4, 2.5), pt(5.31, 1.73));
    // The preview moves the underlay; nothing is stored yet.
    expectClose(underlayAt(CORNERS[0]!), pt(1.31, -0.77));
    expect(data(upperId).placement).toBeUndefined();
    expect(fineTune()).toMatchObject({ kind: 'move', snap: null });
    release('move', pt(5.31, 1.73));
    expect(fineTune()).toBeNull();
    expectClose(underlayAt(CORNERS[0]!), pt(1.31, -0.77));
    // Only this floor's placement changed.
    expect(data(lowerId)).toBe(lower);
    expect(modelStore.getState().past).toHaveLength(1);
    modelStore.getState().undo();
    expect(data(upperId).placement).toBeUndefined();
    modelStore.getState().redo();
    modelStore.getState().undo();
    expect(data(upperId).placement).toBeUndefined();
  });

  it('snaps an underlay wall end onto this floor’s, unless Alt is held or snapping is off', () => {
    load(pt(3, 3));
    // A drag by (2.96, 3.03) brings the underlay's corners 5 cm from this floor's.
    drag('move', pt(1, 1), pt(3.96, 4.03));
    expectClose(underlayAt(CORNERS[0]!), pt(3, 3));
    const draft = fineTune();
    expect(draft?.kind === 'move' && draft.snap?.kind).toBe('endpoint');
    expect(draft?.kind === 'move' && draft.shift).toBeCloseTo(Math.hypot(3, 3), 9);
    alignFineTuneHandle.onDragCancel!({ kind: 'move' }, ctx());

    drag('move', pt(1, 1), pt(3.96, 4.03), { altKey: true });
    expectClose(underlayAt(CORNERS[0]!), pt(2.96, 3.03));
    alignFineTuneHandle.onDragCancel!({ kind: 'move' }, ctx());
    setSnapping(false);
    drag('move', pt(1, 1), pt(3.96, 4.03));
    expectClose(underlayAt(CORNERS[0]!), pt(2.96, 3.03));
  });

  it('cancelling the drag (Escape) drops the preview and stores nothing', () => {
    load(pt(3, 3));
    drag('move', pt(4, 2.5), pt(6, 2.5));
    alignFineTuneHandle.onDragCancel!({ kind: 'move' }, ctx());
    expect(fineTune()).toBeNull();
    release('move', pt(6, 2.5));
    expect(data(upperId).placement).toBeUndefined();
    expect(modelStore.getState().past).toHaveLength(0);
  });

  it('turns the underlay about its centre, snapping to parallel with this floor’s walls', () => {
    load(pt(0, 0), 3.4);
    const centre = pt(4, 2.5);
    // Dragged 4° round from the knob above the centre: within 1° of parallel at 3,4°.
    drag('rotate', knobAt(centre, 0), knobAt(centre, 4));
    const draft = fineTune();
    expect(draft?.kind === 'rotate' && draft.angle).toBeCloseTo(3.4, 9);
    expect(draft?.kind === 'rotate' && draft.parallel).toHaveLength(2);
    expectClose(underlayAt(centre), centre);
    release('rotate', knobAt(centre, 4));
    // The upper floor is drawn turned by 3,4°, so it lies turned back by 3,4° in the building.
    expect(data(upperId).placement?.rotation).toBeCloseTo(-3.4, 9);
    expectClose(underlayAt(centre), centre);
    modelStore.getState().undo();
    expect(data(upperId).placement).toBeUndefined();
  });

  it('turns in whole 0,1° steps away from parallel, and freely with Alt', () => {
    load(pt(0, 0), 20);
    const centre = pt(4, 2.5);
    const to = (deg: number) => knobAt(centre, deg);
    drag('rotate', to(0), to(7.33));
    const snapped = fineTune();
    expect(snapped?.kind === 'rotate' && snapped.angle).toBeCloseTo(7.3, 9);
    expect(snapped?.kind === 'rotate' && snapped.parallel).toBeNull();
    alignFineTuneHandle.onDragCancel!({ kind: 'rotate' }, ctx());
    drag('rotate', to(0), to(7.33), { altKey: true });
    const free = fineTune();
    expect(free?.kind === 'rotate' && free.angle).toBeCloseTo(7.33, 9);
  });
});
