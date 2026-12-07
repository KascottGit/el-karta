import { dot, leftNormal, normalize, sub, wallLength, type FloorData } from '@el-karta/core';
import type { GizmoTarget, HandleName } from './handles';

/** The measurement shown next to a dragged handle: a length in metres, or a wall's thickness. */
export interface Readout {
  metres: number;
  unit: 'm' | 'cm';
}

/**
 * What a drag of `handle` has done to the target, read from the floor as it was (`before`) and as
 * the preview has it (`now`): how far a wall moved, its thickness, length or height; an opening's
 * place along its wall, width, top or sill. Null when the item is gone.
 */
export function gizmoReadout(
  before: FloorData,
  now: FloorData,
  target: GizmoTarget,
  handle: HandleName,
): Readout | null {
  if (target.collection === 'walls') {
    const was = before.walls[target.id];
    const wall = now.walls[target.id];
    if (!was || !wall) return null;
    switch (handle) {
      case 'move-left':
      case 'move-right': {
        const normal = leftNormal(normalize(sub(was.b, was.a)));
        return { metres: Math.abs(dot(sub(wall.a, was.a), normal)), unit: 'm' };
      }
      case 'face-left':
      case 'face-right':
        return { metres: wall.thickness, unit: 'cm' };
      case 'height':
        return { metres: wall.height ?? now.height, unit: 'm' };
      default:
        return { metres: wallLength(wall), unit: 'm' };
    }
  }
  const opening = now.openings[target.id];
  if (!opening) return null;
  const sill = opening.sill ?? 0;
  switch (handle) {
    case 'slide':
      return { metres: opening.offset, unit: 'm' };
    case 'top':
      return { metres: sill + opening.height, unit: 'm' };
    case 'sill':
      return { metres: sill, unit: 'm' };
    default:
      return { metres: opening.width, unit: 'm' };
  }
}
