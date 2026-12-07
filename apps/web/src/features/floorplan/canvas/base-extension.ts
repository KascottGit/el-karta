import { Maximize, MousePointer2, Redo2, Trash2, Undo2 } from 'lucide-react';
import { modelStore } from '@/model/store';
import { DEFAULT_TOOL, editorStore } from '../editor-store';
import { deleteSelected } from './commands';
import type { Action, EditorExtension, Tool } from './extension';
import { toggleItem } from './selection';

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
    else select([hit]);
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
 * The select tool and the undo, redo, delete and zoom-to-fit actions. Undo, redo and zoom to fit
 * are floating buttons over the canvas rather than menu entries (`tool-groups.ts`). Features
 * render their own items.
 */
export const baseExtension: EditorExtension = {
  id: 'base',
  tools: [selectTool],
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
