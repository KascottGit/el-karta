import {
  addCopies,
  type Device,
  type DeviceCopy,
  type FloorData,
  type Id,
  type Pt,
} from '@el-karta/core';
import { modelStore } from '@/model/store';
import { DEFAULT_TOOL, editorStore } from '@/features/floorplan/editor-store';
import { mouseWorld } from '@/features/floorplan/canvas/mouse-position';
import { selectionDevices } from '@/features/floorplan/canvas/selection';
import type { CanvasContext } from '@/features/floorplan/canvas/extension';
import type { PointerKind } from '@/features/floorplan/canvas/gestures';
import { SNAP_PX } from '@/features/floorplan/snapping/snapping';
import { clipboardStore, setClipboard, setClipboardNotice, setGhostAt } from './clipboard-store';
import { copyAnchor, copyAt, copySite } from './replicate';

export const PASTE_TOOL = 'paste';

type PlanFloor = Pick<FloorData, 'walls' | 'rooms'>;

export interface PastePlan {
  copies: DeviceCopy[];
  /** Originals that have no place at the target: no wall in reach, outside every room. */
  skipped: number;
}

/**
 * The copies a paste makes with the copied set's centre (the middle of its markers' bounding box)
 * on `at`: each original keeps its offset from that centre and is re-sited on `target` by
 * `copySite`, so a wall outlet pasted near another wall lands on that wall. `source` is the floor
 * the originals are on, `target` the floor pasted into; `reach` is in metres.
 */
export function planPaste(
  source: PlanFloor,
  target: PlanFloor,
  originals: readonly Device[],
  at: Pt,
  reach: number,
  newId: () => Id,
): PastePlan {
  const anchored = originals.flatMap((device) => {
    const anchor = copyAnchor(source, device);
    return anchor ? [{ device, anchor }] : [];
  });
  const xs = anchored.map((a) => a.anchor.x);
  const ys = anchored.map((a) => a.anchor.y);
  const centre = {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    y: (Math.min(...ys) + Math.max(...ys)) / 2,
  };
  const copies: DeviceCopy[] = [];
  for (const { device, anchor } of anchored) {
    const site = copySite(
      target,
      device,
      { x: at.x + anchor.x - centre.x, y: at.y + anchor.y - centre.y },
      reach,
    );
    if (site) copies.push(copyAt(device, site, newId));
  }
  return { copies, skipped: originals.length - copies.length };
}

/** The reach, in metres, within which a pasted wall device finds a wall; larger for a fingertip. */
export const pasteReach = (kind: PointerKind, ctx: Pick<CanvasContext, 'pxToWorld'>) =>
  ctx.pxToWorld(SNAP_PX[kind]);

/** The clipboard's devices that still exist, with the floor they are on. */
export function clipboardOriginals() {
  const { clipboard } = clipboardStore.getState();
  const source = clipboard && modelStore.getState().model?.floors[clipboard.floorId];
  if (!clipboard || !source) return null;
  const originals = clipboard.ids.flatMap((id) => source.data.devices[id] ?? []);
  return { source: source.data, originals, copied: clipboard.ids.length };
}

const isCopyable = (d: Device) => d.placement.kind !== 'container';

/** Copies the selected devices (never container children) into the clipboard. */
export function copySelection(floorId: Id) {
  const floor = modelStore.getState().model?.floors[floorId];
  if (!floor) return;
  const devices = selectionDevices(floor, editorStore.getState().selection).filter(isCopyable);
  if (devices.length > 0) setClipboard({ floorId, ids: devices.map((d) => d.id) });
}

export const hasCopyable = (): boolean => {
  const { floorId, selection } = editorStore.getState();
  const floor = floorId ? modelStore.getState().model?.floors[floorId] : undefined;
  return !!floor && selectionDevices(floor, selection).some(isCopyable);
};

const currentSelectionKey = () =>
  editorStore
    .getState()
    .selection.map((s) => s.id)
    .join(',');

/**
 * Pastes the clipboard centred on `at` as one `addCopies` set (one undo step), selects the copies
 * and says over the canvas how many were skipped. Returns whether anything was placed.
 */
export function pasteAt(floorId: Id, at: Pt, reach: number): boolean {
  const target = modelStore.getState().model?.floors[floorId];
  const from = clipboardOriginals();
  if (!target || !from) return false;
  if (from.originals.length === 0) {
    setClipboardNotice({ kind: 'gone', count: 0, selectionKey: currentSelectionKey() });
    return false;
  }
  const newId = () => crypto.randomUUID();
  const { copies, skipped } = planPaste(from.source, target.data, from.originals, at, reach, newId);
  if (copies.length > 0) {
    modelStore.getState().apply(addCopies(floorId, [copies], newId));
    editorStore
      .getState()
      .select(copies.map((c) => ({ collection: 'devices' as const, id: c.device.id })));
  }
  const count = skipped + from.copied - from.originals.length;
  setClipboardNotice(
    count > 0 ? { kind: 'skipped', count, selectionKey: currentSelectionKey() } : null,
  );
  return copies.length > 0;
}

/** Ends the paste tool, back to the select tool. */
export function endPaste() {
  setGhostAt(null);
  const { tool, setTool } = editorStore.getState();
  if (tool === PASTE_TOOL) setTool(DEFAULT_TOOL);
}

/** Starts the paste tool: a ghost follows the pointer (or sits at the view centre) until a tap. */
export function startPaste() {
  if (clipboardStore.getState().clipboard) editorStore.getState().setTool(PASTE_TOOL);
}

/** Ctrl/Cmd + V: at once at the mouse when it is over the canvas, else the paste tool. */
export function pasteAtPointerOrStart(ctx: CanvasContext) {
  const at = mouseWorld();
  if (!at) {
    startPaste();
    return;
  }
  if (!clipboardStore.getState().clipboard) return;
  pasteAt(ctx.floorId, at, pasteReach('mouse', ctx));
  endPaste();
}
