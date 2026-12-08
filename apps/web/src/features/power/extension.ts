import type { EditorExtension } from '@/features/floorplan/canvas/extension';
import type { EditorState } from '@/features/floorplan/editor-store';
import type { ModelState } from '@/model/store';
import { ConnectOverlay } from './connect-overlay';
import { ConnectToolPanel } from './connect-panels';
import { CONNECT_TOOL } from './connect-store';
import { connectTool } from './connect-tool';
import { Network } from 'lucide-react';
import { PanelTreePanel } from './panel-tree';
import { panelTreeStore, setPanelTreeOpen } from './panel-tree-store';
import { PanelView } from './panel-view';
import { PowerPreview } from './power-preview';
import { selectedPanel, selectedPower } from './power-edits';
import { PowerPropsPanel, PowerToolPanel } from './power-panels';
import { powerTool } from './power-tool';
import { breakerSearch } from './search';

const hasPowerSelected = (editor: EditorState, model: ModelState) => {
  const data = editor.floorId ? model.model?.floors[editor.floorId]?.data : undefined;
  return !!data && selectedPower(data, editor.selection).length > 0;
};

const hasPanelSelected = (editor: EditorState, model: ModelState) => {
  const data = editor.floorId ? model.model?.floors[editor.floorId]?.data : undefined;
  return !!data && selectedPanel(selectedPower(data, editor.selection)) !== undefined;
};

/**
 * Outlets, switches, lights and panels (`plugin-power`): placing them, their side panel, and
 * connecting them to breakers and switches. The generic devices layer draws them and moves the
 * selected ones along walls and ceilings.
 */
export const powerExtension: EditorExtension = {
  id: 'power',
  tools: [powerTool, connectTool],
  search: [breakerSearch],
  actions: [
    {
      id: 'power-tree',
      label: 'power.tree.action',
      icon: Network,
      order: 60,
      shortcut: 'c',
      run: () => {
        setPanelTreeOpen(true);
      },
    },
  ],
  layers: [
    { id: 'power-preview', layer: 'overlays', order: 7, Component: PowerPreview },
    { id: 'power-connect', layer: 'overlays', order: 8, Component: ConnectOverlay },
  ],
  panels: [
    {
      id: 'power-tree',
      order: 30,
      visible: () => panelTreeStore.getState().open,
      Component: PanelTreePanel,
    },
    {
      id: 'power-connect',
      order: 35,
      visible: (editor) => editor.tool === CONNECT_TOOL,
      Component: ConnectToolPanel,
    },
    {
      id: 'power-tool',
      order: 36,
      visible: (editor) => editor.tool === powerTool.id,
      Component: PowerToolPanel,
    },
    { id: 'power-props', order: 37, visible: hasPowerSelected, Component: PowerPropsPanel },
    { id: 'power-breakers', order: 38, visible: hasPanelSelected, Component: PanelView },
  ],
};
