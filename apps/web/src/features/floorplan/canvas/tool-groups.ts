import { createStore, useStore } from 'zustand';
import { redoAction, undoAction, zoomToFitAction } from './base-extension';
import {
  TOOL_GROUPS,
  type Action,
  type ResolvedExtensions,
  type Tool,
  type ToolGroup,
} from './extension';

/** Actions with a floating button over the canvas instead of an entry in the "Mer" menu. */
export const FLOATING_ACTIONS: ReadonlySet<string> = new Set(
  [undoAction, redoAction, zoomToFitAction].map((a) => a.id),
);

/** The registered tools of one group, in toolbar order. */
export interface ToolSlot {
  group: ToolGroup;
  tools: readonly Tool[];
}

export interface ToolbarLayout {
  /** Every group with a tool, in `TOOL_GROUPS` order: the desktop toolbar. */
  groups: readonly ToolSlot[];
  /** The groups with a button of their own in the phone's bottom toolbar. */
  bar: readonly ToolSlot[];
  /** The groups whose tools a phone lists under "Mer". */
  more: readonly ToolSlot[];
  /** The actions listed under "Mer", on phones and desktops alike. */
  actions: readonly Action[];
}

/** Sorts the registered tools into their groups and picks the actions for the "Mer" menu. */
export function toolbarLayout({
  tools,
  actions,
}: Pick<ResolvedExtensions, 'tools' | 'actions'>): ToolbarLayout {
  const slots = TOOL_GROUPS.map(({ id, bar }) => ({
    bar,
    slot: { group: id, tools: tools.filter((t) => t.group === id && !t.hidden) },
  })).filter(({ slot }) => slot.tools.length > 0);
  return {
    groups: slots.map(({ slot }) => slot),
    bar: slots.filter(({ bar }) => bar).map(({ slot }) => slot),
    more: slots.filter(({ bar }) => !bar).map(({ slot }) => slot),
    actions: actions.filter((a) => !FLOATING_ACTIONS.has(a.id)),
  };
}

/**
 * The tool a group's button shows and activates: the active tool when it is in the group, else
 * the group's last used tool, else its primary tool, else its first.
 */
export function shownTool(slot: ToolSlot, active: string, last: string | undefined): Tool {
  const { tools } = slot;
  const pick = (id: string | undefined) => tools.find((t) => t.id === id);
  const first = tools[0];
  if (!first) throw new Error(`Tool group "${slot.group}" has no tools`);
  return pick(active) ?? pick(last) ?? tools.find((t) => t.primary) ?? first;
}

interface ToolMemoryState {
  /** The last tool used in each group, for the rest of the session. */
  last: Partial<Record<ToolGroup, string>>;
  remember: (tool: Pick<Tool, 'id' | 'group'>) => void;
}

export const toolMemory = createStore<ToolMemoryState>()((set, get) => ({
  last: {},
  remember: ({ id, group }) => {
    if (get().last[group] !== id) set((s) => ({ last: { ...s.last, [group]: id } }));
  },
}));

export const useLastTool = (group: ToolGroup) => useStore(toolMemory, (s) => s.last[group]);
