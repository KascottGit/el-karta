import { generateProject, type Pt, type Wall } from '@el-karta/core';
import { describe, expect, it } from 'vitest';
import { wallFaces } from './face-snap';
import { planWallMove } from './move-wall';
import { pt, wall } from './test-fixtures';
import { dragWallFace, MIN_WALL_THICKNESS, setWallFace } from './thickness';

const record = (...walls: Wall[]) => Object.fromEntries(walls.map((w) => [w.id, w]));
const byId = (walls: readonly Wall[] | null) =>
  Object.fromEntries((walls ?? []).map((w) => [w.id, w]));

function expectPt(actual: Pt | undefined, expected: Pt) {
  expect(actual?.x).toBeCloseTo(expected.x, 9);
  expect(actual?.y).toBeCloseTo(expected.y, 9);
}

const faceY = (w: Wall | undefined, face: 'left' | 'right') =>
  wallFaces(w!).find((f) => f.face === face)!.from.y;

// Runs left to right, so its left face is the upper one (y = -0.1) and its right face y = 0.1.
const top = wall(pt(0, 0), pt(4, 0), 0.2, 'top');

describe('setWallFace', () => {
  it('moves only the dragged face of a free wall; the centre line shifts by half', () => {
    const [moved] = setWallFace(record(top), 'top', 'right', 0.3, 'face')!;
    expect(moved!.thickness).toBeCloseTo(0.3, 9);
    expectPt(moved!.a, pt(0, 0.05));
    expectPt(moved!.b, pt(4, 0.05));
    expect(faceY(moved, 'left')).toBeCloseTo(-0.1, 9);
    expect(faceY(moved, 'right')).toBeCloseTo(0.2, 9);

    const [thinner] = setWallFace(record(top), 'top', 'left', 0.1, 'face')!;
    expect(faceY(thinner, 'right')).toBeCloseTo(0.1, 9);
    expect(faceY(thinner, 'left')).toBeCloseTo(0, 9);
  });

  it('keeps the centre line in symmetric mode', () => {
    expect(setWallFace(record(top), 'top', 'left', 0.5, 'symmetric')).toEqual([
      { ...top, thickness: 0.5 },
    ]);
  });

  it('keeps an L joined: the other wall follows the shifted centre line', () => {
    const side = wall(pt(4, 0), pt(4, 3), 0.2, 'side');
    const moved = byId(setWallFace(record(top, side), 'top', 'right', 0.4, 'face'));
    expectPt(moved['top']?.b, pt(4, 0.1));
    expectPt(moved['side']?.a, pt(4, 0.1));
    expect(moved['side']?.b).toEqual(side.b);
    expect(moved['side']?.thickness).toBe(0.2);
    expect(faceY(moved['top'], 'left')).toBeCloseTo(-0.1, 9);
  });

  it('keeps a T joined: a wall ending on the middle slides along itself', () => {
    const stem = wall(pt(2, 0), pt(2, 3), 0.2, 'stem');
    const moved = byId(setWallFace(record(top, stem), 'top', 'left', 0.6, 'face'));
    expectPt(moved['top']?.a, pt(0, -0.2));
    expectPt(moved['stem']?.a, pt(2, -0.2));
    expect(moved['stem']?.b).toEqual(stem.b);
  });

  it('clamps to the minimum thickness', () => {
    const [moved] = setWallFace(record(top), 'top', 'right', -1, 'face')!;
    expect(moved!.thickness).toBe(MIN_WALL_THICKNESS);
    expect(faceY(moved, 'left')).toBeCloseTo(-0.1, 9);
  });

  it('is null for an unknown wall or a refused move', () => {
    expect(setWallFace(record(top), 'nope', 'left', 0.3, 'face')).toBeNull();
    // A stub 10 cm long joined below: shifting the centre 20 cm down would turn it around.
    const stub = wall(pt(4, 0), pt(4, 0.1), 0.2, 'stub');
    expect(setWallFace(record(top, stub), 'top', 'right', 0.6, 'face')).toBeNull();
    expect(setWallFace(record(top, stub), 'top', 'right', 0.6, 'symmetric')).not.toBeNull();
  });
});

describe('dragWallFace', () => {
  // A parallel wall 0.5 m below, its upper face at y = 0.4375.
  const below = wall(pt(1, 0.5), pt(3, 0.5), 0.125, 'below');
  const walls = record(top, below);
  const plan = planWallMove(walls, 'top')!;
  const face = { face: 'right', mode: 'face' } as const;

  it('rounds the thickness to whole centimetres while snapping', () => {
    // The right face 0.2734 m below the centre line: thickness 0.1 + 0.2734.
    expect(dragWallFace(walls, plan, -0.2734, { ...face, reach: 0.01 }).thickness).toBeCloseTo(
      0.37,
      9,
    );
    expect(dragWallFace(walls, plan, -0.2734, { ...face, reach: null }).thickness).toBeCloseTo(
      0.3734,
      9,
    );
  });

  it('lets a snapped face beat rounding', () => {
    const result = dragWallFace(walls, plan, -0.44, { ...face, reach: 0.01 });
    expect(result.snap?.target).toMatchObject({ kind: 'face', wallId: 'below', face: 'left' });
    expect(result.thickness).toBeCloseTo(0.5375, 9);
    expect(faceY(byId(result.walls)['top'], 'right')).toBeCloseTo(0.4375, 9);
    expect(faceY(byId(result.walls)['top'], 'left')).toBeCloseTo(-0.1, 9);
  });

  it('drops a target the face could only reach below the minimum thickness', () => {
    // Its lower face at y = -0.25, past the top wall's left face at -0.1.
    const above = wall(pt(1, -0.3), pt(3, -0.3), 0.1, 'above');
    const both = record(top, above);
    const result = dragWallFace(both, planWallMove(both, 'top')!, 0.25, { ...face, reach: 0.05 });
    expect(result.snap).toBeNull();
    expect(result.thickness).toBe(MIN_WALL_THICKNESS);
  });

  it('snaps to joined walls in symmetric mode only, since they stay put then', () => {
    // A T onto the top wall's middle; its far end at y = 1 lies along the top wall.
    const stem = wall(pt(2, 0), pt(2, 1), 0.1, 'stem');
    const both = record(top, stem);
    const tPlan = planWallMove(both, 'top')!;
    const symmetric = dragWallFace(both, tPlan, -0.98, {
      face: 'right',
      mode: 'symmetric',
      reach: 0.05,
    });
    expect(symmetric.snap?.target).toMatchObject({ kind: 'end' });
    expect(symmetric.thickness).toBeCloseTo(2, 9);
    expect(dragWallFace(both, tPlan, -0.98, { ...face, reach: 0.05 }).snap).toBeNull();
  });

  it('doubles the change in symmetric mode', () => {
    const result = dragWallFace(walls, plan, -0.2, {
      face: 'right',
      mode: 'symmetric',
      reach: null,
    });
    expect(result.thickness).toBeCloseTo(0.4, 9);
    expect(byId(result.walls)['top']?.a).toEqual(top.a);
  });

  it('drags a face on the large synthetic project quickly', () => {
    const project = generateProject('large');
    const floor = Object.values(project.floors).reduce((a, b) =>
      Object.keys(b.data.walls).length > Object.keys(a.data.walls).length ? b : a,
    );
    const all = floor.data.walls;
    const plans = Object.keys(all)
      .slice(0, 50)
      .map((id) => planWallMove(all, id)!);
    const start = performance.now();
    for (const p of plans) {
      for (let i = 0; i < 10; i++)
        dragWallFace(all, p, -p.wall.thickness / 2 - i * 0.01, { ...face, reach: 0.1 });
    }
    const perMove = (performance.now() - start) / (plans.length * 10);
    process.stdout.write(
      `dragWallFace on ${Object.keys(all).length} walls: ${perMove.toFixed(3)} ms\n`,
    );
    expect(perMove).toBeLessThan(4);
  });
});
