import {
  distance,
  EPSILON,
  length,
  normalizeDegrees,
  rotationAbout,
  setFloorFrame,
  toBuilding,
  type FloorData,
  type FloorFrame,
  type Id,
  type Pt,
} from '@el-karta/core';
import { modelStore } from '@/model/store';
import type { CanvasContext, CanvasPointer, Handle } from '../canvas/extension';
import { snappingStore, snapTolerance } from '../snapping/snapping';
import { referenceOf, updateAlign, alignStateFor, type Segment } from './align-store';
import {
  directions,
  endIndex,
  movedPlacement,
  snapShift,
  snapTurn,
  sortedDirections,
  turnedPlacement,
  wallsCentre,
  type Direction,
  type EndIndex,
} from './fine-tune';
import { underlayFrame, underlayWalls } from './picking';

export type FineTuneKind = 'move' | 'rotate';

interface Session {
  floorId: Id;
  /** This floor's placement when the drag started; every preview is a change from it. */
  placement: FloorFrame | undefined;
  start: Pt;
  /** The underlay's centre in this floor's plan, which it turns about. */
  pivot: Pt;
  floor: FloorData;
  /** The reference floor's walls where the underlay was drawn when the drag started. */
  underlay: FloorData['walls'];
  reach: number;
  ends?: readonly Pt[];
  index?: EndIndex;
  underlayDirections?: readonly Direction[];
  floorDirections?: readonly Direction[];
}

let session: Session | null = null;

/** The underlay's centre in this floor's plan, as the handles are drawn. */
export function underlayCentre(floor: FloorData, reference: FloorData, placement?: FloorFrame) {
  const centre = wallsCentre(reference.walls);
  const frame = underlayFrame(placement ? { ...floor, placement } : floor, reference);
  return centre && { centre: toBuilding(frame, centre), rotation: frame.rotation };
}

function begin(kind: FineTuneKind, start: CanvasPointer, ctx: CanvasContext): Session | null {
  const model = modelStore.getState().model;
  const referenceId = model && referenceOf(model, ctx.floorId);
  const floor = model?.floors[ctx.floorId]?.data;
  const reference = referenceId ? model.floors[referenceId]?.data : undefined;
  const placed = floor && reference && underlayCentre(floor, reference);
  if (!floor || !reference || !placed) return null;
  const underlay = underlayWalls(floor, reference);
  const reach = snapTolerance(start, ctx);
  const base = {
    floorId: ctx.floorId,
    placement: floor.placement,
    start: start.world,
    pivot: placed.centre,
    floor,
    underlay,
    reach,
  };
  if (kind === 'move')
    return {
      ...base,
      ends: Object.values(underlay).flatMap((w) => [w.a, w.b]),
      index: endIndex(floor.walls, reach),
    };
  return {
    ...base,
    underlayDirections: directions(underlay),
    floorDirections: sortedDirections(floor.walls),
  };
}

const angleTo = (from: Pt, to: Pt) => (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
const segmentOf = (frame: FloorFrame, w: { a: Pt; b: Pt }): Segment => [
  toBuilding(frame, w.a),
  toBuilding(frame, w.b),
];

function preview(kind: FineTuneKind, s: Session, p: CanvasPointer) {
  const snapping = snappingStore.getState().enabled && !p.altKey;
  if (kind === 'move') {
    const d = { x: p.world.x - s.start.x, y: p.world.y - s.start.y };
    const { shift, snap } =
      snapping && s.ends && s.index
        ? snapShift(s.ends, s.index, d, s.reach)
        : { shift: d, snap: null };
    updateAlign(s.floorId, {
      fineTune: {
        kind,
        placement: movedPlacement(s.placement, shift),
        shift: length(shift),
        snap,
      },
    });
    return;
  }
  const raw = normalizeDegrees(angleTo(s.pivot, p.world) - angleTo(s.pivot, s.start));
  const turn = snapping
    ? snapTurn(s.underlayDirections ?? [], s.floorDirections ?? [], raw)
    : { angle: raw, parallel: null };
  const turned = rotationAbout(s.pivot, turn.angle);
  const under = turn.parallel && s.underlay[turn.parallel.underlayWallId];
  const over = turn.parallel && s.floor.walls[turn.parallel.floorWallId];
  updateAlign(s.floorId, {
    fineTune: {
      kind,
      placement: turnedPlacement(s.placement, s.pivot, turn.angle),
      angle: turn.angle,
      parallel: under && over ? [segmentOf(turned, under), [over.a, over.b]] : null,
    },
  });
}

const changed = (a: FloorFrame | undefined, b: FloorFrame) =>
  distance(a?.offset ?? { x: 0, y: 0 }, b.offset) > EPSILON ||
  Math.abs(normalizeDegrees((a?.rotation ?? 0) - b.rotation)) > EPSILON;

function stop(floorId: Id) {
  session = null;
  updateAlign(floorId, { fineTune: null });
}

/**
 * The underlay's move arrow and rotate knob (decision 7). Dragging previews this floor's placement
 * in `alignStore.fineTune`; releasing stores it as one edit.
 */
export const alignFineTuneHandle: Handle<{ kind: FineTuneKind }> = {
  name: 'align-fine-tune',
  onDragStart: ({ kind }, start, _p, ctx) => {
    session = begin(kind, start, ctx);
  },
  onDrag: ({ kind }, p, ctx) => {
    if (session?.floorId === ctx.floorId) preview(kind, session, p);
  },
  onDragEnd: (_payload, _p, ctx) => {
    const draft = alignStateFor(ctx.floorId).fineTune;
    const before = session;
    stop(ctx.floorId);
    if (!draft || !before || before.floorId !== ctx.floorId) return;
    if (changed(before.placement, draft.placement))
      modelStore.getState().apply(setFloorFrame(ctx.floorId, draft.placement));
  },
  onDragCancel: (_payload, ctx) => {
    stop(ctx.floorId);
  },
};
