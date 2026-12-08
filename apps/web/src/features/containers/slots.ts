import type { Device } from '@el-karta/core';

export interface SlotRow {
  slot: number;
  /** What sits in the position; several when the data has it taken twice. */
  items: Device[];
}

/**
 * One row per position `0..count-1` in order, then a row for each used position past `count` (a
 * container whose size shrank must not hide its children). Children without a container
 * placement are not in any slot.
 */
export function slotRows(count: number, children: readonly Device[]): SlotRow[] {
  const used = new Map<number, Device[]>();
  for (const child of children) {
    if (child.placement.kind !== 'container') continue;
    const list = used.get(child.placement.slot);
    if (list) list.push(child);
    else used.set(child.placement.slot, [child]);
  }
  const rows: SlotRow[] = [];
  for (let slot = 0; slot < count; slot++) rows.push({ slot, items: used.get(slot) ?? [] });
  const beyond = [...used.keys()].filter((slot) => slot >= count).sort((a, b) => a - b);
  for (const slot of beyond) rows.push({ slot, items: used.get(slot) ?? [] });
  return rows;
}

/** The lowest empty position within `count`, or undefined when the container is full. */
export const firstEmptySlot = (rows: readonly SlotRow[], count: number): number | undefined =>
  rows.find((row) => row.slot < count && row.items.length === 0)?.slot;
