import type { EditorExtension } from '@/features/floorplan/canvas/extension';
import { FloorsChip } from './floors-chip';
import { LinkedLayer } from './linked-layer';
import { ModePill } from './mode-pill';
import './linked-store';

/**
 * Rings what the focused device is joined to on the plan, and floats its mode and a jump to the
 * other floors.
 */
export const linkedExtension: EditorExtension = {
  id: 'linked',
  layers: [{ id: 'linked-rings', layer: 'overlays', order: 6, Component: LinkedLayer }],
  floats: [
    { id: 'linked-mode', order: 5, Component: ModePill },
    { id: 'linked-floors', order: 10, Component: FloorsChip },
  ],
};
