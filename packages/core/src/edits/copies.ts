import type { Draft } from 'immer';
import { findConnection, indexModel } from '../model.ts';
import type { Connection, Device, Id, Model, Placement } from '../schemas/index.ts';
import { EditError, type Edit } from './apply.ts';

/** Where a copy goes. Container placements are not allowed: container children are never copied. */
export interface CopySite {
  placement: Exclude<Placement, { kind: 'container' }>;
  roomId?: Id | undefined;
}

/**
 * A copy of `original` at `site` with id `id` and fresh port ids, its ports in the original's order.
 * It keeps type, label, count and props; zone, photos and provenance are the copy's own.
 */
export function copyDevice(original: Device, id: Id, site: CopySite, newId: () => Id): Device {
  return {
    id,
    domain: original.domain,
    type: original.type,
    label: original.label,
    ...(site.roomId === undefined ? {} : { roomId: site.roomId }),
    placement: site.placement,
    ...(original.count === undefined ? {} : { count: original.count }),
    props: { ...original.props },
    ports: original.ports.map((port) => ({ ...port, id: newId() })),
    provenance: { status: 'manual' },
  };
}

/** A copy and the device it was copied from. */
export interface DeviceCopy {
  from: Id;
  device: Device;
}

/**
 * Stores copies on `floorId` in one edit. Each entry of `sets` is one copy of a set of originals (a
 * paste is one set; a row of 40 copies of a light is 40 sets of one). Within a set:
 * - a connection into an original from a device outside the set is repeated into its copy from
 *   the same port, so a copied light is on the same breaker and switch;
 * - a connection between two originals of the set is repeated between their copies;
 * - a connection out of an original to a device outside the set is not copied.
 * Copied connections carry no route: nobody has seen where the copy's cable runs.
 */
export const addCopies =
  (floorId: Id, sets: readonly (readonly DeviceCopy[])[], newId: () => Id): Edit =>
  (draft, base) => {
    const index = indexModel(base);
    const floor = draft.floors[floorId];
    if (!floor) throw new EditError(`Unknown floor ${floorId}`);
    const added = new Set<Id>();
    for (const set of sets) {
      const portMap = new Map<Id, Id>();
      const originals = new Set<Id>();
      for (const { from, device } of set) {
        const original = index.deviceFloor.has(from)
          ? base.floors[index.deviceFloor.get(from)!]?.data.devices[from]
          : undefined;
        if (!original) throw new EditError(`Unknown device ${from}`);
        if (device.placement.kind === 'container')
          throw new EditError(`Copy ${device.id} is in a container`);
        if (device.ports.length !== original.ports.length)
          throw new EditError(`Copy ${device.id} does not have the ports of ${from}`);
        if (index.deviceFloor.has(device.id) || added.has(device.id))
          throw new EditError(`Device ${device.id} already exists`);
        added.add(device.id);
        originals.add(from);
        original.ports.forEach((port, i) => portMap.set(port.id, device.ports[i]!.id));
        floor.data.devices[device.id] = device;
      }
      for (const from of originals) {
        const original = base.floors[index.deviceFloor.get(from)!]!.data.devices[from]!;
        for (const port of original.ports) {
          for (const connectionId of index.connectionsByPort.get(port.id) ?? []) {
            const connection = findConnection(base, connectionId);
            if (!connection || connection.toPortId !== port.id) continue;
            const fromOwner = index.portOwner.get(connection.fromPortId);
            if (fromOwner === undefined) continue;
            const internal = originals.has(fromOwner);
            const fromPortId = internal
              ? portMap.get(connection.fromPortId)!
              : connection.fromPortId;
            const fromFloor = internal ? floorId : index.deviceFloor.get(fromOwner);
            if (fromFloor === undefined) continue;
            storeConnection(draft, floorId, fromFloor, {
              id: newId(),
              domain: connection.domain,
              kind: connection.kind,
              fromPortId,
              toPortId: portMap.get(port.id)!,
              provenance: { status: 'manual' },
            });
          }
        }
      }
    }
  };

function storeConnection(draft: Draft<Model>, toFloor: Id, fromFloor: Id, connection: Connection) {
  if (fromFloor === toFloor) draft.floors[toFloor]!.data.connections[connection.id] = connection;
  else draft.project.data.crossFloorConnections[connection.id] = connection;
}
