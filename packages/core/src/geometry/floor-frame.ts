import type { FloorData, FloorFrame, Pt } from '../schemas/index.ts';
import { distance } from './vec.ts';

/** The frame of a floor without `placement`: its plan coordinates are building coordinates. */
export const IDENTITY_FRAME: FloorFrame = { offset: { x: 0, y: 0 }, rotation: 0 };

const radians = (degrees: number) => (degrees * Math.PI) / 180;
const degrees = (rad: number) => (rad * 180) / Math.PI;

/** Degrees in (−180, 180]. */
export function normalizeDegrees(angle: number): number {
  const turned = ((((angle + 180) % 360) + 360) % 360) - 180;
  return turned === -180 ? 180 : turned;
}

const rotate = (p: Pt, angle: number): Pt => {
  const cos = Math.cos(radians(angle));
  const sin = Math.sin(radians(angle));
  return { x: cos * p.x - sin * p.y, y: sin * p.x + cos * p.y };
};

/** A floor's plan point in building coordinates. */
export function toBuilding(frame: FloorFrame | undefined, p: Pt): Pt {
  if (!frame) return p;
  const r = rotate(p, frame.rotation);
  return { x: frame.offset.x + r.x, y: frame.offset.y + r.y };
}

/** A building point in the floor's plan coordinates. */
export function fromBuilding(frame: FloorFrame | undefined, p: Pt): Pt {
  if (!frame) return p;
  return rotate({ x: p.x - frame.offset.x, y: p.y - frame.offset.y }, -frame.rotation);
}

/** The frame that applies `inner`, then `outer`. */
export function composeFrames(outer: FloorFrame, inner: FloorFrame): FloorFrame {
  return {
    offset: toBuilding(outer, inner.offset),
    rotation: normalizeDegrees(outer.rotation + inner.rotation),
  };
}

export function invertFrame(frame: FloorFrame): FloorFrame {
  return {
    offset: rotate({ x: -frame.offset.x, y: -frame.offset.y }, -frame.rotation),
    rotation: normalizeDegrees(-frame.rotation),
  };
}

/** Maps plan points of a floor with frame `from` into the plan of a floor with frame `to`. */
export const relativeFrame = (
  from: FloorFrame | undefined,
  to: FloorFrame | undefined,
): FloorFrame => composeFrames(invertFrame(to ?? IDENTITY_FRAME), from ?? IDENTITY_FRAME);

export const translationFrame = (by: Pt): FloorFrame => ({ offset: by, rotation: 0 });

/** Turns points by `angle` degrees (clockwise on screen) about `pivot`. */
export function rotationAbout(pivot: Pt, angle: number): FloorFrame {
  const r = rotate(pivot, angle);
  return { offset: { x: pivot.x - r.x, y: pivot.y - r.y }, rotation: normalizeDegrees(angle) };
}

/** Closer than this, in metres, two picked points give no direction to align by. */
export const MIN_PAIR_DISTANCE = 0.05;

export interface PointPair {
  /** A point in the frame being placed. */
  here: Pt;
  /** Where it should land. */
  there: Pt;
}

export interface TwoPairFit {
  /** Maps `here` points onto `there` points: their directions match and their midpoints meet. */
  frame: FloorFrame;
  /** `|there₂ − there₁| / |here₂ − here₁|`; 1 when both sides are drawn at the same scale. */
  scaleRatio: number;
  /** The midpoint of the `here` points, the natural pivot for rescaling by `scaleRatio`. */
  pivot: Pt;
}

/**
 * The rigid frame that best lays two picked pairs on top of each other. Any scale difference is
 * split evenly between the pairs and reported in `scaleRatio`, never absorbed. Null when either
 * side's points are too close to give a direction.
 */
export function fitTwoPairs(first: PointPair, second: PointPair): TwoPairFit | null {
  const hereLength = distance(first.here, second.here);
  const thereLength = distance(first.there, second.there);
  if (hereLength < MIN_PAIR_DISTANCE || thereLength < MIN_PAIR_DISTANCE) return null;
  const angle = (a: Pt, b: Pt) => Math.atan2(b.y - a.y, b.x - a.x);
  const rotation = normalizeDegrees(
    degrees(angle(first.there, second.there) - angle(first.here, second.here)),
  );
  const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const pivot = mid(first.here, second.here);
  const target = mid(first.there, second.there);
  const turned = rotate(pivot, rotation);
  return {
    frame: { offset: { x: target.x - turned.x, y: target.y - turned.y }, rotation },
    scaleRatio: thereLength / hereLength,
    pivot,
  };
}

/** Another floor's walls mapped by `frame`, e.g. into this floor's plan for snapping to an underlay. */
export function wallsInFrame(walls: FloorData['walls'], frame: FloorFrame): FloorData['walls'] {
  const out: FloorData['walls'] = {};
  for (const [id, wall] of Object.entries(walls))
    out[id] = { ...wall, a: toBuilding(frame, wall.a), b: toBuilding(frame, wall.b) };
  return out;
}
