import {
  addConnection,
  addDevice,
  combine,
  EditError,
  fillLabel,
  findDevice,
  removeConnection,
  updateDevice,
  type Connection,
  type Device,
  type Edit,
  type Id,
  type Model,
} from '@el-karta/core';
import { breakerLabelTemplate } from './containers.ts';
import {
  breakersOf,
  controls,
  firstFreeSlot,
  isPanel,
  panelSlots,
  sourceOf,
  sourcesOf,
} from './queries.ts';
import { POWER_DOMAIN, POWER_KINDS, POWER_PORTS, type BreakerProps } from './types.ts';

/** Makes ids for the connections and devices an edit adds. */
export type NewId = () => Id;

const MANUAL = { status: 'manual' } as const;

const deviceIn = (model: Model, id: Id): Device => {
  const device = findDevice(model, id)?.device;
  if (!device) throw new EditError(`Unknown device ${id}`);
  return device;
};

const portId = (device: Device, kind: string): Id => {
  const port = device.ports.find((p) => p.kind === kind && p.domain === POWER_DOMAIN);
  if (!port) throw new EditError(`${device.type} ${device.id} has no ${kind} port`);
  return port.id;
};

const connection = (kind: string, fromPortId: Id, toPortId: Id, newId: NewId): Connection => ({
  id: newId(),
  domain: POWER_DOMAIN,
  kind,
  fromPortId,
  toPortId,
  provenance: MANUAL,
});

/**
 * Gives each device `sourceId` (a breaker or junction box) as its only source, or none with null,
 * in one edit. A panel is fed by a `feeder`, anything else by a `circuit`.
 */
export const setSource =
  (deviceIds: readonly Id[], sourceId: Id | null, newId: NewId): Edit =>
  (draft, base) => {
    const from = sourceId === null ? null : portId(deviceIn(base, sourceId), POWER_PORTS.powerOut);
    const edits: Edit[] = [];
    for (const id of new Set(deviceIds)) {
      const device = deviceIn(base, id);
      const to = portId(device, POWER_PORTS.powerIn);
      for (const { connection: old } of sourcesOf(base, id)) edits.push(removeConnection(old.id));
      if (from === null) continue;
      const kind = isPanel(device) ? POWER_KINDS.feeder : POWER_KINDS.circuit;
      edits.push(addConnection(connection(kind, from, to, newId)));
    }
    combine(...edits)(draft, base);
  };

/**
 * One tap of the connect tool: with `circuit`, the device leaves `sourceId` if fed by it, otherwise
 * moves to it from any other source; with `control`, the light is added to or removed from the switch.
 */
export const toggleMember =
  (sourceId: Id, deviceId: Id, kind: 'circuit' | 'control', newId: NewId): Edit =>
  (draft, base) => {
    if (kind === 'circuit') {
      const current = sourceOf(base, deviceId)?.device.id;
      setSource([deviceId], current === sourceId ? null : sourceId, newId)(draft, base);
      return;
    }
    const existing = controls(base, sourceId).find((link) => link.device.id === deviceId);
    if (existing) {
      removeConnection(existing.connection.id)(draft, base);
      return;
    }
    const from = portId(deviceIn(base, sourceId), POWER_PORTS.controlOut);
    const to = portId(deviceIn(base, deviceId), POWER_PORTS.controlIn);
    addConnection(connection(POWER_KINDS.control, from, to, newId))(draft, base);
  };

/** `C-F3`, or just `F3` while the panel has no name. */
export const breakerLabel = (panel: Device, slot: number) =>
  panel.label.trim() === ''
    ? `F${String(slot + 1)}`
    : fillLabel(breakerLabelTemplate.pattern, { n: slot + 1, parent: panel.label });

/** A breaker for `slot` of `panel`, named after the panel and slot (`C-F3`) unless `label` is given. */
export const newBreaker = (
  panel: Device,
  slot: number,
  breakerId: Id,
  newId: NewId,
  props: BreakerProps = {},
  label?: string,
): Device => ({
  id: breakerId,
  domain: POWER_DOMAIN,
  type: 'breaker',
  label: label ?? breakerLabel(panel, slot),
  placement: { kind: 'container', parentId: panel.id, slot },
  props,
  ports: [{ id: newId(), domain: POWER_DOMAIN, kind: POWER_PORTS.powerOut }],
  provenance: MANUAL,
});

/** A new breaker in the panel's first free slot, named after the panel and slot (`C-F3`). */
export const addBreaker =
  (panelId: Id, breakerId: Id, newId: NewId, props: BreakerProps = {}): Edit =>
  (draft, base) => {
    const found = findDevice(base, panelId);
    if (!found || !isPanel(found.device)) throw new EditError(`Unknown panel ${panelId}`);
    const slot = firstFreeSlot(base, panelId);
    addDevice(found.floor.id, newBreaker(found.device, slot, breakerId, newId, props))(draft, base);
  };

/** Moves a breaker to another slot of its panel; a breaker already there takes the old slot. */
export const moveBreaker =
  (breakerId: Id, slot: number): Edit =>
  (draft, base) => {
    const { placement } = deviceIn(base, breakerId);
    if (placement.kind !== 'container')
      throw new EditError(`Breaker ${breakerId} is not in a panel`);
    if (!Number.isInteger(slot) || slot < 0) throw new EditError(`Invalid slot ${slot}`);
    if (slot === placement.slot) return;
    const edits = [updateDevice(breakerId, { placement: { ...placement, slot } })];
    for (const other of panelSlots(base, placement.parentId).bySlot.get(slot) ?? []) {
      edits.push(updateDevice(other.id, { placement: { ...placement, slot: placement.slot } }));
    }
    combine(...edits)(draft, base);
  };

/** Renames every breaker of the panel from the template, by its slot. */
export const renumberBreakers =
  (panelId: Id): Edit =>
  (draft, base) => {
    const panel = deviceIn(base, panelId);
    const edits: Edit[] = [];
    for (const breaker of breakersOf(base, panelId)) {
      if (breaker.placement.kind !== 'container') continue;
      const label = breakerLabel(panel, breaker.placement.slot);
      if (label !== breaker.label) edits.push(updateDevice(breaker.id, { label }));
    }
    combine(...edits)(draft, base);
  };
