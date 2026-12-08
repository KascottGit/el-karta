import {
  add,
  composeFrames,
  distance,
  EPSILON,
  IDENTITY_FRAME,
  rotationAbout,
  scale,
  sub,
  toBuilding,
  translationFrame,
  type FloorData,
  type FloorFrame,
  type Id,
  type Pt,
  type Snap,
} from '@el-karta/core';
import { HANDLE_GLYPH } from '@/ui/theme/handles';
import type { HandleSpot } from '../canvas/handle-layout';

/** Whole steps the underlay turns in while snapping, in degrees. */
export const TURN_STEP = 0.1;
/** An underlay wall this close to parallel with one of this floor's walls turns to parallel. */
export const PARALLEL_DEGREES = 1;
/** Screen pixels from the underlay's centre to the rotate knob. */
export const KNOB_PX = 56;

/**
 * This floor's placement after the underlay moved by `d` in this floor's plan. The underlay is
 * drawn by `inverse(placement) ∘ reference`, so moving it by `d` is this floor moving by `−d`.
 */
export const movedPlacement = (placement: FloorFrame | undefined, d: Pt): FloorFrame =>
  composeFrames(placement ?? IDENTITY_FRAME, translationFrame(scale(d, -1)));

/** This floor's placement after the underlay turned by `angle` degrees about `pivot` (this plan). */
export const turnedPlacement = (
  placement: FloorFrame | undefined,
  pivot: Pt,
  angle: number,
): FloorFrame => composeFrames(placement ?? IDENTITY_FRAME, rotationAbout(pivot, -angle));

/** The centre of the reference floor's wall bounds in its own plan, or null without walls. */
export function wallsCentre(walls: FloorData['walls']): Pt | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const w of Object.values(walls))
    for (const p of [w.a, w.b]) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
  return minX <= maxX ? { x: (minX + maxX) / 2, y: (minY + maxY) / 2 } : null;
}

export interface FineTuneSpots {
  move: HandleSpot;
  rotate: HandleSpot;
  /** The underlay's centre, which the move arrow is centred on and the knob turns about. */
  centre: Pt;
}

/**
 * The move arrow centred on the underlay's centre, pointing along the underlay's x axis, and the
 * rotate knob `KNOB_PX` across it, so both turn with the underlay and their touch areas never meet.
 */
export function fineTuneSpots(
  centre: Pt,
  rotation: number,
  pxToWorld: (px: number) => number,
): FineTuneSpots {
  const turn = { offset: { x: 0, y: 0 }, rotation };
  const along = toBuilding(turn, { x: 1, y: 0 });
  const up = toBuilding(turn, { x: 0, y: -1 });
  return {
    move: {
      action: 'move',
      at: sub(centre, scale(along, pxToWorld(HANDLE_GLYPH.arrow.length / 2))),
      dir: along,
    },
    rotate: { action: 'resize', at: add(centre, scale(up, pxToWorld(KNOB_PX))), dir: up },
    centre,
  };
}

interface End {
  at: Pt;
  wallId: Id;
  end: 'a' | 'b';
}

/** This floor's wall ends hashed into cells as wide as the snap reach, built once per drag. */
export interface EndIndex {
  cell: number;
  cells: Map<string, End[]>;
}

const key = (ix: number, iy: number) => `${ix},${iy}`;

export function endIndex(walls: FloorData['walls'], cell: number): EndIndex {
  const cells = new Map<string, End[]>();
  for (const w of Object.values(walls))
    for (const end of ['a', 'b'] as const) {
      const at = w[end];
      const k = key(Math.floor(at.x / cell), Math.floor(at.y / cell));
      const list = cells.get(k);
      const item = { at, wallId: w.id, end };
      if (list) list.push(item);
      else cells.set(k, [item]);
    }
  return { cell, cells };
}

function nearestEnd(index: EndIndex, p: Pt, reach: number): { end: End; d: number } | null {
  const ix = Math.floor(p.x / index.cell);
  const iy = Math.floor(p.y / index.cell);
  let best: { end: End; d: number } | null = null;
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++)
      for (const end of index.cells.get(key(ix + dx, iy + dy)) ?? []) {
        const d = distance(end.at, p);
        if (d <= reach && (!best || d < best.d)) best = { end, d };
      }
  return best;
}

/**
 * How far the underlay moves for a drag by `d`: as dragged, or, when one of its wall ends (`ends`,
 * where they were when the drag started) comes within `reach` of one of this floor's, the shift
 * that lays the nearest such pair on top of each other. `reach` must not exceed the index's cell.
 */
export function snapShift(
  ends: readonly Pt[],
  index: EndIndex,
  d: Pt,
  reach: number,
): { shift: Pt; snap: Snap | null } {
  let best: { from: Pt; end: End; d: number } | null = null;
  for (const e of ends) {
    const moved = add(e, d);
    const hit = nearestEnd(index, moved, reach);
    if (hit && (!best || hit.d < best.d)) best = { from: moved, ...hit };
  }
  if (!best) return { shift: d, snap: null };
  const { end } = best;
  return {
    shift: add(d, sub(end.at, best.from)),
    snap: {
      point: end.at,
      kind: 'endpoint',
      targets: [{ kind: 'endpoint', wallId: end.wallId, end: end.end }],
    },
  };
}

/** A wall's direction as an angle in [0, 180) degrees: parallel walls share it. */
export interface Direction {
  angle: number;
  wallId: Id;
}

const halfTurn = (angle: number) => ((angle % 180) + 180) % 180;

export function directions(walls: FloorData['walls']): Direction[] {
  const out: Direction[] = [];
  for (const w of Object.values(walls)) {
    if (distance(w.a, w.b) < EPSILON) continue;
    const angle = (Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) * 180) / Math.PI;
    out.push({ angle: halfTurn(angle), wallId: w.id });
  }
  return out;
}

/** Sorted by angle, for `snapTurn`. */
export const sortedDirections = (walls: FloorData['walls']): Direction[] =>
  directions(walls).sort((a, b) => a.angle - b.angle);

/** The direction in `sorted` nearest `angle` (in [0, 180)), going round at 180°. */
function nearestDirection(sorted: readonly Direction[], angle: number) {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid]!.angle < angle) lo = mid + 1;
    else hi = mid;
  }
  const candidates = [
    sorted[lo % sorted.length]!,
    sorted[(lo + sorted.length - 1) % sorted.length]!,
  ];
  let best: { direction: Direction; diff: number } | null = null;
  for (const direction of candidates) {
    const diff = halfTurn(direction.angle - angle + 90) - 90;
    if (!best || Math.abs(diff) < Math.abs(best.diff)) best = { direction, diff };
  }
  return best!;
}

export interface TurnSnap {
  angle: number;
  /** The underlay wall and this floor's wall that the turn made parallel. */
  parallel: { underlayWallId: Id; floorWallId: Id } | null;
}

/**
 * How far the underlay turns for a drag by `angle` degrees: to where one of its walls (`underlay`,
 * their directions when the drag started) is parallel to one of this floor's (`floor`, sorted) if
 * one comes within `PARALLEL_DEGREES`, the nearest such pair winning; else to whole `TURN_STEP`s.
 */
export function snapTurn(
  underlay: readonly Direction[],
  floor: readonly Direction[],
  angle: number,
): TurnSnap {
  let best: { diff: number; underlayWallId: Id; floorWallId: Id } | null = null;
  if (floor.length > 0)
    for (const u of underlay) {
      const { direction, diff } = nearestDirection(floor, halfTurn(u.angle + angle));
      if (Math.abs(diff) <= PARALLEL_DEGREES && (!best || Math.abs(diff) < Math.abs(best.diff)))
        best = { diff, underlayWallId: u.wallId, floorWallId: direction.wallId };
    }
  if (best) {
    const { diff, underlayWallId, floorWallId } = best;
    return { angle: angle + diff, parallel: { underlayWallId, floorWallId } };
  }
  return { angle: Math.round(angle / TURN_STEP) / (1 / TURN_STEP), parallel: null };
}
