import {
  add,
  EPSILON,
  leftNormal,
  normalize,
  scale,
  sub,
  wallLength,
  type FloorData,
  type Id,
  type Pt,
  type Vec3,
} from '@el-karta/core';
import type { PointerKind } from '@/features/floorplan/canvas/gestures';
import { glyphHit, touchReach } from '@/features/floorplan/canvas/handle-layout';
import { TOUCH_RADIUS } from '@/features/floorplan/canvas/hit';
import type { SelectionItem } from '@/features/floorplan/canvas/selection';
import { FACE_GAP_PX } from '@/features/floorplan/walls/face-handles';
import {
  HANDLE_GLYPH,
  HANDLE_LOOK,
  type HandleAction,
  WALL_HANDLE_MODES,
  type WallHandleMode,
} from '@/ui/theme/handles';
import { openingHole } from '../geometry/wall-frame';
import type { HandleName } from './handle-names';
import { distanceToSegment } from './ray';

export type { HandleName };

/** A gizmo edits one selected wall or opening. */
export interface GizmoTarget {
  collection: 'walls' | 'openings';
  id: Id;
}

/**
 * How a handle follows the pointer: along an axis through it (`dir` a unit vector in plan
 * coordinates), or in the horizontal plane through it.
 */
export type Constraint = { kind: 'axis'; dir: Vec3 } | { kind: 'level' };

export interface GizmoHandle {
  name: HandleName;
  /** Floor-local plan coordinates, z from the floor's surface. */
  at: Vec3;
  constraint: Constraint;
  /**
   * What it does, which gives its look (`HANDLE_LOOK`): an arrow (`move`) starts at its point and
   * points along its axis, a bar (`thickness`) lies across its axis on a face, the rest are
   * centred on their point.
   */
  action: HandleAction;
  /**
   * Drawn this many screen pixels from `at` along `dir` (a unit vector in plan coordinates along
   * an axis constraint), recomputed per frame like the size, so it stays outside a wall at any
   * distance (M9c decision 2). Picking uses the drawn position.
   */
  outset?: { dir: Vec3; px: number };
  /**
   * Drawn at least `px` screen pixels from `from` along `dir` (a unit vector in plan coordinates
   * from `from` towards `at`), so the handles of an opening small on screen stay apart, as in 2D.
   */
  spread?: { from: Vec3; dir: Vec3; px: number };
}

/** A handle's size on screen in CSS pixels, whatever the distance: its glyph's length. */
export const handlePx = (action: HandleAction) => HANDLE_GLYPH[HANDLE_LOOK[action].glyph].length;

/** A bar's direction along the face it lies on, for a bar constrained to the face's normal. */
export const plateSpan = (normal: Vec3): Vec3 => ({ x: -normal.y, y: normal.x, z: 0 });

/**
 * How far beyond a handle's glyph a press still grabs it, in CSS pixels: a fingertip reaches as
 * far as in 2D (`TOUCH_RADIUS`), so the touch area is at least `HANDLE_SIZE.touchHit` across.
 */
export const GRAB_PX: Readonly<Record<PointerKind, number>> = {
  mouse: 0,
  pen: 2,
  touch: TOUCH_RADIUS,
};

/** Which of a wall's handles each mode shows (decision 11); the height tab goes with Flytta. */
const WALL_MODE_HANDLES: Readonly<Record<WallHandleMode, readonly HandleName[]>> = {
  move: ['move-left', 'move-right', 'height'],
  thickness: ['face-left', 'face-right'],
  corners: ['corner-a', 'corner-b'],
};

/** How a wall's gizmo is shown: its handle mode, and whether corners detach ("Lossa hörn"). */
export interface WallGizmoOptions {
  mode: WallHandleMode;
  detach: boolean;
}

/** Without options a wall's gizmo lists every mode's handles (`gizmoHandles`), corners joined. */
const DEFAULT_GIZMO_OPTIONS: WallGizmoOptions = { mode: 'move', detach: false };

const UP: Vec3 = { x: 0, y: 0, z: 1 };
const DOWN: Vec3 = { x: 0, y: 0, z: -1 };
const flat = (p: Pt, z: number): Vec3 => ({ x: p.x, y: p.y, z });

/** The single wall or opening a gizmo is shown for, or null for any other selection. */
export function gizmoTarget(selection: readonly SelectionItem[]): GizmoTarget | null {
  const [only] = selection;
  if (selection.length !== 1 || !only) return null;
  return only.collection === 'walls' || only.collection === 'openings'
    ? { collection: only.collection, id: only.id }
    : null;
}

/**
 * How close to an opening's centre its edge dots and height tabs are drawn at the least, in
 * screen pixels: far enough that their touch areas stay clear of the slide arrow's (as in 2D).
 */
const EDGE_SPREAD_PX = glyphHit('slide').along + touchReach('slide') + touchReach('resize') + 1;
const TAB_SPREAD_PX = touchReach('slide') + touchReach('height') + 1;
/**
 * The same for a wall, from the middle of the wall, as `faceHandles` and `cornerSpots` lay out
 * the 2D handles: the inner end of a move arrow, the middle of a thickness bar (each before its
 * outset), a corner along the wall, and the height tab clear of the move arrows.
 */
const ARROW_SPREAD_PX = touchReach('move') + 1 - FACE_GAP_PX;
const BAR_OUTSET_PX = HANDLE_GLYPH.bar.width / 2;
const BAR_SPREAD_PX = touchReach('thickness') + 1 - BAR_OUTSET_PX;
const CORNER_SPREAD_PX = touchReach('resize') + 1;
const HEIGHT_SPREAD_PX =
  touchReach('move') +
  1 +
  HANDLE_GLYPH.arrow.length / 2 +
  glyphHit('move').along +
  touchReach('move') +
  touchReach('height') +
  1;

function wallHandles(data: FloorData, id: Id, { mode, detach }: WallGizmoOptions): GizmoHandle[] {
  const wall = data.walls[id];
  if (!wall || wallLength(wall) < EPSILON) return [];
  const height = wall.height ?? data.height;
  const dir = normalize(sub(wall.b, wall.a));
  const normal = leftNormal(dir);
  const mid = scale(add(wall.a, wall.b), 0.5);
  const across: Constraint = { kind: 'axis', dir: flat(normal, 0) };
  const left = flat(add(mid, scale(normal, wall.thickness / 2)), height / 2);
  const right = flat(sub(mid, scale(normal, wall.thickness / 2)), height / 2);
  const outLeft = flat(normal, 0);
  const outRight = flat(sub({ x: 0, y: 0 }, normal), 0);
  const centre = flat(mid, height / 2);
  const top = flat(mid, height);
  const corner = detach ? 'detach' : 'resize';
  const all: GizmoHandle[] = [
    {
      name: 'move-left',
      at: left,
      constraint: across,
      action: 'move',
      outset: { dir: outLeft, px: FACE_GAP_PX },
      spread: { from: centre, dir: outLeft, px: ARROW_SPREAD_PX },
    },
    {
      name: 'move-right',
      at: right,
      constraint: across,
      action: 'move',
      outset: { dir: outRight, px: FACE_GAP_PX },
      spread: { from: centre, dir: outRight, px: ARROW_SPREAD_PX },
    },
    {
      name: 'face-left',
      at: left,
      constraint: across,
      action: 'thickness',
      outset: { dir: outLeft, px: BAR_OUTSET_PX },
      spread: { from: centre, dir: outLeft, px: BAR_SPREAD_PX },
    },
    {
      name: 'face-right',
      at: right,
      constraint: across,
      action: 'thickness',
      outset: { dir: outRight, px: BAR_OUTSET_PX },
      spread: { from: centre, dir: outRight, px: BAR_SPREAD_PX },
    },
    {
      name: 'corner-a',
      at: flat(wall.a, height),
      constraint: { kind: 'level' },
      action: corner,
      spread: { from: top, dir: flat(scale(dir, -1), 0), px: CORNER_SPREAD_PX },
    },
    {
      name: 'corner-b',
      at: flat(wall.b, height),
      constraint: { kind: 'level' },
      action: corner,
      spread: { from: top, dir: flat(dir, 0), px: CORNER_SPREAD_PX },
    },
    {
      name: 'height',
      at: top,
      constraint: { kind: 'axis', dir: UP },
      action: 'height',
      spread: { from: centre, dir: UP, px: HEIGHT_SPREAD_PX },
    },
  ];
  const shown = new Set(WALL_MODE_HANDLES[mode]);
  return all.filter((h) => shown.has(h.name));
}

function openingHandles(data: FloorData, id: Id): GizmoHandle[] {
  const opening = data.openings[id];
  const wall = opening && data.walls[opening.wallId];
  if (!opening || !wall) return [];
  const length = wallLength(wall);
  const hole = length < EPSILON ? null : openingHole(opening, length, wall.height ?? data.height);
  if (!hole) return [];
  const dir = normalize(sub(wall.b, wall.a));
  const along = (t: number) => add(wall.a, scale(dir, t));
  const centre = along((hole.start + hole.end) / 2);
  const middle = (hole.bottom + hole.top) / 2;
  const slide: Constraint = { kind: 'axis', dir: flat(dir, 0) };
  const vertical: Constraint = { kind: 'axis', dir: UP };
  const mid = flat(centre, middle);
  const spread = (to: Vec3, px: number) => ({ from: mid, dir: to, px });
  const back = flat(scale(dir, -1), 0);
  const handles: GizmoHandle[] = [
    { name: 'slide', at: mid, constraint: slide, action: 'slide' },
    {
      name: 'start',
      at: flat(along(hole.start), middle),
      constraint: slide,
      action: 'resize',
      spread: spread(back, EDGE_SPREAD_PX),
    },
    {
      name: 'end',
      at: flat(along(hole.end), middle),
      constraint: slide,
      action: 'resize',
      spread: spread(flat(dir, 0), EDGE_SPREAD_PX),
    },
    {
      name: 'top',
      at: flat(centre, hole.top),
      constraint: vertical,
      action: 'height',
      spread: spread(UP, TAB_SPREAD_PX),
    },
  ];
  if (opening.kind === 'window')
    handles.push({
      name: 'sill',
      at: flat(centre, hole.bottom),
      constraint: vertical,
      action: 'height',
      spread: spread(DOWN, TAB_SPREAD_PX),
    });
  return handles;
}

/**
 * The handles of the target's gizmo on `data`, or none when the item is missing or has no size; a
 * wall shows those of its handle mode (all of them without `wall`).
 */
export const gizmoHandles = (
  data: FloorData,
  target: GizmoTarget,
  wall?: WallGizmoOptions,
): GizmoHandle[] =>
  target.collection === 'walls'
    ? wall
      ? wallHandles(data, target.id, wall)
      : WALL_HANDLE_MODES.flatMap((mode) =>
          wallHandles(data, target.id, { ...DEFAULT_GIZMO_OPTIONS, mode }),
        )
    : openingHandles(data, target.id);

/**
 * A handle as drawn on screen, in CSS pixels: its glyph's centre, and the capsule a press grabs
 * it in, `radius` around the segment from `from` to `to` (an arrow's shaft, a bar's length along
 * its face, or just the centre).
 */
export interface ScreenHandle {
  name: HandleName;
  action: HandleAction;
  at: Pt;
  from: Pt;
  to: Pt;
  radius: number;
}

/** Arrows count as this much farther away than they are, so a dot on one wins (see `handleNear`). */
const ARROW_PENALTY = HANDLE_GLYPH.dot.width / 2;

/**
 * The handle nearest `p` on screen whose capsule `p` is within `reach` pixels of, or null. An
 * arrow counts as half a dot farther away than it is: an opening's edge handles sit on its slide
 * arrow's shaft when the opening is narrow on screen, and a press there must not grab the arrow.
 */
export function handleNear(
  handles: readonly ScreenHandle[],
  p: Pt,
  reach: number,
): HandleName | null {
  let best: HandleName | null = null;
  let bestScore = Infinity;
  for (const h of handles) {
    const d = distanceToSegment(p, h.from, h.to) - h.radius;
    const glyph = HANDLE_LOOK[h.action].glyph;
    const score = glyph === 'arrow' || glyph === 'double-arrow' ? d + ARROW_PENALTY : d;
    if (d <= reach && score < bestScore) {
      best = h.name;
      bestScore = score;
    }
  }
  return best;
}
