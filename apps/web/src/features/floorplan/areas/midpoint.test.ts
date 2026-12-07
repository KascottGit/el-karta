import { describe, expect, it } from 'vitest';
import { touchReach } from '../canvas/handle-layout';
import { DEFAULT_SCALE } from '../canvas/viewport';
import { showsMidpoint } from './midpoint';

const at = (x: number, y = 0) => ({ x, y });

describe('showsMidpoint', () => {
  // Half an edge must hold the midpoint's touch area and a corner dot's, side by side.
  const threshold = 4 * touchReach('resize');

  it.each([1, DEFAULT_SCALE, 400])('shows from an edge %s px/m makes %d px long', (pxPerMetre) => {
    const metres = threshold / pxPerMetre;
    expect(showsMidpoint(at(0), at(metres), pxPerMetre)).toBe(true);
    expect(showsMidpoint(at(0), at(metres * 0.99), pxPerMetre)).toBe(false);
  });

  it('shows on edges about 2.3 m long or more at the default zoom, at any angle', () => {
    expect(threshold / DEFAULT_SCALE).toBeCloseTo(2.3, 1);
    const d = 2.31 / Math.SQRT2;
    expect(showsMidpoint(at(1, 1), at(1 + d, 1 - d), DEFAULT_SCALE)).toBe(true);
    expect(showsMidpoint(at(0), at(2.25), DEFAULT_SCALE)).toBe(false);
  });
});
