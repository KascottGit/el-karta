import type { Id } from '@el-karta/core';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { editorStore } from '@/features/floorplan/editor-store';

/**
 * The breaker the selected panel's side panel shows instead of its breaker list. A store rather
 * than the panel view's own state, so the connect tool can come back to the breaker it started
 * from. Never saved or undone.
 */
export interface BreakerViewState {
  open: { panelId: Id; breakerId: Id } | null;
}

export const breakerViewStore = createStore<BreakerViewState>()(() => ({ open: null }));

export const useBreakerView = <T>(selector: (state: BreakerViewState) => T): T =>
  useStore(breakerViewStore, selector);

export function openBreaker(panelId: Id, breakerId: Id) {
  breakerViewStore.setState({ open: { panelId, breakerId } });
}

export function closeBreaker() {
  breakerViewStore.setState({ open: null });
}

// Selecting something else closes the breaker, so the panel shows its list when selected again.
editorStore.subscribe((state, prev) => {
  const { open } = breakerViewStore.getState();
  if (!open || state.selection === prev.selection) return;
  const kept = state.selection.some((s) => s.collection === 'devices' && s.id === open.panelId);
  if (!kept) closeBreaker();
});
