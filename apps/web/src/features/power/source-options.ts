import { findDevice, type Device, type Id, type Model } from '@el-karta/core';
import {
  breakersOf,
  isPanel,
  panelTree,
  POWER_PORTS,
  type PanelNode,
} from '@el-karta/plugin-power';
import { hasPowerPort, panelsFedBy } from './connect-tool';
import type { PowerDevice } from './power-edits';

export interface BreakerGroup {
  panel: Device;
  floorName: string;
  breakers: Device[];
}

function* walk(nodes: readonly PanelNode[]): Generator<PanelNode> {
  for (const node of nodes) {
    yield node;
    yield* walk(node.children);
  }
}

/**
 * Every breaker a source picker offers for the devices, grouped by panel in the order of the panel
 * tree. A selected panel is not offered its own breakers or those of any panel it feeds, which
 * would close a feeding loop.
 */
export function sourceGroups(model: Model, deviceIds: readonly Id[]): BreakerGroup[] {
  const excluded = new Set<Id>();
  for (const id of deviceIds) {
    const device = findDevice(model, id)?.device;
    if (device && isPanel(device)) for (const p of panelsFedBy(model, id)) excluded.add(p);
  }
  const tree = panelTree(model);
  const groups: BreakerGroup[] = [];
  for (const { panel, floorId } of walk([...tree.roots, ...tree.unfed])) {
    if (excluded.has(panel.id)) continue;
    const breakers = breakersOf(model, panel.id);
    if (breakers.length === 0) continue;
    groups.push({ panel, floorName: model.floors[floorId]?.name ?? '', breakers });
  }
  return groups;
}

/** Whether the devices can be given a source here: all take power, and none is a main panel. */
export const takesSource = (devices: readonly PowerDevice[]): boolean =>
  devices.length > 0 &&
  devices.every((d) => d.type !== 'main_panel' && hasPowerPort(d, POWER_PORTS.powerIn));
