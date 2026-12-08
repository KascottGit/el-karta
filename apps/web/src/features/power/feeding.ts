import { findDevice, type Device, type Id, type Model } from '@el-karta/core';
import { downstreamOf, isPanel, panelOf, POWER_DOMAIN } from '@el-karta/plugin-power';

export const hasPowerPort = (device: Device, kind: string) =>
  device.ports.some((p) => p.domain === POWER_DOMAIN && p.kind === kind);

/** The panel and every panel it feeds, however deep. */
export function panelsFedBy(model: Model, panelId: Id): Set<Id> {
  const found = new Set<Id>([panelId]);
  for (const id of downstreamOf(model, panelId)) {
    const device = findDevice(model, id)?.device;
    if (device && isPanel(device)) found.add(id);
  }
  return found;
}

/** Whether `breakerId` may feed the panel: it is not in it or in a panel the panel feeds. */
export function mayFeed(
  model: Model,
  panelId: Id,
  breakerId: Id,
  fed = panelsFedBy(model, panelId),
) {
  const home = panelOf(model, breakerId);
  return !home || !fed.has(home.id);
}
