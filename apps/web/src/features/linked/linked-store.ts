import type { Id } from '@el-karta/core';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { openChildStore } from '@/features/containers/open-child-store';
import { editorStore } from '@/features/floorplan/editor-store';

/** The device whose links every view highlights. UI state, never saved or undone. */
export interface LinkedState {
  focus: Id | null;
}

export const linkedStore = createStore<LinkedState>()(() => ({ focus: null }));

export const useLinkedFocus = (): Id | null => useStore(linkedStore, (s) => s.focus);

export function clearFocus() {
  linkedStore.setState({ focus: null });
}

// A single selected device is the focus, and an open breaker takes over from its panel. Another
// selection clears it, except the empty one a floor switch makes, so a circuit can be followed
// onto the next floor.
editorStore.subscribe((state, prev) => {
  if (state.selection === prev.selection) return;
  const [only, ...rest] = state.selection;
  if (only?.collection === 'devices' && rest.length === 0) {
    const open = openChildStore.getState().open;
    linkedStore.setState({ focus: open?.containerId === only.id ? open.childId : only.id });
  } else if (state.selection.length > 0 || state.floorId === prev.floorId) {
    clearFocus();
  }
});

openChildStore.subscribe((state, prev) => {
  if (state.open === prev.open) return;
  if (state.open) linkedStore.setState({ focus: state.open.childId });
  else if (prev.open && linkedStore.getState().focus === prev.open.childId) {
    const container = prev.open.containerId;
    const kept = editorStore
      .getState()
      .selection.some((s) => s.collection === 'devices' && s.id === container);
    linkedStore.setState({ focus: kept ? container : null });
  }
});
