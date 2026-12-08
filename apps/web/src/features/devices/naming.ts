import {
  labelSequence,
  type Device,
  type FloorRecord,
  type Id,
  type LabelCounter,
  type Pt,
} from '@el-karta/core';
import { deviceMarks } from './device-marks';
import { deviceRoomName } from './device-selection';

export type NamingOrder = 'row' | 'selection';

/** Positions closer than this along an axis count as the same row or column. */
export const ROW_TOLERANCE = 0.05;

/**
 * Item ids in reading order: rows top to bottom (plan y grows downward), each left to right. Items
 * within `ROW_TOLERANCE` of the row above in y are on that row, so a row, a column and a grid
 * (read row by row) all number the way a person reads the plan. Equal positions keep their given
 * order. Items without a position come last, in their given order.
 */
export function alongRow(items: readonly { id: Id; at: Pt | null }[]): Id[] {
  const placed = items.flatMap((item, index) =>
    item.at ? [{ id: item.id, at: item.at, index }] : [],
  );
  const unplaced = items.filter((item) => !item.at).map((item) => item.id);
  const sorted = [...placed].sort((a, b) => a.at.y - b.at.y || a.index - b.index);
  const rows: (typeof sorted)[] = [];
  for (const p of sorted) {
    const row = rows[rows.length - 1];
    if (row && p.at.y - row[row.length - 1]!.at.y <= ROW_TOLERANCE) row.push(p);
    else rows.push([p]);
  }
  const ordered = rows.flatMap((row) => row.sort((a, b) => a.at.x - b.at.x || a.index - b.index));
  return [...ordered.map((p) => p.id), ...unplaced];
}

/** The devices in the order a template numbers them. */
export function orderDevices(
  floor: FloorRecord,
  devices: readonly Device[],
  order: NamingOrder,
): Device[] {
  if (order === 'selection') return [...devices];
  const marks = deviceMarks(floor.data);
  const ids = alongRow(devices.map((d) => ({ id: d.id, at: marks[d.id]?.at ?? null })));
  const byId = new Map(devices.map((d) => [d.id, d]));
  return ids.map((id) => byId.get(id)!);
}

/**
 * The template to start from: the prefix all labels share (without its trailing digits) and
 * `{n}`, or just `{n}` when they share none.
 */
export function defaultPattern(labels: readonly string[]): string {
  const [first, ...rest] = labels;
  if (first === undefined) return '{n}';
  let prefix = first;
  for (const label of rest) {
    let i = 0;
    while (i < prefix.length && prefix[i] === label[i]) i++;
    prefix = prefix.slice(0, i);
  }
  return `${prefix.replace(/\d+$/, '')}{n}`;
}

/** New labels for the devices in the order given, one template filled with room and floor. */
export function nameDevices(
  floor: FloorRecord,
  ordered: readonly Device[],
  pattern: string,
  counter: LabelCounter,
): { id: Id; label: string }[] {
  const labels = labelSequence(pattern, counter, ordered.length, (i) => {
    const room = deviceRoomName(floor, ordered[i]!);
    return { floor: floor.name, ...(room !== undefined ? { room } : {}) };
  });
  return ordered.map((d, i) => ({ id: d.id, label: labels[i]! }));
}
