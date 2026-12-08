import { fromBuilding, toBuilding, type FloorFrame, type Pt, type Wall } from '@el-karta/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '@/model/store';
import { editorStore } from '../editor-store';
import { setSnapping } from '../snapping/snapping';
import { pointer, projectWith, pt, testCtx, wall } from '../walls/test-fixtures';
import { alignStateFor, alignStore, resetAlign } from './align-store';
import { alignEdit } from './apply';
import { ALIGN_TOOL, alignPickHandle, alignTool } from './tools';

/** Where the upper floor really lies: drawn turned and shifted against the ground floor. */
const TRUE_FRAME: FloorFrame = { offset: { x: 3, y: -2 }, rotation: 30 };
const CORNERS = [pt(0, 0), pt(8, 0), pt(8, 5), pt(0, 5)];
const rectangle = (corners: readonly Pt[]): Wall[] =>
  corners.map((a, i) => wall(a, corners[(i + 1) % corners.length]!));

let lowerId = '';
let upperId = '';

/** The upper floor's drawing of the ground floor's corners, `drawnScale` times their true size. */
function load(drawnScale = 1) {
  const { model, floorId, otherFloorId } = projectWith(rectangle(CORNERS));
  const drawn = CORNERS.map((p) => {
    const q = fromBuilding(TRUE_FRAME, p);
    return pt(q.x * drawnScale, q.y * drawnScale);
  });
  model.floors[otherFloorId]!.data.walls = Object.fromEntries(
    rectangle(drawn).map((w) => [w.id, w]),
  );
  lowerId = floorId;
  upperId = otherFloorId;
  modelStore.getState().load(model, { discardUnsaved: true });
  editorStore.getState().openFloor(upperId);
  editorStore.getState().setTool(ALIGN_TOOL);
  return drawn;
}

const floor = (id: string) => modelStore.getState().model!.floors[id]!;
const ctx = () => testCtx(upperId);
const near = (p: Pt) => pt(p.x + 0.04, p.y - 0.03);
const tap = (p: Pt, extra = {}) => {
  alignTool.onTap!(pointer(p, extra), ctx());
};
const picks = () => alignStateFor(upperId).picks;

/** Every corner of the upper floor, in the building, against the ground floor's. */
function expectCornersMeet(tolerance: number) {
  const upper = floor(upperId).data;
  const ends = Object.values(upper.walls).map((w) => toBuilding(upper.placement, w.a));
  for (const corner of CORNERS) {
    const nearest = Math.min(...ends.map((e) => Math.hypot(e.x - corner.x, e.y - corner.y)));
    expect(nearest).toBeLessThan(tolerance);
  }
}

function pickCorners(drawn: readonly Pt[]) {
  tap(near(drawn[0]!));
  tap(near(CORNERS[0]!));
  tap(near(drawn[2]!));
  tap(near(CORNERS[2]!));
}

beforeEach(() => {
  resetAlign();
  setSnapping(true);
});

describe('align tool', () => {
  it('snaps each pick to its own floor’s wall ends and lays the floors on top of each other', () => {
    const drawn = load();
    pickCorners(drawn);
    expect(picks()).toEqual([drawn[0], CORNERS[0], drawn[2], CORNERS[2]]);

    const edit = alignEdit(upperId, floor(upperId).data, picks(), { rescale: false })!;
    modelStore.getState().apply(edit);
    const placement = floor(upperId).data.placement!;
    expect(placement.rotation).toBeCloseTo(TRUE_FRAME.rotation, 9);
    expect(placement.offset.x).toBeCloseTo(TRUE_FRAME.offset.x, 9);
    expect(placement.offset.y).toBeCloseTo(TRUE_FRAME.offset.y, 9);
    expectCornersMeet(1e-9);

    modelStore.getState().undo();
    expect(floor(upperId).data.placement).toBeUndefined();
  });

  it('picks the underlay where it is drawn, through both floors’ placements', () => {
    const drawn = load();
    // Moving the ground floor moves its underlay on the upper floor's plan by the same amount.
    const lowerFrame: FloorFrame = { offset: { x: 1, y: 2 }, rotation: 0 };
    modelStore.getState().apply((draft) => {
      draft.floors[lowerId]!.data.placement = lowerFrame;
    });
    const shifted = CORNERS.map((p) => toBuilding(lowerFrame, p));
    tap(near(drawn[0]!));
    tap(near(CORNERS[0]!));
    expect(picks()[1]).toEqual(near(CORNERS[0]!));
    clearPicksByEscape();
    tap(near(drawn[0]!));
    tap(near(shifted[0]!));
    tap(near(drawn[2]!));
    tap(near(shifted[2]!));
    expect(picks()).toEqual([drawn[0], shifted[0], drawn[2], shifted[2]]);
  });

  it('does not snap a pick to the other floor’s corners, and leaves it free with Alt or snapping off', () => {
    const drawn = load();
    // On this floor, near the underlay's corner only: stays where tapped.
    tap(near(CORNERS[1]!));
    expect(picks()[0]).toEqual(near(CORNERS[1]!));
    // On the underlay, near this floor's corner only: stays where tapped.
    tap(near(drawn[1]!));
    expect(picks()[1]).toEqual(near(drawn[1]!));
    tap(near(drawn[2]!), { altKey: true });
    expect(picks()[2]).toEqual(near(drawn[2]!));
    setSnapping(false);
    tap(near(CORNERS[2]!));
    expect(picks()[3]).toEqual(near(CORNERS[2]!));
    // A fifth tap changes nothing.
    tap(near(drawn[3]!));
    expect(picks()).toHaveLength(4);
  });

  it('shows a scale difference, and rescaling makes the corners meet within a millimetre in one undo step', () => {
    const drawn = load(1 / 1.05);
    modelStore.getState().apply((draft) => {
      draft.floors[upperId]!.data.scale = { source: 'user', metresPerPixel: 0.01 };
    });
    pickCorners(drawn);
    const data = floor(upperId).data;
    const choice = { rescale: true };
    modelStore.getState().apply(alignEdit(upperId, data, picks(), choice)!);
    expectCornersMeet(1e-9);
    expect(floor(upperId).data.scale?.metresPerPixel).toBeCloseTo(0.0105, 9);

    modelStore.getState().undo();
    expect(floor(upperId).data).toEqual(data);
  });

  it('gives no edit until four picks that are far enough apart', () => {
    const drawn = load();
    tap(near(drawn[0]!));
    tap(near(CORNERS[0]!));
    tap(near(drawn[2]!));
    expect(alignEdit(upperId, floor(upperId).data, picks(), { rescale: false })).toBeNull();
    const tooClose = [drawn[0]!, CORNERS[0]!, drawn[0]!, CORNERS[2]!];
    expect(alignEdit(upperId, floor(upperId).data, tooClose, { rescale: false })).toBeNull();
  });

  it('clears the picks on Escape, and leaves the tool on a second Escape', () => {
    const drawn = load();
    tap(near(drawn[0]!));
    expect(clearPicksByEscape()).toBe(true);
    expect(picks()).toEqual([]);
    expect(clearPicksByEscape()).toBe(false);
  });

  it('moves a dragged marker with the same snapping, and puts it back when the drag is cancelled', () => {
    const drawn = load();
    pickCorners(drawn);
    const before = picks();
    alignPickHandle.onDragStart!({ index: 1 }, pointer(CORNERS[0]!), pointer(CORNERS[0]!), ctx());
    alignPickHandle.onDrag({ index: 1 }, pointer(near(CORNERS[1]!)), ctx());
    expect(picks()[1]).toEqual(CORNERS[1]);
    expect(alignStore.getState().snap?.kind).toBe('endpoint');
    alignPickHandle.onDragCancel!({ index: 1 }, ctx());
    expect(picks()).toEqual(before);
    expect(alignStore.getState().snap).toBeNull();
  });

  it('forgets the picks when the tool is left', () => {
    const drawn = load();
    tap(near(drawn[0]!));
    alignTool.onDeactivate!(ctx());
    expect(alignStateFor(upperId)).toMatchObject({ picks: [] });
  });
});

function clearPicksByEscape() {
  return alignTool.onKeyDown!({ key: 'Escape' } as KeyboardEvent, ctx());
}
