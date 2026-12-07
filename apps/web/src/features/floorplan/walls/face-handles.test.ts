import { distance, dot, sub } from '@el-karta/core';
import { describe, expect, it } from 'vitest';
import { HANDLE_GLYPH, WALL_HANDLE_MODES } from '@/ui/theme/handles';
import { touchGap } from '../canvas/handle-layout';
import { DEFAULT_SCALE } from '../canvas/viewport';
import {
  cornerSpots,
  END_GRAB_PX,
  endNear,
  FACE_GAP_PX,
  faceHandles,
  wallHandles,
} from './face-handles';
import { pt, wall } from './test-fixtures';

// A 30 cm wall along +x; its left face is at y = -0.15 (y down).
const w = wall(pt(0, 0), pt(4, 0), 0.3);

describe('faceHandles', () => {
  it.each([1, 50, 500, 5000])('keeps both stacks outside the wall at %d px/m', (pxPerM) => {
    const toWorld = (px: number) => px / pxPerM;
    const [left, right] = faceHandles(w, toWorld)!;
    expect(left!.face).toBe('left');
    expect(left!.out).toEqual({ x: 0, y: -1 });
    expect(right!.out.y).toBe(1);
    for (const s of [left!, right!]) {
      const depth = (p: { x: number; y: number }) => dot(sub(p, s.at), s.out);
      expect(distance(s.at, pt(2, 0))).toBeCloseTo(0.15);
      // The bar's inner side is on the face or outside it, the arrow starts beyond the face.
      expect(depth(s.bar)).toBeGreaterThanOrEqual(toWorld(HANDLE_GLYPH.bar.width / 2) - 1e-12);
      expect(depth(s.arrow[0])).toBeGreaterThanOrEqual(toWorld(FACE_GAP_PX) - 1e-12);
      expect(distance(s.arrow[0], s.arrow[1])).toBeCloseTo(toWorld(HANDLE_GLYPH.arrow.length));
      expect(depth(s.arrow[1])).toBeGreaterThan(depth(s.arrow[0]));
    }
  });

  it('puts the bar on the face and the arrow just outside it when the wall is thick on screen', () => {
    const toWorld = (px: number) => px / 500;
    const [left] = faceHandles(w, toWorld)!;
    expect(dot(sub(left!.bar, left!.at), left!.out)).toBeCloseTo(toWorld(5));
    expect(dot(sub(left!.arrow[0], left!.at), left!.out)).toBeCloseTo(toWorld(FACE_GAP_PX));
  });

  it('has no handles for a wall without length', () => {
    expect(faceHandles(wall(pt(1, 1), pt(1, 1)), (px) => px)).toBeNull();
    expect(cornerSpots(wall(pt(1, 1), pt(1, 1)), (px) => px)).toEqual([]);
  });
});

describe('wallHandles', () => {
  const toWorld = (px: number) => px / DEFAULT_SCALE;

  it('shows one set at a time: move arrows, thickness bars or corner dots', () => {
    const kinds = (mode: (typeof WALL_HANDLE_MODES)[number], detach = false) =>
      wallHandles(w, mode, toWorld, detach).map((h) => [h.kind, h.spot.action]);
    expect(kinds('move')).toEqual([
      ['move', 'move'],
      ['move', 'move'],
    ]);
    expect(kinds('thickness')).toEqual([
      ['thickness', 'thickness'],
      ['thickness', 'thickness'],
    ]);
    expect(kinds('corners')).toEqual([
      ['corner', 'resize'],
      ['corner', 'resize'],
    ]);
    expect(kinds('corners', true)).toEqual([
      ['corner', 'detach'],
      ['corner', 'detach'],
    ]);
  });

  it('points each move arrow away from its face', () => {
    const [left, right] = wallHandles(w, 'move', toWorld);
    expect(left!.spot.dir).toEqual({ x: 0, y: -1 });
    expect(right!.spot.dir.y).toBe(1);
    expect(left!.spot.at.y).toBeLessThan(-0.15);
    expect(right!.spot.at.y).toBeGreaterThan(0.15);
  });

  it('puts corner dots on the ends of a wall long enough on screen', () => {
    const [a, b] = wallHandles(w, 'corners', toWorld);
    expect(a!.spot.at).toEqual(pt(0, 0));
    expect(b!.spot.at).toEqual(pt(4, 0));
  });

  it.each([
    ['1 m, 12 cm', wall(pt(0, 0), pt(1, 0), 0.12)],
    ['1 m, 30 cm', wall(pt(0, 0), pt(1, 0), 0.3)],
    ['1 m, 2 cm, diagonal', wall(pt(0, 0), pt(0.6, 0.8), 0.02)],
    ['50 cm, 12 cm', wall(pt(0, 0), pt(0, 0.5), 0.12)],
  ])('keeps the touch areas of a %s wall apart at the default zoom in every mode', (_n, short) => {
    for (const mode of WALL_HANDLE_MODES)
      for (const detach of [false, true]) {
        const [first, second] = wallHandles(short, mode, toWorld, detach);
        expect(touchGap(first!.spot, second!.spot, DEFAULT_SCALE)).toBeGreaterThan(0);
      }
  });

  it('pushes the corners of a short wall apart along it, symmetrically', () => {
    const short = wall(pt(0, 0), pt(1, 0), 0.12);
    const [a, b] = wallHandles(short, 'corners', toWorld);
    expect(a!.spot.at.x).toBeLessThan(0);
    expect(a!.spot.at.x + b!.spot.at.x).toBeCloseTo(1);
    expect(a!.spot.at.y).toBe(0);
  });
});

describe('endNear', () => {
  const toWorld = (px: number) => px / 100;
  const reach = END_GRAB_PX / 100;

  it('finds an end within the corner dot’s drawn size, and nothing farther along the wall', () => {
    expect(endNear(w, pt(reach - 0.001, 0), toWorld)).toBe('a');
    expect(endNear(w, pt(4, reach - 0.001), toWorld)).toBe('b');
    expect(endNear(w, pt(reach + 0.001, 0), toWorld)).toBeNull();
    expect(endNear(w, pt(2, 0), toWorld)).toBeNull();
  });

  it('takes the nearer end of a wall shorter than both reaches', () => {
    const tiny = wall(pt(0, 0), pt(reach, 0), 0.1);
    expect(endNear(tiny, pt(reach * 0.4, 0), toWorld)).toBe('a');
    expect(endNear(tiny, pt(reach * 0.6, 0), toWorld)).toBe('b');
  });
});
