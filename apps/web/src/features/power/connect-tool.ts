import {
  findDevice,
  type Device,
  type FloorData,
  type Id,
  type Model,
  type Pt,
} from '@el-karta/core';
import {
  breakersOf,
  controls,
  isPanel,
  loadsOf,
  panelOf,
  POWER_DOMAIN,
  POWER_PORTS,
  toggleMember,
  type Link,
} from '@el-karta/plugin-power';
import { Cable } from 'lucide-react';
import { modelStore } from '@/model/store';
import type { CanvasContext, Tool } from '@/features/floorplan/canvas/extension';
import type { SelectionItem } from '@/features/floorplan/canvas/selection';
import { DEFAULT_TOOL, editorStore } from '@/features/floorplan/editor-store';
import { deviceMarks } from '@/features/devices/device-marks';
import { openBreaker } from './breaker-view-store';
import {
  CONNECT_TOOL,
  connectStore,
  showRefusal,
  type ConnectRefusal,
  type ConnectSource,
} from './connect-store';

const newUuid = () => crypto.randomUUID();

export const hasPowerPort = (device: Device, kind: string) =>
  device.ports.some((p) => p.domain === POWER_DOMAIN && p.kind === kind);

/**
 * The panel and every panel it feeds, through its breakers, however deep. Feeding any of them from
 * one of their own breakers would close a loop.
 */
export function panelsFedBy(model: Model, panelId: Id): Set<Id> {
  const found = new Set<Id>([panelId]);
  const queue = [panelId];
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    for (const breaker of breakersOf(model, next)) {
      for (const { device } of loadsOf(model, breaker.id)) {
        if (isPanel(device) && !found.has(device.id)) {
          found.add(device.id);
          queue.push(device.id);
        }
      }
    }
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

/** The devices connected to the source: what a breaker feeds, or the lights a switch controls. */
export const membersOf = (model: Model, source: ConnectSource): Link[] =>
  source.kind === 'control' ? controls(model, source.id) : loadsOf(model, source.id);

/** Why a tap on `device` cannot connect it to the source, or null when it can. */
export function refusalFor(
  model: Model,
  source: ConnectSource,
  device: Device,
): ConnectRefusal | null {
  if (device.id === source.id) return 'source';
  // Whatever is connected already can always be removed.
  if (membersOf(model, source).some((link) => link.device.id === device.id)) return null;
  if (source.kind === 'control') {
    return hasPowerPort(device, POWER_PORTS.controlIn) ? null : 'noControlIn';
  }
  if (!hasPowerPort(device, POWER_PORTS.powerIn)) return 'noPowerIn';
  if (!isPanel(device)) return null;
  if (device.type === 'main_panel') return 'mainPanel';
  if (panelOf(model, source.id)?.id === device.id) return 'ownPanel';
  return mayFeed(model, device.id, source.id) ? null : 'feedsSource';
}

/** The source a tap on a device starts the tool from, when it was started from the toolbar. */
function sourceFor(device: Device): ConnectSource | null {
  if (hasPowerPort(device, POWER_PORTS.controlOut)) return { id: device.id, kind: 'control' };
  if (hasPowerPort(device, POWER_PORTS.powerOut)) return { id: device.id, kind: 'circuit' };
  return null;
}

export interface ConnectRings {
  members: Pt[];
  source: Pt | null;
}

/** Where the source and its members are drawn on this floor; the others are on other floors. */
export function connectRings(model: Model, floor: FloorData, source: ConnectSource): ConnectRings {
  const marks = deviceMarks(floor);
  return {
    members: membersOf(model, source).flatMap(({ device }) => marks[device.id]?.at ?? []),
    source: marks[source.id]?.at ?? null,
  };
}

/**
 * A tap on a device: toggles its membership of the source in one edit (a device fed by another
 * breaker moves here), or says why it cannot.
 */
export function tapDevice(deviceId: Id) {
  const model = modelStore.getState().model;
  const device = model && findDevice(model, deviceId)?.device;
  if (!model || !device) return;
  const { source } = connectStore.getState();
  if (!source || !findDevice(model, source.id)) {
    const picked = sourceFor(device);
    connectStore.setState({ source: picked });
    showRefusal(picked ? null : 'noSource');
    return;
  }
  const refusal = refusalFor(model, source, device);
  showRefusal(refusal);
  if (refusal) return;
  modelStore.getState().apply(toggleMember(source.id, device.id, source.kind, newUuid));
}

/** Starts the tool from a breaker ("Lägg till enheter") or a switch ("Välj lampor"). */
export function startConnect(source: ConnectSource) {
  const editor = editorStore.getState();
  editor.select([]);
  editor.setTool(CONNECT_TOOL);
  connectStore.setState({ source });
  showRefusal(null);
}

/**
 * "Klar" and Escape: ends the tool and selects the source again, on its own floor. A breaker
 * cannot be selected on the plan, so its panel is, with the breaker open in the panel's side panel.
 */
export function finishConnect(ctx: CanvasContext) {
  const { source } = connectStore.getState();
  const editor = editorStore.getState();
  editor.setTool(DEFAULT_TOOL);
  const model = modelStore.getState().model;
  const found = source && model ? findDevice(model, source.id) : undefined;
  if (!model || !found) return;
  const panel = panelOf(model, found.device.id);
  const selection: SelectionItem[] = [{ collection: 'devices', id: (panel ?? found.device).id }];
  if (panel) openBreaker(panel.id, found.device.id);
  if (found.floor.id === editor.floorId) editor.select(selection);
  else ctx.openFloor(found.floor.id, selection);
}

/**
 * Connects devices to one source, a tap at a time: started from a breaker it feeds the tapped
 * devices (`circuit`, or `feeder` for a sub-panel), started from a switch it controls the tapped
 * lights. A tap on a member removes it. The source stays across floor switches, so devices on any
 * floor can be added; "Klar" or Escape ends it.
 */
export const connectTool: Tool = {
  id: CONNECT_TOOL,
  label: 'power.connect.tool',
  icon: Cable,
  group: 'devices',
  order: 42,
  onTap: (p, ctx) => {
    const hit = ctx.itemAt(p.screen, p.kind);
    if (hit?.collection === 'devices') tapDevice(hit.id);
  },
  onKeyDown: (e, ctx) => {
    if (e.key !== 'Escape') return false;
    finishConnect(ctx);
    return true;
  },
  onDeactivate: () => {
    showRefusal(null);
  },
};
