import { generateProject } from '@el-karta/core';
import { describe, expect, it } from 'vitest';
import { editorStore } from '@/features/floorplan/editor-store';
import { panelRows, panelTreeStore, setPanelTreeOpen } from './panel-tree-store';

describe('panelRows', () => {
  const model = generateProject('medium');
  const rows = panelRows(model);

  it('lists main panel C with its sub-panels UC1-UC4 beneath it, each on its own floor', () => {
    expect(rows.unfed).toEqual([]);
    expect(rows.tree.map((r) => [r.depth, r.panel.label])).toEqual([
      [0, 'C'],
      [1, 'UC1'],
      [1, 'UC2'],
      [1, 'UC3'],
      [1, 'UC4'],
    ]);
    const floors = rows.tree.slice(1).map((r) => model.floors[r.floorId]?.name);
    expect(new Set(floors).size).toBe(4);
    expect(floors.every(Boolean)).toBe(true);
    for (const row of rows.tree.slice(1)) {
      expect(row.feeder?.label).toMatch(/^C-F\d+$/);
      expect(row.breakerCount).toBeGreaterThan(0);
    }
    expect(rows.tree[0]?.feeder).toBeUndefined();
  });
});

describe('the tree store', () => {
  it('closes when the selection changes', () => {
    setPanelTreeOpen(true);
    expect(panelTreeStore.getState().open).toBe(true);
    editorStore.setState({ selection: [{ collection: 'devices', id: 'x' }] });
    expect(panelTreeStore.getState().open).toBe(false);
  });
});
