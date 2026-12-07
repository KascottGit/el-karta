import {
  add,
  cross,
  distance,
  dot,
  EPSILON,
  leftNormal,
  normalize,
  scale,
  sub,
  type Id,
  type Pt,
  type Wall,
} from '@el-karta/core';
import type { SnapLabelKind } from '../snapping/snap-label';
import type { Face } from './face-handles';
import { PARALLEL_SIN } from './move-wall';
import { JOINT_TOLERANCE, type WallEnd } from './wall-outline';

/** What a dragged wall face snapped to. */
export type FaceSnapTarget =
  /** A face of a parallel wall, as the segment along its centre line offset by half its thickness. */
  | { kind: 'face'; wallId: Id; face: Face; from: Pt; to: Pt }
  /** A wall end the face line now passes through. */
  | { kind: 'end'; wallId: Id; end: WallEnd; at: Pt };

export interface FaceSnap {
  /** The face line's signed distance from the wall's centre line, along its left normal (metres). */
  offset: number;
  target: FaceSnapTarget;
}

/** What a face drag snapped to, as the label next to the dragged handle names it. */
export const faceSnapLabel = (snap: FaceSnap | null): SnapLabelKind | null =>
  snap ? (snap.target.kind === 'face' ? 'wall' : 'corner') : null;

/** The two faces of a wall as segments, left first; empty for a wall without length. */
export function wallFaces(wall: Wall): { face: Face; from: Pt; to: Pt }[] {
  const along = normalize(sub(wall.b, wall.a));
  if (along.x === 0 && along.y === 0) return [];
  const left = scale(leftNormal(along), wall.thickness / 2);
  return [
    { face: 'left', from: add(wall.a, left), to: add(wall.b, left) },
    { face: 'right', from: sub(wall.a, left), to: sub(wall.b, left) },
  ];
}

/**
 * Snaps a face line of `wall` (parallel to it, `offset` metres along its left normal from its
 * centre line) within `reach` metres to:
 * - a face of another wall that is parallel within `PARALLEL_SIN` and overlaps `wall` along it;
 * - another wall's end that lies along `wall` between its ends, so the face line passes through it.
 *
 * Walls in `ignore` (those moving with the face) are left out. The nearest target wins, a face
 * before an end at the same distance; null when none is within reach. Shared by 2D and 3D, so the
 * reach comes in metres.
 */
export function snapFace(
  walls: Readonly<Record<Id, Wall>>,
  wall: Wall,
  offset: number,
  reach: number,
  ignore: ReadonlySet<Id> = new Set([wall.id]),
): FaceSnap | null {
  const length = distance(wall.a, wall.b);
  if (length < EPSILON) return null;
  const along = normalize(sub(wall.b, wall.a));
  const normal = leftNormal(along);
  const t = (p: Pt) => dot(sub(p, wall.a), along);
  const d = (p: Pt) => dot(sub(p, wall.a), normal);
  const candidates: FaceSnap[] = [];
  const consider = (snap: FaceSnap) => {
    if (Math.abs(snap.offset - offset) <= reach) candidates.push(snap);
  };

  for (const other of Object.values(walls)) {
    if (ignore.has(other.id) || other.id === wall.id) continue;
    const dir = normalize(sub(other.b, other.a));
    if (Math.abs(cross(dir, along)) <= PARALLEL_SIN) {
      for (const f of wallFaces(other)) {
        const [lo, hi] = [t(f.from), t(f.to)].sort((x, y) => x - y) as [number, number];
        if (Math.min(hi, length) - Math.max(lo, 0) <= EPSILON) continue;
        consider({
          offset: (d(f.from) + d(f.to)) / 2,
          target: { kind: 'face', wallId: other.id, ...f },
        });
      }
    }
    for (const end of ['a', 'b'] as const) {
      const at = other[end];
      if (t(at) < -JOINT_TOLERANCE || t(at) > length + JOINT_TOLERANCE) continue;
      consider({ offset: d(at), target: { kind: 'end', wallId: other.id, end, at } });
    }
  }
  const gap = (s: FaceSnap) => Math.abs(s.offset - offset);
  const before = (c: FaceSnap, best: FaceSnap) =>
    gap(c) < gap(best) - EPSILON ||
    (gap(c) <= gap(best) + EPSILON && c.target.kind === 'face' && best.target.kind === 'end');
  return candidates.reduce<FaceSnap | null>(
    (best, c) => (!best || before(c, best) ? c : best),
    null,
  );
}
