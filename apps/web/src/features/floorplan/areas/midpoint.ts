import type { Pt } from '@el-karta/core';
import { touchGap, type HandleSpot } from '../canvas/handle-layout';

/** A dot handle on an area: on a corner, or in the middle of an edge to insert a corner. */
export const areaDot = (at: Pt): HandleSpot => ({ action: 'resize', at, dir: { x: 1, y: 0 } });

/**
 * Whether the edge from `a` to `b` shows its midpoint handle at `pxPerMetre`: only when the
 * midpoint's touch area stays clear of both corner dots' touch areas, so no press lands on two.
 */
export function showsMidpoint(a: Pt, b: Pt, pxPerMetre: number): boolean {
  const mid = areaDot({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  return touchGap(mid, areaDot(a), pxPerMetre) >= 0 && touchGap(mid, areaDot(b), pxPerMetre) >= 0;
}
