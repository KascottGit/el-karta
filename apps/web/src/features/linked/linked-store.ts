import type { Id, LinkedMode } from '@el-karta/core';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { openChildStore } from '@/features/containers/open-child-store';
import { editorStore } from '@/features/floorplan/editor-store';

/**
 * The device whose links every view highlights, and which way they are shown. `mode` starts over at
 * `downstream` whenever the focus changes. UI state, never saved or undone.
 */
export interface LinkedState {
  focus: Id | null;
  mode: LinkedMode;
}

export const linkedStore = createStore<LinkedState>()(() => ({
  focus: null,
  mode: 'downstream',
}));

export const useLinkedFocus = (): Id | null => useStore(linkedStore, (s) => s.focus);
export const useLinkedMode = (): LinkedMode => useStore(linkedStore, (s) => s.mode);

export function setFocus(focus: Id | null) {
  if (linkedStore.getState().focus !== focus) linkedStore.setState({ focus, mode: 'downstream' });
}

export function clearFocus() {
  setFocus(null);
}

export function toggleLinkedMode() {
  const { mode } = linkedStore.getState();
  linkedStore.setState({ mode: mode === 'downstream' ? 'both' : 'downstream' });
}

// A single selected device is the focus, and an open breaker takes over from its panel. Another
// selection clears it, except the empty one a floor switch makes, so a circuit can be followed
// onto the next floor.
editorStore.subscribe((state, prev) => {
  if (state.selection === prev.selection) return;
  const [only, ...rest] = state.selection;
  if (only?.collection === 'devices' && rest.length === 0) {
    const open = openChildStore.getState().open;
    setFocus(open?.containerId === only.id ? open.childId : only.id);
  } else if (state.selection.length > 0 || state.floorId === prev.floorId) {
    clearFocus();
  }
});

openChildStore.subscribe((state, prev) => {
  if (state.open === prev.open) return;
  if (state.open) setFocus(state.open.childId);
  else if (prev.open && linkedStore.getState().focus === prev.open.childId) {
    const container = prev.open.containerId;
    const kept = editorStore
      .getState()
      .selection.some((s) => s.collection === 'devices' && s.id === container);
    setFocus(kept ? container : null);
  }
});
