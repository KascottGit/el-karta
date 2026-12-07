import type { Id } from '@el-karta/core';
import { modelStore } from '@/model/store';
import { DEFAULT_TOOL, editorStore } from '../editor-store';
import type { CanvasContext, ResolvedExtensions } from './extension';
import { union } from './rect';
import { deleteSelection, isSelected, type SelectionItem } from './selection';

/** Lets the current tool reset its preview state, then activates another one. */
export function switchTool(id: string, registry: ResolvedExtensions, ctx: CanvasContext) {
  const { tool, setTool } = editorStore.getState();
  if (tool === id) return;
  registry.tool(tool).onDeactivate?.(ctx);
  setTool(id);
}

/** Escape: stop drawing, else clear the selection, else go back to the default tool. */
export function cancel(registry: ResolvedExtensions, ctx: CanvasContext) {
  const { drawing, selection, tool, setDrawing, select, setTool } = editorStore.getState();
  registry.tool(tool).onDeactivate?.(ctx);
  if (drawing) setDrawing(null);
  else if (selection.length > 0) select([]);
  else if (tool !== DEFAULT_TOOL) setTool(DEFAULT_TOOL);
}

/**
 * Removes the given items in one undoable edit and drops them from the selection, keeping any
 * other selected items. The Delete key and the panels' delete buttons both come here.
 */
export function deleteItems(floorId: Id, items: readonly SelectionItem[]) {
  const floor = modelStore.getState().model?.floors[floorId];
  const edit = floor && deleteSelection(floor, items);
  if (edit) modelStore.getState().apply(edit);
  const { selection, select } = editorStore.getState();
  select(selection.filter((s) => !isSelected(items, s)));
}

export function deleteSelected(floorId: Id) {
  deleteItems(floorId, editorStore.getState().selection);
}

export function zoomToFit(floorId: Id, registry: ResolvedExtensions) {
  const floor = modelStore.getState().model?.floors[floorId];
  const contents = Object.values(registry.layers).flat();
  editorStore.getState().fit(floor ? union(contents.map((c) => c.bounds?.(floor) ?? null)) : null);
}
