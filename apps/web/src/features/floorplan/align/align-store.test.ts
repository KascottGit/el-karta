import { addBuilding, addFloor, applyEdit, newFloor, toBuilding, type Pt } from '@el-karta/core';
import { describe, expect, it } from 'vitest';
import { projectWith, pt } from '../walls/test-fixtures';
import { alignmentFrom, defaultReference, referenceCandidates } from './align-store';

const close = (a: Pt, b: Pt) => {
  expect(a.x).toBeCloseTo(b.x, 9);
  expect(a.y).toBeCloseTo(b.y, 9);
};

describe('reference floors', () => {
  it('defaults to the floor below, else the one above, and stays in the building', () => {
    const { model, floorId, otherFloorId } = projectWith();
    expect(defaultReference(model, otherFloorId)).toBe(floorId);
    expect(defaultReference(model, floorId)).toBe(otherFloorId);

    const building = { id: crypto.randomUUID(), name: 'Garage' };
    let next = applyEdit(model, addBuilding(building)).model;
    const garage = newFloor(next, { id: crypto.randomUUID(), buildingId: building.id, name: 'G' });
    next = applyEdit(next, addFloor(garage)).model;
    expect(defaultReference(next, garage.id)).toBeNull();
    expect(referenceCandidates(next, garage.id)).toEqual([]);
    expect(referenceCandidates(next, floorId).map((f) => f.id)).toEqual([otherFloorId]);
  });
});

describe('alignmentFrom', () => {
  it('composes the fit with the current placement, so picked pairs meet in the building', () => {
    const current = { offset: { x: 2, y: 1 }, rotation: 15 };
    const picks = [pt(0, 0), pt(1, 2), pt(6, 0), pt(1, 8)];
    const result = alignmentFrom(current, picks)!;
    expect(result.scaleMismatch).toBe(false);
    close(toBuilding(result.frame, picks[0]!), toBuilding(current, picks[1]!));
    close(toBuilding(result.frame, picks[2]!), toBuilding(current, picks[3]!));
  });

  it('flags a scale difference over one percent', () => {
    expect(
      alignmentFrom(undefined, [pt(0, 0), pt(0, 0), pt(10, 0), pt(10.09, 0)])!.scaleMismatch,
    ).toBe(false);
    expect(
      alignmentFrom(undefined, [pt(0, 0), pt(0, 0), pt(10, 0), pt(10.2, 0)])!.scaleMismatch,
    ).toBe(true);
  });

  it('needs four usable picks', () => {
    expect(alignmentFrom(undefined, [pt(0, 0), pt(1, 1), pt(5, 5)])).toBeNull();
    expect(alignmentFrom(undefined, [pt(0, 0), pt(1, 1), pt(0, 0.01), pt(5, 5)])).toBeNull();
  });
});
