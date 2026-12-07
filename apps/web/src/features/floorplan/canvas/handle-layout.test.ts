import { describe, expect, it } from 'vitest';
import { HANDLE_GLYPH, HANDLE_LOOK, HANDLE_SIZE, type HandleAction } from '@/ui/theme/handles';
import { canvasColorsFor } from '@/ui/theme/tokens';
import {
  glyphColours,
  glyphHit,
  hitCapsule,
  touchGap,
  touchReach,
  type HandleSpot,
} from './handle-layout';
import { TOUCH_RADIUS } from './hit';

const ACTIONS = Object.keys(HANDLE_LOOK) as HandleAction[];
const spot = (action: HandleAction, x = 0, y = 0, dir = { x: 1, y: 0 }): HandleSpot => ({
  action,
  at: { x, y },
  dir,
});

describe('the handle spec', () => {
  it.each(ACTIONS)('draws %s at least the minimum size, halo included', (action) => {
    const { length } = HANDLE_GLYPH[HANDLE_LOOK[action].glyph];
    expect(length + 2 * HANDLE_SIZE.halo).toBeGreaterThanOrEqual(HANDLE_SIZE.minDrawn);
  });

  it.each(ACTIONS)('gives %s a touch area at least the touch size across', (action) => {
    expect(2 * touchReach(action)).toBeGreaterThanOrEqual(HANDLE_SIZE.touchHit);
    // A mouse hits at least the glyph's width.
    const { width } = HANDLE_GLYPH[HANDLE_LOOK[action].glyph];
    expect(glyphHit(action).radius).toBeGreaterThanOrEqual(width / 2);
  });

  it('fills a pressed dot with its outline colour and keeps other looks', () => {
    const c = canvasColorsFor('light');
    expect(glyphColours('resize', c, 'idle').fill).toBe(c.handle.resize);
    expect(glyphColours('resize', c, 'pressed').fill).toBe(c.handle.outline);
    expect(glyphColours('move', c, 'pressed').fill).toBe(c.handle.move);
    expect(glyphColours('thickness', c, 'faded')).toEqual({
      fill: c.handle.thickness,
      stroke: c.canvas.halo,
      halo: c.canvas.halo,
    });
  });
});

describe('hitCapsule', () => {
  const toWorld = (px: number) => px / 100;

  it('covers an arrow from its point to its tip, along where it points', () => {
    const c = hitCapsule(spot('move', 1, 1, { x: 0, y: -1 }), toWorld);
    const { radius } = glyphHit('move');
    expect(c.radius).toBeCloseTo(toWorld(radius));
    expect(c.from.y + c.radius).toBeCloseTo(1);
    expect(c.to.y - c.radius).toBeCloseTo(1 - toWorld(HANDLE_GLYPH.arrow.length));
    expect(c.from.x).toBe(1);
  });

  it('lays a bar along the face, across its direction', () => {
    const c = hitCapsule(spot('thickness', 0, 0, { x: 0, y: 1 }), toWorld);
    expect(c.from.y).toBeCloseTo(0);
    expect(Math.abs(c.to.x - c.from.x)).toBeCloseTo(toWorld(2 * glyphHit('thickness').along));
  });

  it('is a circle around a dot', () => {
    const c = hitCapsule(spot('resize', 2, 3), toWorld);
    expect(c.from).toEqual(c.to);
    expect(c.from).toEqual({ x: 2, y: 3 });
  });
});

describe('touchGap', () => {
  it('is the pixels between two touch areas, negative when they overlap', () => {
    // Two dots 100 px apart at 100 px/m.
    const reach = glyphHit('resize').radius + TOUCH_RADIUS;
    expect(touchGap(spot('resize', 0), spot('resize', 1), 100)).toBeCloseTo(100 - 2 * reach);
    expect(touchGap(spot('resize', 0), spot('resize', 0.2), 100)).toBeLessThan(0);
  });

  it('measures from an arrow’s shaft, not only its point', () => {
    const arrow = spot('move', 0, 0, { x: 1, y: 0 });
    const beside = spot('resize', 0.15, 0.5);
    expect(touchGap(arrow, beside, 100)).toBeCloseTo(
      50 - touchReach('move') - touchReach('resize'),
    );
  });
});
