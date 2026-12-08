import type { Device, FloorRecord, Model } from '@el-karta/core';
import { deviceRoomName } from '@/features/devices/device-selection';
import { deviceTypeName } from '@/features/devices/type-name';
import { joinSummary } from '@/features/floorplan/fields/summary';
import { devicesInCell, gridCells } from './cells';
import type { SearchEntry, SearchProvider } from './search-provider';

const floorsOf = (model: Model): FloorRecord[] =>
  Object.values(model.floors).sort((a, b) => a.sortOrder - b.sortOrder);

/** The device as a result: its label (or type name), then type, floor and room. */
export function deviceEntry(floor: FloorRecord, device: Device, key = device.id): SearchEntry {
  const typeName = deviceTypeName(device);
  const room = deviceRoomName(floor, device);
  return {
    key,
    text: joinSummary([device.label, typeName, room]),
    title: device.label || typeName,
    detail: joinSummary([device.label && typeName, floor.name, room]),
    target: { kind: 'device', deviceId: device.id },
  };
}

/** Devices on the plan; breakers inside a panel belong to the power provider. */
export const deviceSearch: SearchProvider = {
  id: 'devices',
  groupKey: 'search.groups.devices',
  order: 10,
  entries: (model) =>
    floorsOf(model).flatMap((floor) =>
      Object.values(floor.data.devices)
        .filter((d) => d.placement.kind !== 'container')
        .map((d) => deviceEntry(floor, d)),
    ),
};

const areaSearch = (
  collection: 'rooms' | 'zones',
  groupKey: SearchProvider['groupKey'],
  order: number,
): SearchProvider => ({
  id: collection,
  groupKey,
  order,
  entries: (model) =>
    floorsOf(model).flatMap((floor) =>
      Object.values(floor.data[collection])
        .filter((area) => area.name.trim() !== '')
        .map((area) => ({
          key: area.id,
          text: area.name,
          title: area.name,
          detail: floor.name,
          target: { kind: 'item', floorId: floor.id, item: { collection, id: area.id } },
        })),
    ),
});

export const roomSearch = areaSearch('rooms', 'search.groups.rooms', 30);
export const zoneSearch = areaSearch('zones', 'search.groups.zones', 40);

/** A query naming a grid location, such as `C4`: the location on every floor with a grid, and its devices. */
export const cellSearch: SearchProvider = {
  id: 'cells',
  groupKey: 'search.groups.cells',
  order: 50,
  query: (model, query, t) => {
    const wanted = query.replace(/\s+/g, '').toLowerCase();
    if (wanted === '') return [];
    const entries: SearchEntry[] = [];
    for (const floor of floorsOf(model)) {
      const { grid } = floor.data;
      if (!grid) continue;
      const cell = gridCells(grid).find((c) => c.name.toLowerCase() === wanted);
      if (!cell) continue;
      const devices = devicesInCell(floor.data, grid, cell.name);
      entries.push({
        key: `${floor.id}:${cell.name}`,
        text: cell.name,
        title: cell.name,
        detail: joinSummary([floor.name, t('search.cellDevices', { count: devices.length })]),
        target: { kind: 'cell', floorId: floor.id, x: cell.x, y: cell.y },
      });
      for (const id of devices) {
        const device = floor.data.devices[id];
        if (device) entries.push(deviceEntry(floor, device, `${floor.id}:${cell.name}:${id}`));
      }
    }
    return entries;
  },
};
