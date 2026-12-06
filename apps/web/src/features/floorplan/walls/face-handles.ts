import { add, leftNormal, normalize, scale, sub, type Pt, type Wall } from '@el-karta/core';

/** The thickness grip: a bar lying on the face, this many pixels deep and long (M9c decision 1). */
export const GRIP_PX = { depth: 6, length: 20 } as const;
/** Between the grip and the move arrow. */
export const GAP_PX = 4;
/** The move arrow's length across the wall. */
export const ARROW_PX = 36;

export type Face = 'left' | 'right';

/** The handles outside one face of a wall, in plan metres. */
export interface FaceStack {
  face: Face;
  /** Unit vector pointing out of the wall on this face. */
  out: Pt;
  /** The face at the wall's midpoint. */
  at: Pt;
  /** The grip's corners, a closed polygon on the face. */
  grip: readonly Pt[];
  /** The move arrow's ends, the inner one first. */
  arrow: readonly [Pt, Pt];
}

/**
 * The grip and move arrow outside each face of a wall at its midpoint, sized in screen pixels so
 * they stay outside the wall and apart at any zoom; null for a wall without length.
 */
export function faceHandles(wall: Wall, pxToWorld: (px: number) => number): FaceStack[] | null {
  const along = normalize(sub(wall.b, wall.a));
  if (along.x === 0 && along.y === 0) return null;
  const mid = scale(add(wall.a, wall.b), 0.5);
  const halfGrip = scale(along, pxToWorld(GRIP_PX.length) / 2);
  return (['left', 'right'] as const).map((face) => {
    const out = face === 'left' ? leftNormal(along) : scale(leftNormal(along), -1);
    const at = add(mid, scale(out, wall.thickness / 2));
    const outer = add(at, scale(out, pxToWorld(GRIP_PX.depth)));
    const inner = add(at, scale(out, pxToWorld(GRIP_PX.depth + GAP_PX)));
    return {
      face,
      out,
      at,
      grip: [sub(at, halfGrip), add(at, halfGrip), add(outer, halfGrip), sub(outer, halfGrip)],
      arrow: [inner, add(inner, scale(out, pxToWorld(ARROW_PX)))],
    };
  });
}
