import type { Id } from '@el-karta/core';
import type { Linked } from './use-linked';

/** The linked devices (the focus excluded) on each floor other than `floorId`. */
export function otherFloorCounts(
  linked: Linked | null,
  floorId: Id | null,
  floorIds: readonly Id[],
): { floorId: Id; count: number }[] {
  if (!linked) return [];
  return floorIds.flatMap((id) => {
    const links = linked.byFloor.get(id);
    const count = links ? links.path.length + links.circuit.length + links.control.length : 0;
    return id !== floorId && count > 0 ? [{ floorId: id, count }] : [];
  });
}
