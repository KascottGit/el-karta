export const SHEET_SNAPS = ['peek', 'half', 'full'] as const;
export type SheetSnap = (typeof SHEET_SNAPS)[number];

/** Height of the sheet at `peek`: the grab handle and one header row (title and actions). */
export const PEEK_PX = 96;
/**
 * Room left above the sheet at `full`: the floating undo and redo buttons at the top of the canvas
 * (8 + 44 + 8 + 44 px) stay uncovered, and so does a strip of the plan.
 */
export const FULL_GAP_PX = 112;
/** A release faster than this (px/ms) goes one snap in the throw's direction. */
const FLING_SPEED = 0.5;

export function snapHeights(containerPx: number): Record<SheetSnap, number> {
  const full = Math.max(PEEK_PX, containerPx - FULL_GAP_PX);
  return { peek: PEEK_PX, half: Math.min(full, Math.max(PEEK_PX, containerPx / 2)), full };
}

/**
 * Where a released sheet settles: one snap further in the throw's direction after a fling,
 * otherwise the nearest. `velocity` is px/ms, positive when growing.
 */
export function settle(heightPx: number, velocity: number, containerPx: number): SheetSnap {
  const heights = snapHeights(containerPx);
  if (Math.abs(velocity) >= FLING_SPEED) {
    const ordered = SHEET_SNAPS.filter((s) =>
      velocity > 0 ? heights[s] > heightPx : heights[s] < heightPx,
    );
    const next = velocity > 0 ? ordered[0] : ordered[ordered.length - 1];
    if (next) return next;
  }
  let best: SheetSnap = 'peek';
  for (const s of SHEET_SNAPS) {
    if (Math.abs(heights[s] - heightPx) < Math.abs(heights[best] - heightPx)) best = s;
  }
  return best;
}

export const nextSnap = (s: SheetSnap): SheetSnap =>
  SHEET_SNAPS[(SHEET_SNAPS.indexOf(s) + 1) % SHEET_SNAPS.length] ?? 'peek';
