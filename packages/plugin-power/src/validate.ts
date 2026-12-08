import {
  connectionsOf,
  devicesOf,
  type Device,
  type Id,
  type Issue,
  type Model,
} from '@el-karta/core';
import {
  isPanelType,
  POWER_DOMAIN,
  POWER_KINDS,
  POWER_PORTS,
  PHASES,
  SWITCHED_LIGHT_TYPES,
  type Phase,
} from './types.ts';

/** Phase imbalance is reported above this share of the heaviest phase, and above `MIN_IMBALANCE_A`. */
export const IMBALANCE_SHARE = 0.3;
export const MIN_IMBALANCE_A = 16;

const isPhase = (value: unknown): value is Phase => PHASES.includes(value as Phase);

const isLight = (type: string) => (SWITCHED_LIGHT_TYPES as readonly string[]).includes(type);

/**
 * The power rules in one pass over the connections and one over the devices. Everything with a
 * `power-in` that is not a panel is a load and needs a source; main panels are fed from outside the
 * model and sub-panels are checked for a feeder instead.
 */
export function validatePower(model: Model): Issue[] {
  const incoming = new Map<Id, number>();
  const controlled = new Set<Id>();
  for (const [connection] of connectionsOf(model)) {
    if (connection.domain !== POWER_DOMAIN) continue;
    if (connection.kind === POWER_KINDS.control) controlled.add(connection.toPortId);
    else if (connection.kind === POWER_KINDS.circuit || connection.kind === POWER_KINDS.feeder) {
      incoming.set(connection.toPortId, (incoming.get(connection.toPortId) ?? 0) + 1);
    }
  }

  const issues: Issue[] = [];
  const panelFloor = new Map<Id, Id>();
  const breakers: { device: Device; floorId: Id }[] = [];
  for (const [device, floor] of devicesOf(model)) {
    if (device.domain !== POWER_DOMAIN) continue;
    if (device.type === 'breaker') {
      breakers.push({ device, floorId: floor.id });
      continue;
    }
    const at = { ids: [device.id], floorId: floor.id };
    if (isPanelType(device.type)) panelFloor.set(device.id, floor.id);
    const powerIn = device.ports.find((p) => p.kind === POWER_PORTS.powerIn);
    if (powerIn) {
      const sources = incoming.get(powerIn.id) ?? 0;
      if (sources > 1) issues.push({ code: 'power.multiple-sources', severity: 'error', ...at });
      else if (sources === 0 && device.type === 'sub_panel') {
        issues.push({ code: 'power.panel-no-feeder', severity: 'warning', ...at });
      } else if (sources === 0 && device.type !== 'main_panel') {
        issues.push({ code: 'power.unassigned', severity: 'warning', ...at });
      }
    }
    if (isLight(device.type)) {
      const controlIn = device.ports.find((p) => p.kind === POWER_PORTS.controlIn);
      if (!controlIn || !controlled.has(controlIn.id)) {
        issues.push({ code: 'power.light-no-switch', severity: 'info', ...at });
      }
    }
  }

  const load = new Map<Id, Record<Phase, number>>();
  for (const { device, floorId } of breakers) {
    const { placement } = device;
    if (placement.kind !== 'container' || !panelFloor.has(placement.parentId)) {
      issues.push({
        code: 'power.breaker-not-in-panel',
        severity: 'error',
        ids: [device.id],
        floorId,
      });
      continue;
    }
    // Read directly: parsing every breaker with Zod took most of the pass, and a malformed prop is
    // already reported as `device.props-invalid`.
    const { rating, phase, poles } = device.props;
    if (poles === 3 || typeof rating !== 'number' || !isPhase(phase)) continue;
    const sums = load.get(placement.parentId) ?? { L1: 0, L2: 0, L3: 0 };
    sums[phase] += rating;
    load.set(placement.parentId, sums);
  }
  for (const [panelId, sums] of load) {
    const amps = PHASES.map((p) => sums[p]);
    const max = Math.max(...amps);
    const spread = max - Math.min(...amps);
    if (spread <= MIN_IMBALANCE_A || spread <= max * IMBALANCE_SHARE) continue;
    const floorId = panelFloor.get(panelId);
    issues.push({
      code: 'power.phase-imbalance',
      severity: 'warning',
      ids: [panelId],
      ...(floorId ? { floorId } : {}),
      params: { l1: sums.L1, l2: sums.L2, l3: sums.L3 },
    });
  }
  return issues;
}
