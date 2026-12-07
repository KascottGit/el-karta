import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  MeshBasicMaterial,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
} from 'three';
import { glyphColours, type HandleState } from '@/features/floorplan/canvas/handle-layout';
import {
  HANDLE_GLYPH,
  HANDLE_LOOK,
  HANDLE_SIZE,
  type HandleAction,
  type HandleGlyph,
} from '@/ui/theme/handles';
import { canvasColorsFor, type CanvasColors } from '@/ui/theme/tokens';

/**
 * What colour a part of a glyph is drawn in: the halo behind it, its fill, its outline where its
 * look has one, or a mark on top in the halo colour (the tab's up arrow).
 */
export type GlyphRole = 'halo' | 'stroke' | 'fill' | 'mark';

/** One mesh of a glyph, in units of the glyph's length on screen (`HANDLE_GLYPH`). */
export interface GlyphPart {
  geometry: BufferGeometry;
  role: GlyphRole;
  /** Drawn in this order within the handle; nothing is depth-tested, so later parts cover earlier ones. */
  order: number;
  y?: number;
  flip?: boolean;
}

const ORDER: Readonly<Record<GlyphRole, number>> = { halo: 0, stroke: 1, fill: 2, mark: 3 };
const ARROW_HEAD = 13;
const SHAFT = 3.5;
const OUTLINE = 2.5;

function arrowParts(length: number, width: number, double: boolean): GlyphPart[] {
  const head = ARROW_HEAD / length;
  const headR = width / 2 / length;
  const shaftR = SHAFT / length;
  const h = HANDLE_SIZE.halo / length;
  // An arrow runs from 0 to 1 along +y; a double arrow from -0.5 to 0.5.
  const [from, to] = double ? [-0.5, 0.5] : [0, 1];
  const shaftFrom = double ? from + head : from;
  const shaft = (r: number, grow: number) =>
    new CylinderGeometry(r, r, to - head - shaftFrom + 2 * grow, 12);
  const cone = (r: number, grow: number) => new ConeGeometry(r, head + 2 * grow, 16);
  const shaftY = (to - head + shaftFrom) / 2;
  const parts: GlyphPart[] = [
    { geometry: shaft(shaftR + h, h), role: 'halo', order: 0, y: shaftY },
    { geometry: cone(headR + 1.6 * h, 1.2 * h), role: 'halo', order: 0, y: to - head / 2 },
    { geometry: shaft(shaftR, 0), role: 'fill', order: 2, y: shaftY },
    { geometry: cone(headR, 0), role: 'fill', order: 2, y: to - head / 2 },
  ];
  if (double)
    parts.push(
      {
        geometry: cone(headR + 1.6 * h, 1.2 * h),
        role: 'halo',
        order: 0,
        y: from + head / 2,
        flip: true,
      },
      { geometry: cone(headR, 0), role: 'fill', order: 2, y: from + head / 2, flip: true },
    );
  return parts;
}

function build(glyph: HandleGlyph): GlyphPart[] {
  const { length, width } = HANDLE_GLYPH[glyph];
  const h = HANDLE_SIZE.halo / length;
  const part = (geometry: BufferGeometry, role: GlyphRole, y = 0): GlyphPart => ({
    geometry,
    role,
    order: ORDER[role],
    y,
  });
  switch (glyph) {
    case 'arrow':
    case 'double-arrow':
      return arrowParts(length, width, glyph === 'double-arrow');
    case 'dot': {
      const o = OUTLINE / length;
      return [
        part(new SphereGeometry(0.5 + o + h, 20, 14), 'halo'),
        part(new SphereGeometry(0.5 + o, 20, 14), 'stroke'),
        part(new SphereGeometry(0.5, 20, 14), 'fill'),
      ];
    }
    case 'ring': {
      const o = OUTLINE / length;
      return [
        part(new SphereGeometry(0.5 + h, 20, 14), 'halo'),
        part(new SphereGeometry(0.5, 20, 14), 'fill'),
        { geometry: new TorusGeometry(0.5 - o / 2, o / 1.6, 8, 32), role: 'stroke', order: 3 },
        { geometry: new SphereGeometry(0.5 / 2.2, 16, 10), role: 'stroke', order: 3 },
      ];
    }
    case 'bar': {
      // Lies along x on the face, `width` deep along +y (out of the face), as tall as long.
      const d = width / length;
      return [
        part(new BoxGeometry(1 + 2 * h, d + 2 * h, 0.6 + 2 * h), 'halo'),
        part(new BoxGeometry(1, d, 0.6), 'fill'),
      ];
    }
    case 'tab': {
      const w = width / length;
      return [
        part(new BoxGeometry(w + 2 * h, 1 + 2 * h, w + 2 * h), 'halo'),
        part(new BoxGeometry(w, 1, w), 'fill'),
        part(new ConeGeometry(0.28, 0.4, 12), 'mark', 0.05),
      ];
    }
  }
}

const parts = new Map<HandleGlyph, readonly GlyphPart[]>();

/** A glyph's meshes, built once and shared by every handle; never disposed. */
export function glyphParts(glyph: HandleGlyph): readonly GlyphPart[] {
  let built = parts.get(glyph);
  if (!built) {
    built = build(glyph);
    parts.set(glyph, built);
  }
  return built;
}

const materials = new Map<string, MeshBasicMaterial>();
let painted: CanvasColors = canvasColorsFor('light');

function colourOf(action: HandleAction, role: GlyphRole, state: HandleState, c: CanvasColors) {
  const colours = glyphColours(action, c, state);
  return role === 'halo' || role === 'mark' ? colours.halo : colours[role];
}

/**
 * The material of one role of a handle's glyph in a state: drawn over everything (no depth test),
 * so a handle inside a wall or behind another can still be seen and grabbed, and faded while
 * another handle is dragged. Shared, and repainted in place on a theme change.
 */
export function handleMaterial(
  action: HandleAction,
  role: GlyphRole,
  state: HandleState,
): MeshBasicMaterial {
  const key = `${action}:${role}:${state}`;
  let material = materials.get(key);
  if (!material) {
    material = new MeshBasicMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      opacity: state === 'faded' ? HANDLE_SIZE.fadedOpacity : 1,
    });
    material.color.set(colourOf(action, role, state, painted));
    material.userData['handle'] = { action, role, state };
    materials.set(key, material);
  }
  return material;
}

/** Recolours every handle material for a theme. */
export function paintHandleMaterials(c: CanvasColors) {
  painted = c;
  for (const m of materials.values()) {
    const { action, role, state } = m.userData['handle'] as {
      action: HandleAction;
      role: GlyphRole;
      state: HandleState;
    };
    m.color.set(colourOf(action, role, state, c));
  }
}

/** A handle's glyph. */
export const glyphOf = (action: HandleAction) => HANDLE_LOOK[action].glyph;
