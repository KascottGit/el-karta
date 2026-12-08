import type { EditorExtension } from '../canvas/extension';
import { AlignPanel } from './align-panel';
import { FineTuneOverlay } from './fine-tune-overlay';
import { alignFineTuneHandle } from './fine-tune-handles';
import { PicksOverlay } from './picks-overlay';
import { ALIGN_TOOL, alignPickHandle, alignTool } from './tools';
import { Underlay } from './underlay';

/** Aligning a floor to another floor of its building (M9d). */
export const alignExtension: EditorExtension = {
  id: 'align',
  tools: [alignTool],
  handles: [alignPickHandle, alignFineTuneHandle],
  layers: [
    // Over this floor's rooms, under its walls.
    { id: 'align-underlay', layer: 'areas', order: 100, Component: Underlay },
    { id: 'align-picks', layer: 'overlays', order: 20, Component: PicksOverlay },
    { id: 'align-fine-tune', layer: 'overlays', order: 21, Component: FineTuneOverlay },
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
