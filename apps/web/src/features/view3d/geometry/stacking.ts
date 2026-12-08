import {
  fromBuilding,
  IDENTITY_FRAME,
  toBuilding,
  type FloorData,
  type FloorFrame,
  type Id,
  type Vec3,
} from '@el-karta/core';

export interface StackedFloor {
  id: Id;
  data: Pick<FloorData, 'elevation' | 'height'>;
}

/**
 * The z at which each visible floor is drawn. Floors sit at their `elevation`; exploded, each one
 * is also raised by the heights of the visible floors below it, which leaves a gap of one floor
 * height between them.
 */
export function floorBases(visible: readonly StackedFloor[], exploded: boolean): Map<Id, number> {
  const bases = new Map<Id, number>();
  let gap = 0;
  for (const floor of [...visible].sort((p, q) => p.data.elevation - q.data.elevation)) {
    bases.set(floor.id, floor.data.elevation + gap);
    if (exploded) gap += floor.data.height;
  }
  return bases;
}

/**
 * Where a floor is drawn: its `placement` in the building (ADR 0013) and the z its surface is drawn
 * at (`floorBases`). It maps the floor's local plan coordinates to the scene's, which are building
 * plan coordinates with z up from building z = 0.
 */
export interface DrawnFrame {
  placement: FloorFrame;
  base: number;
}

export const drawnFrame = (placement: FloorFrame | undefined, base: number): DrawnFrame => ({
  placement: placement ?? IDENTITY_FRAME,
  base,
});

/** A floor-local plan point where the scene draws it. */
export const toDrawn = (frame: DrawnFrame, p: Vec3): Vec3 => ({
  ...toBuilding(frame.placement, p),
  z: p.z + frame.base,
});

/** A scene point in the floor's local plan coordinates. */
export const fromDrawn = (frame: DrawnFrame, p: Vec3): Vec3 => ({
  ...fromBuilding(frame.placement, p),
  z: p.z - frame.base,
});

const turnOnly = (frame: DrawnFrame): FloorFrame => ({
  offset: { x: 0, y: 0 },
  rotation: frame.placement.rotation,
});

/** A floor-local plan direction in scene coordinates. */
export const directionToDrawn = (frame: DrawnFrame, d: Vec3): Vec3 => ({
  ...toBuilding(turnOnly(frame), d),
  z: d.z,
});

/** A scene direction in the floor's local plan coordinates. */
export const directionFromDrawn = (frame: DrawnFrame, d: Vec3): Vec3 => ({
  ...fromBuilding(turnOnly(frame), d),
  z: d.z,
});
