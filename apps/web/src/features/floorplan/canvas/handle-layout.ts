import { add, distance, dot, scale, sub, type Pt } from '@el-karta/core';
import { HANDLE_GLYPH, HANDLE_LOOK, HANDLE_SIZE, type HandleAction } from '@/ui/theme/handles';
import type { CanvasColors } from '@/ui/theme/tokens';
import { TOUCH_RADIUS } from './hit';

/** How a handle is drawn: as it is, pressed (being dragged), or faded while another is dragged. */
export type HandleState = 'idle' | 'pressed' | 'faded';

/** The colours of a handle in a state; a pressed dot or ring is filled with its outline colour. */
export function glyphColours(action: HandleAction, colors: CanvasColors, state: HandleState) {
  const look = HANDLE_LOOK[action];
  const stroke = look.stroke(colors);
  const halo = colors.canvas.halo;
  const filled = state === 'pressed' && (look.glyph === 'dot' || look.glyph === 'ring');
  return { fill: filled ? stroke : look.fill(colors), stroke, halo };
}

/**
 * A handle placed on the plan: what it does (its look, `HANDLE_LOOK`), where it is (metres) and
 * which way it points, a unit vector: where an arrow points, along a double arrow, out of the face
 * a bar lies on. Dots, rings and tabs ignore it.
 */
export interface HandleSpot {
  action: HandleAction;
  at: Pt;
  dir: Pt;
}

/**
 * The hit area of a glyph around its point, in screen pixels: a capsule, `radius` around the
 * segment `along` pixels either side of the point. `axis` says whether the segment runs along
 * `dir` (arrows) or across it (a bar lies across the normal it is dragged along).
 */
export interface GlyphHit {
  along: number;
  radius: number;
  axis: 'dir' | 'across' | 'none';
}

/**
 * Pressed by a fingertip, the canvas finds handles up to `TOUCH_RADIUS` from the touch (`hit.ts`),
 * so a capsule this wide reaches `HANDLE_SIZE.touchHit` across on touch; a mouse hits the glyph.
 */
export const MIN_HIT_RADIUS = HANDLE_SIZE.touchHit / 2 - TOUCH_RADIUS;

export function glyphHit(action: HandleAction): GlyphHit {
  const glyph = HANDLE_LOOK[action].glyph;
  const { length, width } = HANDLE_GLYPH[glyph];
  const radius = Math.max(width / 2, MIN_HIT_RADIUS);
  const along = Math.max(0, length / 2 - radius);
  const axis =
    glyph === 'arrow' || glyph === 'double-arrow' ? 'dir' : glyph === 'bar' ? 'across' : 'none';
  return { along, radius, axis };
}

/**
 * Where an arrow's point sits relative to the glyph's centre: an arrow is placed by its inner end
 * (the end nearest the item), every other glyph by its centre.
 */
export const glyphCentre = (spot: HandleSpot, pxToWorld: (px: number) => number): Pt =>
  HANDLE_LOOK[spot.action].glyph === 'arrow'
    ? add(spot.at, scale(spot.dir, pxToWorld(HANDLE_GLYPH.arrow.length / 2)))
    : spot.at;

/** A handle's hit capsule in plan metres. */
export interface HitCapsule {
  from: Pt;
  to: Pt;
  radius: number;
}

export function hitCapsule(spot: HandleSpot, pxToWorld: (px: number) => number): HitCapsule {
  const hit = glyphHit(spot.action);
  const centre = glyphCentre(spot, pxToWorld);
  const axis =
    hit.axis === 'dir'
      ? spot.dir
      : hit.axis === 'across'
        ? { x: -spot.dir.y, y: spot.dir.x }
        : { x: 0, y: 0 };
  const half = scale(axis, pxToWorld(hit.along));
  return { from: sub(centre, half), to: add(centre, half), radius: pxToWorld(hit.radius) };
}

function pointToSegment(p: Pt, a: Pt, b: Pt): number {
  const ab = sub(b, a);
  const len2 = dot(ab, ab);
  const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, dot(sub(p, a), ab) / len2));
  return distance(p, add(a, scale(ab, t)));
}

function segmentDistance(a: HitCapsule, b: HitCapsule): number {
  const cross = (o: Pt, p: Pt, q: Pt) => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
  const d1 = cross(a.from, a.to, b.from);
  const d2 = cross(a.from, a.to, b.to);
  const d3 = cross(b.from, b.to, a.from);
  const d4 = cross(b.from, b.to, a.to);
  if (d1 * d2 < 0 && d3 * d4 < 0) return 0;
  return Math.min(
    pointToSegment(a.from, b.from, b.to),
    pointToSegment(a.to, b.from, b.to),
    pointToSegment(b.from, a.from, a.to),
    pointToSegment(b.to, a.from, a.to),
  );
}

/**
 * The gap in screen pixels between two handles' hit areas on touch (each capsule grown by
 * `TOUCH_RADIUS`); negative when they overlap.
 */
export function touchGap(a: HandleSpot, b: HandleSpot, pxPerMetre: number): number {
  const toWorld = (px: number) => px / pxPerMetre;
  const ca = hitCapsule(a, toWorld);
  const cb = hitCapsule(b, toWorld);
  return (
    segmentDistance(ca, cb) * pxPerMetre -
    (glyphHit(a.action).radius + glyphHit(b.action).radius + 2 * TOUCH_RADIUS)
  );
}

/** How far a handle's touch area reaches from its axis, in pixels. */
export const touchReach = (action: HandleAction) => glyphHit(action).radius + TOUCH_RADIUS;
