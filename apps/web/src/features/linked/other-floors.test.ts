import { generateProject, type Device } from '@el-karta/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '@/model/store';
import { otherFloorCounts } from './other-floors';
import { linkedOf } from './use-linked';

const model = () => modelStore.getState().model!;
const floorNamed = (name: string) => Object.values(model().floors).find((f) => f.name === name)!;

beforeEach(() => {
  modelStore.getState().load(generateProject('medium'), { discardUnsaved: true });
});

describe('otherFloorCounts', () => {
  it('counts the set’s devices on every floor but the open one', () => {
    const plan2 = floorNamed('Plan 2');
    const outlet: Device = Object.values(plan2.data.devices).find((d) => d.type === 'outlet')!;
    const linked = linkedOf(model(), modelStore.getState().graph!.graph, outlet.id);
    const counts = otherFloorCounts(linked, plan2.id, model());
    expect(counts.map((c) => c.floorId)).toEqual([floorNamed('Plan 1').id]);
    // Two path devices on Plan 1 (a feeder breaker and the main panel); only the panel has a marker.
    expect(counts[0]?.count).toBe(1);
    expect(
      otherFloorCounts(linked, floorNamed('Plan 1').id, model()).map((c) => c.floorId),
    ).toEqual([plan2.id]);
  });

  it('is empty without a focus', () => {
    expect(otherFloorCounts(null, null, model())).toEqual([]);
  });
});
