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
 * Item ids read along the longest extent of their positions, then along the other axis: a wide
 * selection is read left to right, a tall one top to bottom (plan y grows downward), and items
 * within `ROW_TOLERANCE` of each other along the first axis are read by the second. Equal
 * positions keep their given order. Items without a position come last, in their given order.
 */
export function alongRow(items: readonly { id: Id; at: Pt | null }[]): Id[] {
  const placed = items.flatMap((item, index) =>
    item.at ? [{ id: item.id, at: item.at, index }] : [],
  );
  const unplaced = items.filter((item) => !item.at).map((item) => item.id);
  if (placed.length === 0) return unplaced;
  const xs = placed.map((p) => p.at.x);
  const ys = placed.map((p) => p.at.y);
  const wide = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys);
  const first = (p: { at: Pt }) => (wide ? p.at.x : p.at.y);
  const second = (p: { at: Pt }) => (wide ? p.at.y : p.at.x);
  const sorted = [...placed].sort((a, b) => first(a) - first(b) || a.index - b.index);
  const groups: (typeof sorted)[] = [];
  for (const p of sorted) {
    const group = groups[groups.length - 1];
    if (group && first(p) - first(group[group.length - 1]!) <= ROW_TOLERANCE) group.push(p);
    else groups.push([p]);
  }
  const ordered = groups.flatMap((g) =>
    g.sort((a, b) => second(a) - second(b) || a.index - b.index),
  );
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
