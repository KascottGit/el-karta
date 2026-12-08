import type { Id } from '@el-karta/core';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { editorStore } from '@/features/floorplan/editor-store';

/**
 * The child (a panel's breaker) that the selected container's side panel shows instead of its
 * slot list. A store rather than the panel's own state, so a tool, search or the linked focus can
 * open it. Never saved or undone.
 */
export interface OpenChildState {
  open: { containerId: Id; childId: Id } | null;
}

export const openChildStore = createStore<OpenChildState>()(() => ({ open: null }));

export const useOpenChild = <T>(selector: (state: OpenChildState) => T): T =>
  useStore(openChildStore, selector);

export function openChild(containerId: Id, childId: Id) {
  openChildStore.setState({ open: { containerId, childId } });
}

export function closeChild() {
  openChildStore.setState({ open: null });
}

// Selecting something else closes the child, so the container shows its list when selected again.
editorStore.subscribe((state, prev) => {
  const { open } = openChildStore.getState();
  if (!open || state.selection === prev.selection) return;
  const kept = state.selection.some((s) => s.collection === 'devices' && s.id === open.containerId);
  if (!kept) closeChild();
});
