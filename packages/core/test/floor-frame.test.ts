import { describe, expect, it } from 'vitest';
import {
  applyEdit,
  applyModelPatches,
  backgroundPlacement,
  composeFrames,
  distance,
  EditError,
  fitTwoPairs,
  fromBuilding,
  IDENTITY_FRAME,
  imageToWorld,
  invertFrame,
  migrateFloorData,
  migrateProjectData,
  relativeFrame,
  rescaleFloor,
  rotationAbout,
  setFloorElevation,
  setFloorFrame,
  toBuilding,
  wallsInFrame,
  type FloorFrame,
  type Pt,
} from '../src/index.ts';
import { ModelBuilder } from './builder.ts';

const close = (a: Pt, b: Pt) => {
  expect(a.x).toBeCloseTo(b.x, 9);
  expect(a.y).toBeCloseTo(b.y, 9);
};

const turned: FloorFrame = { offset: { x: 3, y: -2 }, rotation: 30 };
const other: FloorFrame = { offset: { x: -1, y: 4 }, rotation: -125 };
const points: Pt[] = [
  { x: 0, y: 0 },
  { x: 1.5, y: -2 },
  { x: -7, y: 11 },
];

describe('floor frames', () => {
  it('maps plan points to building points clockwise on screen, and back', () => {
    close(toBuilding({ offset: { x: 1, y: 2 }, rotation: 90 }, { x: 1, y: 0 }), { x: 1, y: 3 });
    expect(toBuilding(undefined, { x: 4, y: 5 })).toEqual({ x: 4, y: 5 });
    for (const p of points) close(fromBuilding(turned, toBuilding(turned, p)), p);
  });

  it('composes and inverts', () => {
    for (const p of points) {
      close(toBuilding(composeFrames(turned, other), p), toBuilding(turned, toBuilding(other, p)));
      close(toBuilding(invertFrame(turned), p), fromBuilding(turned, p));
    }
    close(composeFrames(turned, invertFrame(turned)).offset, { x: 0, y: 0 });
    expect(composeFrames(turned, invertFrame(turned)).rotation).toBeCloseTo(0, 9);
  });

  it('maps one floor into another floor through the building', () => {
    const rel = relativeFrame(turned, other);
    for (const p of points) close(toBuilding(other, toBuilding(rel, p)), toBuilding(turned, p));
    expect(relativeFrame(undefined, undefined)).toEqual(IDENTITY_FRAME);
  });

  it('rotates about a pivot that stays put', () => {
    const pivot = { x: 2, y: 3 };
    close(toBuilding(rotationAbout(pivot, 37), pivot), pivot);
    close(toBuilding(rotationAbout(pivot, 90), { x: 3, y: 3 }), { x: 2, y: 4 });
  });

  it('fits two pairs exactly when the scales match', () => {
    const here = [
      { x: 1, y: 1 },
      { x: 9, y: 4 },
    ] as const;
    const there = here.map((p) => toBuilding(turned, p));
    const fit = fitTwoPairs(
      { here: here[0], there: there[0]! },
      { here: here[1], there: there[1]! },
    )!;
    expect(fit.scaleRatio).toBeCloseTo(1, 9);
    expect(fit.frame.rotation).toBeCloseTo(30, 9);
    close(fit.frame.offset, turned.offset);
    close(fit.pivot, { x: 5, y: 2.5 });
  });

  it('reports a scale difference and splits its error between the pairs', () => {
    const a = { here: { x: 0, y: 0 }, there: { x: 10, y: 10 } };
    const b = { here: { x: 10, y: 0 }, there: { x: 10, y: 20.5 } };
    const fit = fitTwoPairs(a, b)!;
    expect(fit.scaleRatio).toBeCloseTo(1.05, 9);
    expect(fit.frame.rotation).toBeCloseTo(90, 9);
    const errA = distance(toBuilding(fit.frame, a.here), a.there);
    const errB = distance(toBuilding(fit.frame, b.here), b.there);
    expect(errA).toBeCloseTo(0.25, 9);
    expect(errB).toBeCloseTo(0.25, 9);
  });

  it('refuses pairs whose points are too close to give a direction', () => {
    const p = { here: { x: 0, y: 0 }, there: { x: 0, y: 0 } };
    expect(fitTwoPairs(p, { here: { x: 0.01, y: 0 }, there: { x: 5, y: 0 } })).toBeNull();
    expect(fitTwoPairs(p, { here: { x: 5, y: 0 }, there: { x: 0, y: 0.01 } })).toBeNull();
  });

  it('maps walls into another frame for snapping', () => {
    const b = new ModelBuilder();
    const wall = b.wall(0, { x: 0, y: 0 }, { x: 4, y: 0 });
    const mapped = wallsInFrame({ [wall.id]: wall }, turned)[wall.id]!;
    close(mapped.b, toBuilding(turned, wall.b));
    expect(mapped.thickness).toBe(wall.thickness);
  });
});

describe('floor frame migration', () => {
  it('reads version 1 floors and projects unchanged as version 2', () => {
    const model = new ModelBuilder().build();
    const floor = Object.values(model.floors)[0]!;
    const v1: unknown = { ...(JSON.parse(JSON.stringify(floor.data)) as object), schemaVersion: 1 };
    expect(migrateFloorData(v1)).toEqual({ ...floor.data, schemaVersion: 2 });
    expect(migrateFloorData(v1).placement).toBeUndefined();
    expect(migrateProjectData({ ...model.project.data, schemaVersion: 1 })).toEqual({
      ...model.project.data,
      schemaVersion: 2,
    });
  });
});

describe('floor frame edits', () => {
  it('sets, removes and undoes a placement and an elevation', () => {
    const b = new ModelBuilder(2);
    const model = b.build();
    const id = b.floors[1]!.id;
    const set = applyEdit(model, setFloorFrame(id, turned));
    expect(set.model.floors[id]!.data.placement).toEqual(turned);
    expect(applyModelPatches(set.model, set.inversePatches)).toEqual(model);
    const cleared = applyEdit(set.model, setFloorFrame(id, null));
    expect(cleared.model.floors[id]!.data.placement).toBeUndefined();
    const raised = applyEdit(model, setFloorElevation(id, 3.1));
    expect(raised.model.floors[id]!.data.elevation).toBe(3.1);
    expect(() => applyEdit(model, setFloorElevation(id, Number.NaN))).toThrow(EditError);
  });

  it('rescales the drawing and the image together, so the image stays under the drawing', () => {
    const b = new ModelBuilder();
    const wall = b.wall(0, { x: 2, y: 2 }, { x: 6, y: 2 });
    const model = b.build();
    const id = b.floors[0]!.id;
    const data = model.floors[id]!.data;
    data.scale = { source: 'dimension_text', metresPerPixel: 0.02 };
    data.background = { attachmentId: wall.id, offset: { x: -1, y: 1 }, rotation: 20 };
    const before = backgroundPlacement(data.background, data.scale)!;
    const pixel = { x: 250, y: 120 };
    const pivot = { x: 4, y: 2 };
    const at = imageToWorld(before, pixel);

    const { model: next, inversePatches } = applyEdit(model, rescaleFloor(id, 1.1, pivot));
    const after = next.floors[id]!.data;
    expect(after.scale?.source).toBe('dimension_text');
    expect(after.scale?.metresPerPixel).toBeCloseTo(0.022, 12);
    close(after.walls[wall.id]!.a, { x: 1.8, y: 2 });
    close(imageToWorld(backgroundPlacement(after.background, after.scale)!, pixel), {
      x: pivot.x + (at.x - pivot.x) * 1.1,
      y: pivot.y + (at.y - pivot.y) * 1.1,
    });
    expect(applyModelPatches(next, inversePatches)).toEqual(model);
  });

  it('rescales a floor without an image like scaleFloor', () => {
    const b = new ModelBuilder();
    const wall = b.wall(0, { x: 0, y: 0 }, { x: 4, y: 0 });
    const model = b.build();
    const id = b.floors[0]!.id;
    const after = applyEdit(model, rescaleFloor(id, 2, { x: 0, y: 0 })).model.floors[id]!.data;
    close(after.walls[wall.id]!.b, { x: 8, y: 0 });
    expect(after.scale).toBeUndefined();
  });
});
