import { deviceRoomId, findDevice, type Device, type Id, type Model } from '@el-karta/core';
import { isPanel, loadsOf, panelSlots } from './queries.ts';
import { PowerProps, type BreakerProps } from './types.ts';

export interface CircuitLoad {
  device: Device;
  floorId: Id;
}

/** One line of a panel's gruppförteckning: a slot, and its breaker if it has one. */
export interface CircuitRow {
  slot: number;
  breaker: Device | null;
  /** The breaker's props that pass the schema; empty for a free slot. */
  props: BreakerProps;
  /** What the breaker feeds, through junction boxes; a panel it feeds is one load. */
  loads: CircuitLoad[];
  /** Names of the rooms its loads are in, sorted, without repeats. */
  rooms: string[];
  /** Names of the floors its loads are on, in floor order. */
  floors: string[];
}

const svSort = (a: string, b: string) => a.localeCompare(b, 'sv', { numeric: true });

function circuitLoads(model: Model, breakerId: Id): CircuitLoad[] {
  const loads: CircuitLoad[] = [];
  const seen = new Set<Id>([breakerId]);
  const queue = [breakerId];
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    for (const { device } of loadsOf(model, next)) {
      if (seen.has(device.id)) continue;
      seen.add(device.id);
      const floorId = findDevice(model, device.id)?.floor.id;
      if (floorId !== undefined) loads.push({ device, floorId });
      if (!isPanel(device)) queue.push(device.id);
    }
  }
  return loads;
}

function row(model: Model, slot: number, breaker: Device | null): CircuitRow {
  const parsed = breaker ? PowerProps.breaker.safeParse(breaker.props) : undefined;
  const loads = breaker ? circuitLoads(model, breaker.id) : [];
  const rooms = new Set<string>();
  const floorIds = new Set<Id>();
  for (const { device, floorId } of loads) {
    floorIds.add(floorId);
    const roomId = deviceRoomId(device);
    const name = roomId === undefined ? undefined : model.floors[floorId]?.data.rooms[roomId]?.name;
    if (name) rooms.add(name);
  }
  const floors = [...floorIds]
    .map((id) => model.floors[id])
    .filter((f) => f !== undefined)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((f) => f.name);
  return {
    slot,
    breaker,
    props: parsed?.success ? parsed.data : {},
    loads,
    rooms: [...rooms].sort(svSort),
    floors,
  };
}

/** Every slot of a panel in order, free ones included; a slot taken twice gives two rows. */
export function circuitRows(model: Model, panelId: Id): CircuitRow[] {
  const { count, bySlot } = panelSlots(model, panelId);
  const last = Math.max(count - 1, ...bySlot.keys());
  const rows: CircuitRow[] = [];
  for (let slot = 0; slot <= last; slot++) {
    const breakers = bySlot.get(slot);
    if (!breakers?.length) rows.push(row(model, slot, null));
    else for (const breaker of breakers) rows.push(row(model, slot, breaker));
  }
  return rows;
}
