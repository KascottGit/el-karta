import type { Id, Wall } from '@el-karta/core';
import type { Face } from './face-handles';
import { snapFace, type FaceSnap } from './face-snap';
import { applyWallMove, planWallMove, type WallMovePlan } from './move-wall';

/** Edits never make a wall thinner than this. */
export const MIN_WALL_THICKNESS = 0.02;

/**
 * `face`: the opposite face stays and the centre line moves by half the change towards the dragged
 * face. `symmetric`: the centre line stays and both faces move.
 */
export type ThicknessMode = 'face' | 'symmetric';

/** +1 for the left face, which lies along the wall's left normal, −1 for the right. */
export const faceSign = (face: Face) => (face === 'left' ? 1 : -1);

/**
 * `setWallFace` with a plan found once per drag (`planWallMove`). The centre-line shift is a wall
 * move, so joined walls stay connected and their mitres follow.
 */
export function applyWallFace(
  walls: Readonly<Record<Id, Wall>>,
  plan: WallMovePlan,
  face: Face,
  thickness: number,
  mode: ThicknessMode,
): Wall[] | null {
  const next = Math.max(thickness, MIN_WALL_THICKNESS);
  const shift = mode === 'face' ? (faceSign(face) * (next - plan.wall.thickness)) / 2 : 0;
  const moved = shift === 0 ? [plan.wall] : applyWallMove(walls, plan, shift);
  return moved && moved.map((w) => (w.id === plan.wall.id ? { ...w, thickness: next } : w));
}

/**
 * The walls changed by giving `wallId` a new thickness from its `face` side (M9c decision 4),
 * clamped to `MIN_WALL_THICKNESS`; null for an unknown wall or a refused move. Openings keep their
 * offsets and rooms are left alone.
 */
export function setWallFace(
  walls: Readonly<Record<Id, Wall>>,
  wallId: Id,
  face: Face,
  thickness: number,
  mode: ThicknessMode,
): Wall[] | null {
  const plan = planWallMove(walls, wallId);
  return plan && applyWallFace(walls, plan, face, thickness, mode);
}

export interface FaceDragOptions {
  face: Face;
  mode: ThicknessMode;
  /** Snap reach in metres, or null when snapping is off (also turns off rounding). */
  reach: number | null;
}

export interface FaceDragResult {
  thickness: number;
  snap: FaceSnap | null;
  /** The changed walls, or null if the change is refused. */
  walls: Wall[] | null;
}

/**
 * Where a face drag lands: the dragged face put `offset` metres along the wall's left normal from
 * its original centre line, snapped to other walls' faces and ends (`snapFace`, ignoring the walls
 * that move with it). While snapping, a face that caught no target rounds the thickness to whole
 * centimetres. Shared by the 2D grips and the 3D plates.
 */
export function dragWallFace(
  walls: Readonly<Record<Id, Wall>>,
  plan: WallMovePlan,
  offset: number,
  { face, mode, reach }: FaceDragOptions,
): FaceDragResult {
  // Joined walls stay put in symmetric mode, so their faces and ends are targets then.
  const ignore = mode === 'face' ? plan.moving : new Set([plan.wall.id]);
  const thicknessAt = (o: number) => {
    const at = faceSign(face) * o;
    return mode === 'face' ? at + plan.wall.thickness / 2 : 2 * at;
  };
  const found = reach === null ? null : snapFace(walls, plan.wall, offset, reach, ignore);
  // A target the face can't reach without going below the minimum is no target.
  const snap = found && thicknessAt(found.offset) >= MIN_WALL_THICKNESS ? found : null;
  const raw = thicknessAt(snap?.offset ?? offset);
  const rounded = reach !== null && !snap ? Math.round(raw * 100) / 100 : raw;
  const thickness = Math.max(rounded, MIN_WALL_THICKNESS);
  return { thickness, snap, walls: applyWallFace(walls, plan, face, thickness, mode) };
}
