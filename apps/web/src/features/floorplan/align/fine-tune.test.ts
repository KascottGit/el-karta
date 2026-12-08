import {
  fromBuilding,
  generateProject,
  relativeFrame,
  rotationAbout,
  toBuilding,
  wallsInFrame,
  type FloorFrame,
  type Pt,
} from '@el-karta/core';
import { describe, expect, it } from 'vitest';
import { HANDLE_SIZE } from '@/ui/theme/handles';
import { glyphHit, touchGap, touchReach } from '../canvas/handle-layout';
import { pt, wall } from '../walls/test-fixtures';
import {
  endIndex,
  fineTuneSpots,
  KNOB_PX,
  movedPlacement,
  snapShift,
  snapTurn,
  sortedDirections,
  directions,
  turnedPlacement,
  wallsCentre,
} from './fine-tune';

const THIS: FloorFrame = { offset: { x: 3, y: -2 }, rotation: 30 };
const REFERENCE: FloorFrame = { offset: { x: -1, y: 4 }, rotation: -12 };
const SAMPLES = [pt(0, 0), pt(8, 0), pt(8, 5), pt(-3, 2.5)];
const underlayAt = (placement: FloorFrame, q: Pt) =>
  toBuilding(relativeFrame(REFERENCE, placement), q);
const expectClose = (a: Pt, b: Pt) => {
  expect(a.x).toBeCloseTo(b.x, 9);
  expect(a.y).toBeCloseTo(b.y, 9);
};
const walls = (...list: ReturnType<typeof wall>[]) =>
  Object.fromEntries(list.map((w) => [w.id, w]));

describe('dragging the underlay changes this floor’s placement', () => {
  it('moves every underlay point by exactly d in this floor’s plan, and this floor by −d', () => {
    const d = pt(0.37, -1.2);
    for (const placement of [THIS, undefined]) {
      const after = movedPlacement(placement, d);
      for (const q of SAMPLES) {
        const before = underlayAt(placement ?? { offset: pt(0, 0), rotation: 0 }, q);
        expectClose(underlayAt(after, q), pt(before.x + d.x, before.y + d.y));
      }
      // In the building, this floor's point lands where its point −d was.
      for (const p of SAMPLES)
        expectClose(toBuilding(after, p), toBuilding(placement, pt(p.x - d.x, p.y - d.y)));
    }
  });

  it('turns the underlay about the pivot, which stays fixed, and leaves the reference frame alone', () => {
    const pivot = pt(4, 2.5);
    const angle = 7.5;
    const after = turnedPlacement(THIS, pivot, angle);
    const turn = rotationAbout(pivot, angle);
    for (const q of SAMPLES)
      expectClose(underlayAt(after, q), toBuilding(turn, underlayAt(THIS, q)));
    // The reference point under the pivot is still under it.
    const underPivot = fromBuilding(relativeFrame(REFERENCE, THIS), pivot);
    expectClose(underlayAt(after, underPivot), pivot);
    // The reference floor's building coordinates come from its own frame, which is not an input.
    expect(REFERENCE).toEqual({ offset: { x: -1, y: 4 }, rotation: -12 });
  });
});

describe('fine-tune handles', () => {
  it('centres on the underlay’s wall bounds', () => {
    expect(wallsCentre(walls(wall(pt(0, 0), pt(8, 0)), wall(pt(8, 0), pt(8, 5))))).toEqual(
      pt(4, 2.5),
    );
    expect(wallsCentre({})).toBeNull();
  });

  it('keeps the move arrow’s and the knob’s touch areas apart at every turn and zoom', () => {
    for (const scale of [5, 40, 300])
      for (let rotation = -180; rotation < 180; rotation += 15) {
        const spots = fineTuneSpots(pt(2, 3), rotation, (px) => px / scale);
        expect(touchGap(spots.move, spots.rotate, scale)).toBeGreaterThan(0);
      }
    expect(2 * touchReach('move')).toBeGreaterThanOrEqual(HANDLE_SIZE.touchHit);
    expect(2 * touchReach('resize')).toBeGreaterThanOrEqual(HANDLE_SIZE.touchHit);
    expect(KNOB_PX).toBeGreaterThan(glyphHit('move').radius + glyphHit('resize').radius);
  });

  it('centres the move arrow on the underlay and turns both handles with it', () => {
    const spots = fineTuneSpots(pt(0, 0), 90, (px) => px / 100);
    expectClose(spots.move.dir, pt(0, 1));
    expectClose(spots.move.at, pt(0, -0.15));
    expectClose(spots.rotate.at, pt(KNOB_PX / 100, 0));
  });
});

describe('move snapping', () => {
  const floorWalls = walls(
    wall(pt(0, 0), pt(8, 0), 0.2, 'f1'),
    wall(pt(8, 0), pt(8, 5), 0.2, 'f2'),
  );
  const index = endIndex(floorWalls, 0.1);

  it('lays the nearest underlay wall end on this floor’s wall end within reach', () => {
    const ends = [pt(7.5, 0.3), pt(1, 1)];
    const { shift, snap } = snapShift(ends, index, pt(0.45, -0.25), 0.1);
    expectClose(shift, pt(0.5, -0.3));
    expect(snap).toMatchObject({ point: pt(8, 0), kind: 'endpoint' });
  });

  it('moves freely when no end comes within reach', () => {
    expect(snapShift([pt(7.5, 0.3)], index, pt(0.3, -0.1), 0.1)).toEqual({
      shift: pt(0.3, -0.1),
      snap: null,
    });
  });
});

describe('rotation snapping', () => {
  const floor = sortedDirections(walls(wall(pt(0, 0), pt(8, 0), 0.2, 'h')));

  it('turns to parallel when an underlay wall comes within 1°, the nearest pair winning', () => {
    const underlay = directions(
      walls(wall(pt(0, 0), pt(-5, 0.5), 0.2, 'u1'), wall(pt(0, 0), pt(0, 3), 0.2, 'u2')),
    );
    // u1 runs at 174.29°: turning it by 5° leaves it 0.71° short of parallel.
    const u1 = 180 - (Math.atan2(0.5, 5) * 180) / Math.PI;
    const snap = snapTurn(underlay, floor, 5);
    expect(snap.angle).toBeCloseTo(180 - u1, 9);
    expect(snap.parallel).toEqual({ underlayWallId: 'u1', floorWallId: 'h' });
    // Parallel either way round: a wall at 1° below 180 snaps as well as one just above 0.
    expect(
      snapTurn(directions(walls(wall(pt(0, 0), pt(10, 0.1), 0.2, 'u3'))), floor, -1.2).angle,
    ).toBeCloseTo(-(Math.atan2(0.1, 10) * 180) / Math.PI, 9);
  });

  it('turns in whole 0,1° steps otherwise', () => {
    const underlay = directions(walls(wall(pt(0, 0), pt(1, 1), 0.2, 'd')));
    expect(snapTurn(underlay, floor, 12.34)).toEqual({ angle: 12.3, parallel: null });
    expect(snapTurn([], [], -0.06)).toEqual({ angle: -0.1, parallel: null });
  });
});

describe('on the large synthetic project', () => {
  it('snaps a move and a turn per pointer move quickly', () => {
    const project = generateProject('large');
    const [a, b] = Object.values(project.floors)
      .sort((x, y) => Object.keys(y.data.walls).length - Object.keys(x.data.walls).length)
      .slice(0, 2);
    const frame: FloorFrame = { offset: pt(0.3, -0.2), rotation: 0.6 };
    const underlay = wallsInFrame(b!.data.walls, frame);
    const startBuild = performance.now();
    const index = endIndex(a!.data.walls, 0.2);
    const ends = Object.values(underlay).flatMap((w) => [w.a, w.b]);
    const under = directions(underlay);
    const over = sortedDirections(a!.data.walls);
    const build = performance.now() - startBuild;
    const moves = 50;
    const start = performance.now();
    for (let i = 0; i < moves; i++) {
      snapShift(ends, index, pt(i * 0.01, -i * 0.01), 0.2);
      snapTurn(under, over, i * 0.05);
    }
    const perMove = (performance.now() - start) / moves;
    process.stdout.write(
      `fine-tune on large: ${ends.length} underlay ends, ${over.length} walls; ` +
        `start ${build.toFixed(1)} ms, per move ${perMove.toFixed(2)} ms\n`,
    );
    expect(perMove).toBeLessThan(16);
  });
});
