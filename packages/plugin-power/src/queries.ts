import {
  findConnection,
  findDevice,
  indexModel,
  type Connection,
  type Device,
  type Id,
  type Model,
} from '@el-karta/core';
import { panelSlotCount } from './containers.ts';
import { isPanelType, POWER_DOMAIN, POWER_KINDS, POWER_PORTS, type PowerKind } from './types.ts';

export interface Link {
  connection: Connection;
  /** The device at the other end. */
  device: Device;
}

const portOf = (device: Device, kind: string) =>
  device.ports.find((p) => p.kind === kind && p.domain === POWER_DOMAIN);

const isPowerKind = (connection: Connection, kinds: readonly PowerKind[]) =>
  connection.domain === POWER_DOMAIN && (kinds as readonly string[]).includes(connection.kind);

/** Connections of `kinds` at the device's port of `portKind`, with the device at the other end. */
export function linksAt(
  model: Model,
  deviceId: Id,
  portKind: string,
  kinds: readonly PowerKind[],
): Link[] {
  const device = findDevice(model, deviceId)?.device;
  const port = device && portOf(device, portKind);
  if (!port) return [];
  const index = indexModel(model);
  const links: Link[] = [];
  for (const connectionId of index.connectionsByPort.get(port.id) ?? []) {
    const connection = findConnection(model, connectionId);
    if (!connection || !isPowerKind(connection, kinds)) continue;
    const otherPort = connection.toPortId === port.id ? connection.fromPortId : connection.toPortId;
    if (otherPort === port.id) continue;
    const owner = index.portOwner.get(otherPort);
    const other = owner === undefined ? undefined : findDevice(model, owner)?.device;
    if (other) links.push({ connection, device: other });
  }
  return links;
}

const POWER_SUPPLY: readonly PowerKind[] = [POWER_KINDS.circuit, POWER_KINDS.feeder];

/** Everything feeding the device's `power-in`: normally one breaker or junction box. */
export const sourcesOf = (model: Model, deviceId: Id): Link[] =>
  linksAt(model, deviceId, POWER_PORTS.powerIn, POWER_SUPPLY);

/** The breaker or junction box feeding the device, or null when it has none. */
export const sourceOf = (model: Model, deviceId: Id): Link | null =>
  sourcesOf(model, deviceId)[0] ?? null;

/** What a breaker or junction box feeds through its `power-out`. */
export const loadsOf = (model: Model, sourceId: Id): Link[] =>
  linksAt(model, sourceId, POWER_PORTS.powerOut, POWER_SUPPLY);

/** The lights a switch controls. */
export const controls = (model: Model, switchId: Id): Link[] =>
  linksAt(model, switchId, POWER_PORTS.controlOut, [POWER_KINDS.control]);

/** The switches that control a light. */
export const controlledBy = (model: Model, lightId: Id): Link[] =>
  linksAt(model, lightId, POWER_PORTS.controlIn, [POWER_KINDS.control]);

const slotOf = (device: Device) =>
  device.placement.kind === 'container' ? device.placement.slot : Number.POSITIVE_INFINITY;

/** The devices in a panel's slots, by slot. */
export function breakersOf(model: Model, panelId: Id): Device[] {
  const children = indexModel(model).children.get(panelId) ?? [];
  return children
    .map((id) => findDevice(model, id)?.device)
    .filter((d): d is Device => d !== undefined)
    .sort((a, b) => slotOf(a) - slotOf(b));
}

/** The panel a breaker sits in, or undefined. */
export function panelOf(model: Model, breakerId: Id): Device | undefined {
  const placement = findDevice(model, breakerId)?.device.placement;
  if (placement?.kind !== 'container') return undefined;
  const parent = findDevice(model, placement.parentId)?.device;
  return parent && isPanel(parent) ? parent : undefined;
}

export const isPanel = (device: Pick<Device, 'domain' | 'type'>) =>
  device.domain === POWER_DOMAIN && isPanelType(device.type);

export interface PanelSlots {
  count: number;
  /** The device in each position, if any; several when a slot is taken twice. */
  bySlot: ReadonlyMap<number, readonly Device[]>;
}

export function panelSlots(model: Model, panelId: Id): PanelSlots {
  const panel = findDevice(model, panelId)?.device;
  const children = breakersOf(model, panelId);
  const bySlot = new Map<number, Device[]>();
  for (const child of children) {
    if (child.placement.kind !== 'container') continue;
    const list = bySlot.get(child.placement.slot);
    if (list) list.push(child);
    else bySlot.set(child.placement.slot, [child]);
  }
  return { count: panel ? panelSlotCount(panel, children) : 0, bySlot };
}

/** The lowest position with nothing in it. */
export function firstFreeSlot(model: Model, panelId: Id): number {
  const { bySlot } = panelSlots(model, panelId);
  let slot = 0;
  while (bySlot.has(slot)) slot++;
  return slot;
}

export interface PanelNode {
  panel: Device;
  floorId: Id;
  breakerCount: number;
  /** The breaker in the parent panel that feeds this one. */
  feeder?: Device;
  children: PanelNode[];
}

export interface PanelTree {
  /** Main panels, each with the sub-panels it feeds. */
  roots: PanelNode[];
  /** Sub-panels no panel's breaker feeds, with what they feed in turn. */
  unfed: PanelNode[];
}

/**
 * Every panel as a tree: main panels at the root, a sub-panel under the panel whose breaker feeds
 * it. A sub-panel fed in a loop shows once, under the first panel reached.
 */
export function panelTree(model: Model): PanelTree {
  const panels: { panel: Device; floorId: Id }[] = [];
  for (const floor of Object.values(model.floors)) {
    for (const device of Object.values(floor.data.devices)) {
      if (isPanel(device)) panels.push({ panel: device, floorId: floor.id });
    }
  }
  const parentOf = new Map<Id, { parent: Id; feeder: Device }>();
  for (const { panel } of panels) {
    const source = sourceOf(model, panel.id);
    const parent = source ? panelOf(model, source.device.id) : undefined;
    if (source && parent) parentOf.set(panel.id, { parent: parent.id, feeder: source.device });
  }
  const childrenOf = new Map<Id, { panel: Device; floorId: Id }[]>();
  for (const entry of panels) {
    const parent = parentOf.get(entry.panel.id)?.parent;
    if (parent === undefined) continue;
    const list = childrenOf.get(parent);
    if (list) list.push(entry);
    else childrenOf.set(parent, [entry]);
  }
  const placed = new Set<Id>();
  const node = ({ panel, floorId }: { panel: Device; floorId: Id }): PanelNode => {
    placed.add(panel.id);
    const feeder = parentOf.get(panel.id)?.feeder;
    return {
      panel,
      floorId,
      breakerCount: indexModel(model).children.get(panel.id)?.length ?? 0,
      ...(feeder ? { feeder } : {}),
      children: (childrenOf.get(panel.id) ?? [])
        .filter((child) => !placed.has(child.panel.id))
        .sort(byLabel)
        .map(node),
    };
  };
  const roots = panels
    .filter(({ panel }) => panel.type === 'main_panel')
    .sort(byLabel)
    .map(node);
  const unfed = panels
    .filter(({ panel }) => panel.type !== 'main_panel' && !parentOf.has(panel.id))
    .sort(byLabel)
    .map(node);
  // Panels only reachable through a feeding loop.
  for (const entry of panels.sort(byLabel)) {
    if (!placed.has(entry.panel.id)) unfed.push(node(entry));
  }
  return { roots, unfed };
}

const byLabel = (a: { panel: Device }, b: { panel: Device }) =>
  a.panel.label.localeCompare(b.panel.label, 'sv', { numeric: true });

/**
 * Everything the device powers, however deep: a panel's breakers, what a breaker or junction box
 * feeds, and so on down. Feeding the device from any of them would close a loop.
 */
export function downstreamOf(model: Model, deviceId: Id): Set<Id> {
  const found = new Set<Id>();
  const queue = [deviceId];
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    const reached = [...breakersOf(model, next), ...loadsOf(model, next).map((l) => l.device)];
    for (const device of reached) {
      if (device.id === deviceId || found.has(device.id)) continue;
      found.add(device.id);
      queue.push(device.id);
    }
  }
  return found;
}
