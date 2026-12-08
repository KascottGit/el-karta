import {
  combine,
  distance,
  normalizeDegrees,
  rescaleFloor,
  setFloorElevation,
  setFloorFrame,
  toBuilding,
  type Edit,
  type FloorData,
  type Id,
  type Pt,
} from '@el-karta/core';
import { alignmentFrom, type AlignPicks, type Alignment } from './align-store';

export interface AlignChoice {
  /** Grow this floor by the pairs' `scaleRatio` about the fit's pivot first, so they meet exactly. */
  rescale: boolean;
  /** The new elevation, or null to keep it. */
  elevation: number | null;
}

/**
 * One edit for the whole alignment: this floor's new placement, the optional rescale and the new
 * elevation, so one undo restores them all. Null when the picks give no alignment.
 */
export function alignEdit(
  floorId: Id,
  floor: FloorData,
  picks: AlignPicks,
  choice: AlignChoice,
): Edit | null {
  const alignment = alignmentFrom(floor.placement, picks);
  if (!alignment) return null;
  const edits: Edit[] = [];
  // Growing this floor's picks about their midpoint changes neither their direction nor their
  // midpoint, so the fit stays the same, and now the pairs meet exactly.
  if (choice.rescale) edits.push(rescaleFloor(floorId, alignment.scaleRatio, alignment.pivot));
  edits.push(setFloorFrame(floorId, alignment.frame));
  if (choice.elevation !== null && choice.elevation !== floor.elevation)
    edits.push(setFloorElevation(floorId, choice.elevation));
  return combine(...edits);
}

export interface AlignmentChange {
  /** How far the floor turns, in degrees (clockwise on screen). */
  rotation: number;
  /** How far the midpoint of this floor's picks moves, in metres. */
  shift: number;
  /** The distance between the two picks on this floor, and between the two on the reference. */
  here: number;
  there: number;
}

/** What applying `alignment` would do, for the panel. */
export function alignmentChange(
  floor: FloorData,
  picks: AlignPicks,
  alignment: Alignment,
): AlignmentChange {
  const [here1, there1, here2, there2] = picks as [Pt, Pt, Pt, Pt];
  const { pivot } = alignment;
  return {
    rotation: normalizeDegrees(alignment.frame.rotation - (floor.placement?.rotation ?? 0)),
    shift: distance(toBuilding(alignment.frame, pivot), toBuilding(floor.placement, pivot)),
    here: distance(here1, here2),
    there: distance(there1, there2),
  };
}
