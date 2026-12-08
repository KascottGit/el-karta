import type { EditorExtension } from '../canvas/extension';
import { AlignPanel } from './align-panel';
import { PicksOverlay } from './picks-overlay';
import { ALIGN_TOOL, alignPickHandle, alignTool } from './tools';
import { Underlay } from './underlay';

/** Aligning a floor to another floor of its building (M9d). */
export const alignExtension: EditorExtension = {
  id: 'align',
  tools: [alignTool],
  handles: [alignPickHandle],
  layers: [
    // Over this floor's rooms, under its walls.
    { id: 'align-underlay', layer: 'areas', order: 100, Component: Underlay },
    { id: 'align-picks', layer: 'overlays', order: 20, Component: PicksOverlay },
  ],
  panels: [
    {
      id: 'align',
      order: 92,
      visible: (editor) => editor.tool === ALIGN_TOOL,
      Component: AlignPanel,
    },
  ],
};
