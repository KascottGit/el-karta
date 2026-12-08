import type { EditorExtension } from '@/features/floorplan/canvas/extension';
import { FloorsChip } from './floors-chip';
import { LinkedLayer } from './linked-layer';
import './linked-store';

/** Rings what the focused device is joined to on the plan, and floats a jump to the other floors. */
export const linkedExtension: EditorExtension = {
  id: 'linked',
  layers: [{ id: 'linked-rings', layer: 'overlays', order: 6, Component: LinkedLayer }],
  floats: [{ id: 'linked-floors', order: 10, Component: FloorsChip }],
};
