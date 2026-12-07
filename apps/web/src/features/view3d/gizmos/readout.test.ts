import { describe, expect, it } from 'vitest';
import { FloorFixture, pt } from '../geometry/test-fixtures';
import { previewFloor, startGizmoDrag } from './drag';
import type { GizmoTarget, HandleName } from './handles';
import { gizmoReadout } from './readout';

const free = { snap: null, round: false };

/** The readout after dragging `handle` by `along` metres along its axis. */
function after(f: FloorFixture, target: GizmoTarget, handle: HandleName, along: number) {
  const change = startGizmoDrag(f.data, target, handle)!.change(
    f.data,
    { kind: 'axis', along },
    free,
  )!;
  return gizmoReadout(f.data, previewFloor(f.data, change), target, handle);
}

describe('gizmoReadout', () => {
  const f = new FloorFixture(2.5);
  const w = f.wall(pt(0, 0), pt(4, 0), { thickness: 0.2 });
  const win = f.opening(w.id, 'window', 1, 1.2, 1.2, 0.9);
  const wall: GizmoTarget = { collection: 'walls', id: w.id };
  const opening: GizmoTarget = { collection: 'openings', id: win.id };

  it('reads how far a wall moved, whichever way', () => {
    const moved = after(f, wall, 'move-left', 0.3);
    expect(moved?.unit).toBe('m');
    expect(moved?.metres).toBeCloseTo(0.3);
    expect(after(f, wall, 'move-right', -0.3)?.metres).toBeCloseTo(0.3);
  });

  it('reads a wall’s thickness in centimetres and its height and length in metres', () => {
    // One face 15 cm out, the other staying: 20 cm becomes 35.
    const thick = after(f, wall, 'face-left', 0.15);
    expect(thick?.unit).toBe('cm');
    expect(thick?.metres).toBeCloseTo(0.35);
    expect(after(f, wall, 'height', 0.5)).toEqual({ metres: 3, unit: 'm' });
    expect(gizmoReadout(f.data, f.data, wall, 'corner-a')).toEqual({ metres: 4, unit: 'm' });
  });

  it('reads an opening’s place, width, top and sill', () => {
    expect(after(f, opening, 'slide', 0.5)?.metres).toBeCloseTo(1.5);
    expect(after(f, opening, 'end', 0.3)?.metres).toBeCloseTo(1.5);
    expect(after(f, opening, 'top', 0.1)?.metres).toBeCloseTo(2.2);
    expect(after(f, opening, 'sill', -0.1)?.metres).toBeCloseTo(0.8);
  });

  it('is null for a missing item', () => {
    expect(gizmoReadout(f.data, f.data, { collection: 'walls', id: 'x' }, 'height')).toBeNull();
    expect(gizmoReadout(f.data, f.data, { collection: 'openings', id: 'x' }, 'slide')).toBeNull();
  });
});
