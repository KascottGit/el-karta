import type { Device, Id, Model } from '@el-karta/core';
import { panelTree, type PanelNode } from '@el-karta/plugin-power';
import { createStore } from 'zustand/vanilla';
import { editorStore } from '@/features/floorplan/editor-store';

/** Whether the tree is open over the canvas; UI state, never saved or undone. */
export const panelTreeStore = createStore<{ open: boolean }>()(() => ({ open: false }));

export function setPanelTreeOpen(open: boolean) {
  panelTreeStore.setState({ open });
  // Panels' `visible` reads only the editor and model stores; this makes the side panel check again.
  editorStore.setState({});
}

export interface PanelRow {
  panel: Device;
  floorId: Id;
  /** Tree depth: 0 for a main panel or an unfed one. */
  depth: number;
  breakerCount: number;
  /** The breaker feeding a sub-panel. */
  feeder: Device | undefined;
}

export interface PanelRows {
  tree: PanelRow[];
  unfed: PanelRow[];
}

function flatten(nodes: readonly PanelNode[], depth: number, out: PanelRow[]) {
  for (const { panel, floorId, breakerCount, feeder, children } of nodes) {
    out.push({ panel, floorId, depth, breakerCount, feeder });
    flatten(children, depth + 1, out);
  }
}

/** `panelTree` flattened to the rows shown, depth first. */
export function panelRows(model: Model): PanelRows {
  const { roots, unfed } = panelTree(model);
  const rows: PanelRows = { tree: [], unfed: [] };
  flatten(roots, 0, rows.tree);
  flatten(unfed, 0, rows.unfed);
  return rows;
}

// Selecting anything else (on the plan, or by a floor switch) leaves the tree.
editorStore.subscribe((state, prev) => {
  if (state.selection !== prev.selection && panelTreeStore.getState().open) {
    setPanelTreeOpen(false);
  }
});
