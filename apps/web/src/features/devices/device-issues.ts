import type { Device, FloorRecord, Id, Issue, Model } from '@el-karta/core';
import { projectIssuesOn } from '@/features/floorplan/validation/project-issues';
import { floorIssues } from '@/features/floorplan/validation/floor-issues';
import { worstSeverity } from '@/features/floorplan/validation/severity';
import { deviceAppearance, type DeviceTint } from './appearance';

/** Floor validator codes about a device: its placement and the room and zone it refers to. */
export const DEVICE_ISSUE_CODES = [
  'device.room-missing',
  'device.zone-missing',
  'placement.wall-missing',
  'placement.offset-beyond-wall',
  'placement.room-missing',
  'placement.parent-missing',
  'placement.container-cycle',
  'placement.outside-room',
  'placement.slot-taken',
] as const;
export type DeviceIssueCode = (typeof DEVICE_ISSUE_CODES)[number];

export type DeviceIssue = Issue;

const isDeviceIssue = (issue: Issue) =>
  (DEVICE_ISSUE_CODES as readonly string[]).includes(issue.code);

/** Both devices of a taken slot; otherwise the first id (the others are the wall, room or zone). */
const devicesOf = (issue: Issue): readonly (Id | undefined)[] =>
  issue.code === 'placement.slot-taken' ? issue.ids : [issue.ids[0]];

const cache = new WeakMap<FloorRecord['data'], ReadonlyMap<Id, readonly DeviceIssue[]>>();

/** The validator's issues about each device on the floor, keyed by device id. Cached per floor data. */
export function deviceIssues(floor: FloorRecord): ReadonlyMap<Id, readonly DeviceIssue[]> {
  const cached = cache.get(floor.data);
  if (cached) return cached;
  const byDevice = new Map<Id, DeviceIssue[]>();
  for (const issue of floorIssues(floor)) {
    if (!isDeviceIssue(issue)) continue;
    for (const id of devicesOf(issue)) {
      if (id === undefined || !(id in floor.data.devices)) continue;
      const list = byDevice.get(id);
      if (list) list.push(issue);
      else byDevice.set(id, [issue]);
    }
  }
  cache.set(floor.data, byDevice);
  return byDevice;
}

const onModel = new WeakMap<Model, Map<Id, ReadonlyMap<Id, readonly DeviceIssue[]>>>();

/**
 * `deviceIssues` plus the project-wide issues shown on the floor (power rules, connections, plugin
 * checks), by every device of the floor they name. The two sets share no codes, so nothing counts
 * twice. Memoised on the model and floor; the project-wide run is shared with `projectIssuesOn`.
 */
export function deviceIssuesOn(model: Model, floorId: Id): ReadonlyMap<Id, readonly DeviceIssue[]> {
  const floor = model.floors[floorId];
  if (!floor) return new Map();
  let floors = onModel.get(model);
  if (!floors)
    onModel.set(model, (floors = new Map<Id, ReadonlyMap<Id, readonly DeviceIssue[]>>()));
  const cached = floors.get(floorId);
  if (cached) return cached;
  const merged = new Map<Id, DeviceIssue[]>();
  for (const [id, list] of deviceIssues(floor)) merged.set(id, [...list]);
  for (const issue of projectIssuesOn(model, floorId)) {
    for (const id of new Set(issue.ids)) {
      if (!(id in floor.data.devices)) continue;
      const list = merged.get(id);
      if (list) list.push(issue);
      else merged.set(id, [issue]);
    }
  }
  floors.set(floorId, merged);
  return merged;
}

/** What a device is drawn in, on the plan and in 3D: its worst issue's colour, or its own. */
export const deviceTint = (
  issues: ReadonlyMap<Id, readonly DeviceIssue[]>,
  device: Pick<Device, 'id' | 'domain' | 'type'>,
): DeviceTint => worstSeverity(issues.get(device.id)) ?? deviceAppearance(device).tone;
