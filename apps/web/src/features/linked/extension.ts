import type { Id } from '@el-karta/core';
import type { EditorExtension } from '@/features/floorplan/canvas/extension';
import { modelStore } from '@/model/store';
import { FloorsChip } from './floors-chip';
import { LinkedLayer } from './linked-layer';
import { linkedStore } from './linked-store';
import { otherFloorCounts } from './other-floors';
import { linkedOf, type Linked } from './use-linked';

let cache: { focus: Id; model: object; graph: object; linked: Linked | null } | null = null;

// `visible` runs on every editor change (every pan), so the set is kept per focus and model.
function currentLinked(): Linked | null {
  const { focus } = linkedStore.getState();
  const { model, graph } = modelStore.getState();
  if (focus === null || !model || !graph) return null;
  if (cache?.focus !== focus || cache.model !== model || cache.graph !== graph) {
    cache = { focus, model, graph, linked: linkedOf(model, graph.graph, focus) };
  }
  return cache.linked;
}

/**
 * Rings what the focused device is joined to on the plan, and offers a jump to the floors that
 * hold the rest. Panel view and tree mark their rows through `useLinked` too.
 */
export const linkedExtension: EditorExtension = {
  id: 'linked',
  layers: [{ id: 'linked-rings', layer: 'overlays', order: 6, Component: LinkedLayer }],
  panels: [
    {
      id: 'linked-floors',
      order: 96,
      visible: (editor, model) =>
        otherFloorCounts(currentLinked(), editor.floorId, Object.keys(model.model?.floors ?? {}))
          .length > 0,
      Component: FloorsChip,
    },
  ],
};
