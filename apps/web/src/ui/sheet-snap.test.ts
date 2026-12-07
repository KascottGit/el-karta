import { describe, expect, it } from 'vitest';
import { FULL_GAP_PX, nextSnap, PEEK_PX, settle, snapHeights } from './sheet-snap';

describe('sheet snapping', () => {
  it('derives the snap heights from the container', () => {
    expect(snapHeights(660)).toEqual({ peek: PEEK_PX, half: 330, full: 660 - FULL_GAP_PX });
    expect(FULL_GAP_PX).toBe(112);
    expect(snapHeights(100).half).toBe(PEEK_PX);
  });

  it('settles on the nearest snap after a slow release', () => {
    expect(settle(120, 0, 660)).toBe('peek');
    expect(settle(300, 0.1, 660)).toBe('half');
    expect(settle(520, -0.1, 660)).toBe('full');
  });

  it('goes one snap in the direction of a fling', () => {
    expect(settle(120, 1, 660)).toBe('half');
    expect(settle(340, 1, 660)).toBe('full');
    expect(settle(320, -1, 660)).toBe('peek');
    expect(settle(548, 2, 660)).toBe('full');
  });

  it('cycles through the snaps for the keyboard', () => {
    expect([nextSnap('peek'), nextSnap('half'), nextSnap('full')]).toEqual([
      'half',
      'full',
      'peek',
    ]);
  });
});
