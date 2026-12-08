import type { Id, Model } from '@el-karta/core';
import { deviceMarks } from '@/features/devices/device-marks';
import type { Linked } from './use-linked';

/**
 * The linked devices (the focus excluded) on each floor other than `floorId` that are ringed
 * there, so the count matches what the rings show after the jump; breakers have no marker.
 */
export function otherFloorCounts(
  linked: Linked | null,
  floorId: Id | null,
  model: Pick<Model, 'floors'>,
): { floorId: Id; count: number }[] {
  if (!linked) return [];
  return Object.entries(model.floors).flatMap(([id, floor]) => {
    const links = linked.byFloor.get(id);
    if (!links || id === floorId) return [];
    const marks = deviceMarks(floor.data);
    const count = [...links.path, ...links.circuit, ...links.control].filter(
      (device) => marks[device],
    ).length;
    return count > 0 ? [{ floorId: id, count }] : [];
  });
}
