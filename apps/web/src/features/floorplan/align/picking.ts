import {
  relativeFrame,
  snapPoint,
  wallsInFrame,
  type FloorData,
  type FloorFrame,
  type Model,
  type Id,
  type Pt,
  type Snap,
} from '@el-karta/core';
import { pickIsOnUnderlay, type AlignPicks } from './align-store';

/** Maps the reference floor's plan into this floor's plan, where the underlay is drawn. */
/** Where the underlay is drawn in this floor's plan; `placement` previews another one for this floor. */
export const underlayFrame = (
  floor: FloorData,
  reference: FloorData,
  placement: FloorFrame | undefined = floor.placement,
): FloorFrame => relativeFrame(reference.placement, placement);

let mapped: {
  walls: FloorData['walls'];
  frame: FloorFrame;
  result: FloorData['walls'];
} | null = null;

const sameFrame = (a: FloorFrame, b: FloorFrame) =>
  a.rotation === b.rotation && a.offset.x === b.offset.x && a.offset.y === b.offset.y;

/** The reference floor's walls in this floor's plan, kept while neither changes (one per pointer move). */
export function underlayWalls(floor: FloorData, reference: FloorData): FloorData['walls'] {
  const frame = underlayFrame(floor, reference);
  if (mapped?.walls !== reference.walls || !sameFrame(mapped.frame, frame))
    mapped = { walls: reference.walls, frame, result: wallsInFrame(reference.walls, frame) };
  return mapped.result;
}

const free = (p: Pt): Snap => ({ point: p, kind: 'none', targets: [] });

/** Snaps to wall ends only: the corners picks are made on. Null `tolerance` leaves the point free. */
export function wallEndSnap(walls: FloorData['walls'], p: Pt, tolerance: number | null): Snap {
  if (tolerance === null) return free(p);
  const snap = snapPoint({ walls }, p, { tolerance });
  return snap.kind === 'endpoint' ? snap : free(p);
}

/**
 * Where pick `index` lands for a pointer at `p`: picks 0 and 2 on this floor's wall ends, 1 and 3
 * on the underlay's.
 */
export function snapPick(
  model: Model,
  floorId: Id,
  referenceId: Id | null,
  index: number,
  p: Pt,
  tolerance: number | null,
): Snap {
  const floor = model.floors[floorId]?.data;
  const reference = referenceId ? model.floors[referenceId]?.data : undefined;
  if (!floor) return free(p);
  if (!pickIsOnUnderlay(index)) return wallEndSnap(floor.walls, p, tolerance);
  return reference ? wallEndSnap(underlayWalls(floor, reference), p, tolerance) : free(p);
}

/** The picks with `p` added as the next one, at most four. */
export const withPick = (picks: AlignPicks, p: Pt): AlignPicks =>
  picks.length >= 4 ? picks : [...picks, p];

/** The picks with pick `index` moved to `p`. */
export const movePick = (picks: AlignPicks, index: number, p: Pt): AlignPicks =>
  picks.map((q, i) => (i === index ? p : q));

/** A marker's name: 1 and 2 on this floor, 1′ and 2′ on the reference. */
export const pickLabel = (index: number) =>
  `${Math.floor(index / 2) + 1}${pickIsOnUnderlay(index) ? '′' : ''}`;
