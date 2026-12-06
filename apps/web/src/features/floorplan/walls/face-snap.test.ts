import type { Wall } from '@el-karta/core';
import { describe, expect, it } from 'vitest';
import { snapFace } from './face-snap';
import { pt, wall } from './test-fixtures';

const record = (...walls: Wall[]) => Object.fromEntries(walls.map((w) => [w.id, w]));

// Runs left to right; its left normal points up, so an offset of -0.5 is 0.5 m below it.
const top = wall(pt(0, 0), pt(4, 0), 0.2, 'top');

describe('snapFace', () => {
  it("snaps to a parallel wall's nearer face where they overlap along the wall", () => {
    const below = wall(pt(3, 0.5), pt(6, 0.5), 0.1, 'below');
    const snap = snapFace(record(top, below), top, -0.43, 0.05);
    expect(snap?.offset).toBeCloseTo(-0.45, 9);
    expect(snap?.target).toMatchObject({ kind: 'face', wallId: 'below', face: 'left' });
    expect(snapFace(record(top, below), top, -0.53, 0.05)?.target).toMatchObject({
      kind: 'face',
      face: 'right',
    });
    expect(snapFace(record(top, below), top, -0.3, 0.05)).toBeNull();
  });

  it('snaps to a wall running the other way too', () => {
    const reversed = wall(pt(3, 0.5), pt(1, 0.5), 0.1, 'reversed');
    expect(snapFace(record(top, reversed), top, -0.44, 0.05)?.offset).toBeCloseTo(-0.45, 9);
  });

  it('ignores a parallel wall that does not overlap along the wall', () => {
    const beside = wall(pt(4.5, 0.5), pt(7, 0.5), 0.1, 'beside');
    const lined = wall(pt(-3, 0.5), pt(-0.5, 0.5), 0.1, 'lined');
    expect(snapFace(record(top, beside, lined), top, -0.44, 0.05)).toBeNull();
  });

  it('ignores a wall that is not parallel', () => {
    const slant = wall(pt(1, 0.2), pt(3, 0.7), 0.1, 'slant');
    expect(snapFace(record(top, slant), top, -0.44, 0.04)).toBeNull();
  });

  it('snaps to a wall end along the wall, so the face passes through it', () => {
    const post = wall(pt(2, 0.4), pt(2, 2), 0.1, 'post');
    const snap = snapFace(record(top, post), top, -0.42, 0.05);
    expect(snap?.offset).toBeCloseTo(-0.4, 9);
    expect(snap?.target).toEqual({ kind: 'end', wallId: 'post', end: 'a', at: pt(2, 0.4) });
    const away = wall(pt(5, 0.4), pt(5, 2), 0.1, 'away');
    expect(snapFace(record(top, away), top, -0.42, 0.05)).toBeNull();
  });

  it('takes the nearest target, and a face before an end at the same distance', () => {
    const post = wall(pt(2, 0.45), pt(2, 2), 0.1, 'post');
    const below = wall(pt(0, 0.5), pt(4, 0.5), 0.1, 'below');
    expect(snapFace(record(top, post, below), top, -0.44, 0.05)?.target.kind).toBe('face');
    const near = wall(pt(2, 0.43), pt(2, 2), 0.1, 'near');
    expect(snapFace(record(top, near, below), top, -0.43, 0.05)?.target.kind).toBe('end');
  });

  it('leaves out ignored walls', () => {
    const below = wall(pt(0, 0.5), pt(4, 0.5), 0.1, 'below');
    expect(snapFace(record(top, below), top, -0.44, 0.05, new Set(['top', 'below']))).toBeNull();
  });
});
