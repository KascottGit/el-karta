import {
  add,
  distance,
  leftNormal,
  normalize,
  scale,
  sub,
  type Pt,
  type Wall,
} from '@el-karta/core';
import { HANDLE_GLYPH, HANDLE_SIZE, type WallHandleMode } from '@/ui/theme/handles';
import { touchReach, type HandleSpot } from '../canvas/handle-layout';
import type { WallEnd } from './wall-outline';

/** Between a face and the inner end of its move arrow, in screen pixels. */
export const FACE_GAP_PX = 6;

export type Face = 'left' | 'right';

/** The handles outside one face of a wall at its midpoint, in plan metres. */
export interface FaceStack {
  face: Face;
  /** Unit vector pointing out of the wall on this face. */
  out: Pt;
  /** The face at the wall's midpoint. */
  at: Pt;
  /** The middle of the thickness bar, which lies along the face. */
  bar: Pt;
  /** The move arrow's ends, the inner one first; it points out along `out`. */
  arrow: readonly [Pt, Pt];
}

/**
 * Pixels from the wall's centre line (or, for corners, its midpoint along it) to a handle, so that
 * a thin or short wall on screen pushes its handles apart until their touch areas no longer meet.
 */
const spread = (px: number, action: Parameters<typeof touchReach>[0]) =>
  Math.max(px, touchReach(action) + 1);

/**
 * The thickness bar and the move arrow outside each face of a wall at its midpoint, sized in
 * screen pixels so they stay outside the wall at any zoom. Only one of them shows at a time (the
 * wall's handle mode), so they may lie on top of each other. Null for a wall without length.
 */
export function faceHandles(wall: Wall, pxToWorld: (px: number) => number): FaceStack[] | null {
  const along = normalize(sub(wall.b, wall.a));
  if (along.x === 0 && along.y === 0) return null;
  const mid = scale(add(wall.a, wall.b), 0.5);
  const halfPx = wall.thickness / 2 / pxToWorld(1);
  const arrowAt = pxToWorld(spread(halfPx + FACE_GAP_PX, 'move'));
  const barAt = pxToWorld(spread(halfPx + HANDLE_GLYPH.bar.width / 2, 'thickness'));
  const arrowLength = pxToWorld(HANDLE_GLYPH.arrow.length);
  return (['left', 'right'] as const).map((face) => {
    const out = face === 'left' ? leftNormal(along) : scale(leftNormal(along), -1);
    const inner = add(mid, scale(out, arrowAt));
    return {
      face,
      out,
      at: add(mid, scale(out, wall.thickness / 2)),
      bar: add(mid, scale(out, barAt)),
      arrow: [inner, add(inner, scale(out, arrowLength))],
    };
  });
}

/**
 * Where the corner handles of a single selected wall go: at its ends, pushed out along the wall
 * when it is too short on screen for their touch areas to stay apart.
 */
export function cornerSpots(
  wall: Wall,
  pxToWorld: (px: number) => number,
): { end: WallEnd; at: Pt }[] {
  const along = normalize(sub(wall.b, wall.a));
  if (along.x === 0 && along.y === 0) return [];
  const mid = scale(add(wall.a, wall.b), 0.5);
  const half = Math.max(distance(wall.a, wall.b) / 2, pxToWorld(spread(0, 'resize')));
  return [
    { end: 'a', at: sub(mid, scale(along, half)) },
    { end: 'b', at: add(mid, scale(along, half)) },
  ];
}

/**
 * How near a wall end, in screen pixels, a press on the wall's body takes that end instead of
 * moving the wall: as far as a corner dot is drawn, halo included.
 */
export const END_GRAB_PX = HANDLE_GLYPH.dot.length / 2 + HANDLE_SIZE.halo;

/** The end of `wall` within `END_GRAB_PX` of `p`, the nearer one if both are, or null. */
export function endNear(wall: Wall, p: Pt, pxToWorld: (px: number) => number): WallEnd | null {
  const da = distance(p, wall.a);
  const db = distance(p, wall.b);
  const end = da <= db ? 'a' : 'b';
  return Math.min(da, db) <= pxToWorld(END_GRAB_PX) ? end : null;
}

/** A handle of a single selected wall: what it drags and how it is drawn. */
export type WallHandle =
  | { kind: 'move'; face: Face; spot: HandleSpot }
  | { kind: 'thickness'; face: Face; spot: HandleSpot }
  | { kind: 'corner'; end: WallEnd; spot: HandleSpot };

/**
 * The handles a single selected wall shows in `mode` (decision 11): the move arrows, the
 * thickness bars or the corner dots (rings while "Lossa hörn" is on).
 */
export function wallHandles(
  wall: Wall,
  mode: WallHandleMode,
  pxToWorld: (px: number) => number,
  detach = false,
): WallHandle[] {
  if (mode === 'corners') {
    const along = normalize(sub(wall.b, wall.a));
    return cornerSpots(wall, pxToWorld).map(({ end, at }) => ({
      kind: 'corner',
      end,
      spot: {
        action: detach ? 'detach' : 'resize',
        at,
        dir: end === 'a' ? scale(along, -1) : along,
      },
    }));
  }
  return (faceHandles(wall, pxToWorld) ?? []).map((s) =>
    mode === 'move'
      ? { kind: 'move', face: s.face, spot: { action: 'move', at: s.arrow[0], dir: s.out } }
      : { kind: 'thickness', face: s.face, spot: { action: 'thickness', at: s.bar, dir: s.out } },
  );
}
