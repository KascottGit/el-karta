import { distance, dot, sub } from '@el-karta/core';
import { describe, expect, it } from 'vitest';
import { ARROW_PX, faceHandles, GAP_PX, GRIP_PX } from './face-handles';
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
      for (const p of s.grip) expect(depth(p)).toBeGreaterThanOrEqual(-1e-12);
      expect(depth(s.arrow[0])).toBeCloseTo(toWorld(GRIP_PX.depth + GAP_PX));
      expect(depth(s.arrow[1])).toBeCloseTo(toWorld(GRIP_PX.depth + GAP_PX + ARROW_PX));
      expect(distance(s.grip[0]!, s.grip[1]!)).toBeCloseTo(toWorld(GRIP_PX.length));
    }
  });

  it('has no handles for a wall without length', () => {
    expect(faceHandles(wall(pt(1, 1), pt(1, 1)), (px) => px)).toBeNull();
  });
});
