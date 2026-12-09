import { Maximize, MousePointer2, Redo2, Trash2, Undo2 } from 'lucide-react';
import { modelStore } from '@/model/store';
import { deviceMarks } from '@/features/devices/device-marks';
import { tapLinked } from '@/features/linked/use-linked';
import { DEFAULT_TOOL, editorStore } from '../editor-store';
import { boxBetween, boxMode, itemsInBox } from './box-select';
import { BoxSelectOverlay } from './box-select-overlay';
import { boxSelectStore, setDraggedBox } from './box-select-store';
import { deleteSelected } from './commands';
import type { Action, CanvasContext, CanvasPointer, EditorExtension, Tool } from './extension';
import { addItems, toggleItem } from './selection';
import { SelectionSummaryPanel } from './selection-summary';

const adds = (p: CanvasPointer) => p.kind === 'touch' || p.shiftKey || p.modKey;

function endBox(p: CanvasPointer, ctx: CanvasContext) {
  const { box } = boxSelectStore.getState();
  setDraggedBox(null);
  const floor = modelStore.getState().model?.floors[ctx.floorId];
  if (!box || !floor) return;
  const picked = itemsInBox(
    floor.data,
    deviceMarks(floor.data),
    boxBetween(box.start, p.world),
    boxMode(box.start, p.world),
  );
  const { selection, select } = editorStore.getState();
  select(box.add || adds(p) ? addItems(selection, picked) : picked);
}

export const selectTool: Tool = {
  id: DEFAULT_TOOL,
  label: 'canvas.tools.select',
  icon: MousePointer2,
  group: 'select',
  order: 0,
  shortcut: 'v',
  onTap: (p, ctx) => {
    const hit = ctx.itemAt(p.screen, p.kind);
    const { selection, select } = editorStore.getState();
    if (!hit) {
      // A tap on a bare handle (say a wall end) keeps the selection it belongs to.
      if (!p.onHandle && !p.shiftKey && !p.modKey) select([]);
    } else if (p.shiftKey || p.modKey) select(toggleItem(selection, hit));
    else if (!(hit.collection === 'devices' && tapLinked(hit.id))) select([hit]);
  },
  // A long press toggles the item under the finger, or on empty canvas lets the next drag draw a box.
  onLongPress: (p, ctx) => {
    const hit = ctx.itemAt(p.screen, p.kind);
    if (hit) {
      const { selection, select } = editorStore.getState();
      select(toggleItem(selection, hit));
    }
    return true;
  },
  // A mouse or pen drags a box; a finger only after a long press on empty canvas, else it pans.
  onDragStart: (start, p, ctx) => {
    if (start.kind === 'touch' && !start.afterLongPress) return false;
    if (start.afterLongPress && ctx.itemAt(start.screen, start.kind)) return false;
    setDraggedBox({ start: start.world, end: p.world, add: adds(start) });
    return true;
  },
  onDrag: (p) => {
    const { box } = boxSelectStore.getState();
    if (box) setDraggedBox({ ...box, end: p.world });
  },
  onDragEnd: endBox,
  onDragCancel: () => {
    setDraggedBox(null);
  },
  onDeactivate: () => {
    setDraggedBox(null);
  },
};

export const undoAction: Action = {
  id: 'undo',
  label: 'canvas.undo',
  icon: Undo2,
  order: 0,
  enabled: (_, model) => model.past.length > 0,
  run: () => {
    modelStore.getState().undo();
  },
};

export const redoAction: Action = {
  id: 'redo',
  label: 'canvas.redo',
  icon: Redo2,
  order: 1,
  enabled: (_, model) => model.future.length > 0,
  run: () => {
    modelStore.getState().redo();
  },
};

export const zoomToFitAction: Action = {
  id: 'zoom-to-fit',
  label: 'canvas.zoomToFit',
  icon: Maximize,
  order: 20,
  shortcut: 'f',
  run: (ctx) => {
    ctx.zoomToFit();
  },
};

/**
 * The select tool with its box, the multi-selection summary, and the undo, redo, delete and
 * zoom-to-fit actions. Undo, redo and zoom to fit
 * are floating buttons over the canvas rather than menu entries (`tool-groups.ts`). Features
 * render their own items.
 */
export const baseExtension: EditorExtension = {
  id: 'base',
  tools: [selectTool],
  layers: [{ id: 'box-select', layer: 'overlays', order: 100, Component: BoxSelectOverlay }],
  panels: [
    {
      id: 'selection-summary',
      order: 80,
      visible: (editor) => editor.selection.length > 1,
      Component: SelectionSummaryPanel,
    },
  ],
  actions: [
    undoAction,
    redoAction,
    {
      id: 'delete',
      label: 'canvas.delete',
      icon: Trash2,
      order: 10,
      enabled: (editor) => editor.selection.length > 0,
      run: (ctx) => {
        deleteSelected(ctx.floorId);
      },
    },
    zoomToFitAction,
  ],
};
