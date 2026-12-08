import type { Snap } from '@el-karta/core';
import { Layers } from 'lucide-react';
import { modelStore } from '@/model/store';
import type { CanvasContext, CanvasPointer, Handle, Tool } from '../canvas/extension';
import { snappingStore, snapTolerance } from '../snapping/snapping';
import {
  alignStateFor,
  referenceOf,
  resetAlign,
  updateAlign,
  type AlignPicks,
} from './align-store';
import { movePick, snapPick, withPick } from './picking';

export const ALIGN_TOOL = 'align';

/** Where pick `index` lands for the pointer, honouring the snapping toggle and Alt. */
function snapFor(index: number, p: CanvasPointer, ctx: CanvasContext): Snap | null {
  const model = modelStore.getState().model;
  const referenceId = model && referenceOf(model, ctx.floorId);
  if (!model || !referenceId) return null;
  const snapping = snappingStore.getState().enabled && !p.altKey;
  return snapPick(
    model,
    ctx.floorId,
    referenceId,
    index,
    p.world,
    snapping ? snapTolerance(p, ctx) : null,
  );
}

/**
 * Four taps, alternating between this floor and the reference floor's underlay, each snapped to its
 * own floor's wall ends; the panel shows the result and applies it.
 */
export const alignTool: Tool = {
  id: ALIGN_TOOL,
  label: 'align.tool',
  icon: Layers,
  group: 'setup',
  order: 92,
  shortcut: 'l',
  cursor: 'crosshair',
  onHover: (p, ctx) => {
    const { picks } = alignStateFor(ctx.floorId);
    updateAlign(ctx.floorId, { snap: picks.length < 4 ? snapFor(picks.length, p, ctx) : null });
  },
  onTap: (p, ctx) => {
    // A tap on a marker is the start of moving it, not a new pick.
    if (p.onHandle) return;
    const { picks } = alignStateFor(ctx.floorId);
    if (picks.length >= 4) return;
    const snap = snapFor(picks.length, p, ctx);
    if (snap) updateAlign(ctx.floorId, { picks: withPick(picks, snap.point), snap: null });
  },
  onLeave: (ctx) => {
    if (alignStateFor(ctx.floorId).snap) updateAlign(ctx.floorId, { snap: null });
  },
  onKeyDown: (e, ctx) => {
    if (e.key !== 'Escape' || alignStateFor(ctx.floorId).picks.length === 0) return false;
    clearPicks(ctx);
    return true;
  },
  onDeactivate: () => {
    resetAlign();
  },
};

/** "Börja om", and Escape while there are picks. */
export function clearPicks(ctx: CanvasContext) {
  updateAlign(ctx.floorId, { picks: [], snap: null });
}

let pickedBefore: AlignPicks | null = null;

/** A placed marker: dragged, it moves its pick with the same snapping as the tap that placed it. */
export const alignPickHandle: Handle<{ index: number }> = {
  name: 'align-pick',
  onDragStart: (_payload, _start, _p, ctx) => {
    pickedBefore = alignStateFor(ctx.floorId).picks;
  },
  onDrag: ({ index }, p, ctx) => {
    const snap = snapFor(index, p, ctx);
    if (!snap) return;
    const { picks } = alignStateFor(ctx.floorId);
    updateAlign(ctx.floorId, { picks: movePick(picks, index, snap.point), snap });
  },
  onDragEnd: (_payload, _p, ctx) => {
    pickedBefore = null;
    updateAlign(ctx.floorId, { snap: null });
  },
  onDragCancel: (_payload, ctx) => {
    if (pickedBefore) updateAlign(ctx.floorId, { picks: pickedBefore, snap: null });
    pickedBefore = null;
  },
};
