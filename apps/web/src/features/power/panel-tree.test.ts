import { generateProject } from '@el-karta/core';
import { ModelBuilder } from '../../../../../packages/core/test/builder';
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

describe('panelRows with an unfed sub-panel', () => {
  const wall = { kind: 'wall', wallId: 'w', offset: 0, height: 1, side: 'left' } as const;

  it('lists it under "Utan matning" with its floor and no feeder, and keeps the fed one in the tree', () => {
    const b = new ModelBuilder(2);
    const main = b.device(0, 'main_panel', wall, ['power-in'], { label: 'C' });
    const fed = b.device(1, 'sub_panel', wall, ['power-in'], { label: 'UC1' });
    const loose = b.device(1, 'sub_panel', wall, ['power-in'], { label: 'UC2' });
    const slot = { kind: 'container', parentId: main.id, slot: 0 } as const;
    const breaker = b.device(0, 'breaker', slot, ['power-out'], { label: 'C-F1' });
    b.connect('feeder', breaker, 'power-out', fed, 'power-in');
    const model = b.build();

    const rows = panelRows(model);
    expect(rows.tree.map((r) => [r.depth, r.panel.label, r.feeder?.label])).toEqual([
      [0, 'C', undefined],
      [1, 'UC1', 'C-F1'],
    ]);
    expect(rows.unfed).toHaveLength(1);
    expect(rows.unfed[0]).toMatchObject({ depth: 0, breakerCount: 0, feeder: undefined });
    expect(rows.unfed[0]?.panel.id).toBe(loose.id);
    expect(rows.unfed[0]?.floorId).toBe(Object.keys(model.floors)[1]);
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
