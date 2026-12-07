import type { CanvasColors } from './tokens';

/**
 * One look per handle action, shared by the 2D handles (Konva) and the 3D gizmos (three.js), so
 * an action looks the same in both views (ADR 0012). Sizes are screen pixels.
 */
export type HandleAction = 'move' | 'slide' | 'resize' | 'thickness' | 'height' | 'detach';

export type HandleGlyph =
  /** One arrow pointing away from the item; a wall gets one per face (`<-|->`). */
  | 'arrow'
  /** An arrow with a head at each end, for sliding along a line (an opening along its wall). */
  | 'double-arrow'
  /** A dot in 2D, a sphere in 3D. */
  | 'dot'
  /** A flat bar lying on a face. */
  | 'bar'
  /** A small tab with an up arrow. */
  | 'tab'
  /** A dot with a gap ring. */
  | 'ring';

export interface HandleLook {
  glyph: HandleGlyph;
  fill: (c: CanvasColors) => string;
  stroke: (c: CanvasColors) => string;
}

export const HANDLE_LOOK: Readonly<Record<HandleAction, HandleLook>> = {
  move: { glyph: 'arrow', fill: (c) => c.handle.move, stroke: (c) => c.canvas.halo },
  slide: { glyph: 'double-arrow', fill: (c) => c.handle.move, stroke: (c) => c.canvas.halo },
  resize: { glyph: 'dot', fill: (c) => c.handle.resize, stroke: (c) => c.handle.outline },
  thickness: { glyph: 'bar', fill: (c) => c.handle.thickness, stroke: (c) => c.canvas.halo },
  height: { glyph: 'tab', fill: (c) => c.handle.height, stroke: (c) => c.canvas.halo },
  detach: { glyph: 'ring', fill: (c) => c.handle.resize, stroke: (c) => c.snap },
};

export const HANDLE_SIZE = {
  /** The smallest a handle is drawn. */
  minDrawn: 28,
  /** The hit area on touch, whatever the drawn size. */
  touchHit: 44,
  /** The halo drawn around every handle. */
  halo: 3,
  /** Scale while pressed or dragged. */
  pressedScale: 1.15,
  /** Opacity of the other handles while one is dragged. */
  fadedOpacity: 0.35,
} as const;

/** Which handles a selected wall shows (decision 11): one set at a time so they never overlap. */
export const WALL_HANDLE_MODES = ['move', 'thickness', 'corners'] as const;
export type WallHandleMode = (typeof WALL_HANDLE_MODES)[number];
