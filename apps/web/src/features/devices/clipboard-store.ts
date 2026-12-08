import type { Id, Pt } from '@el-karta/core';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';

/**
 * What "Kopiera" took: the ids of the copied devices and the floor they are on. Pasting copies the
 * originals as they are then, so a device deleted since is left out, and one edited since is
 * pasted as edited. Plain UI state: it survives floor switches and is never saved.
 */
export interface Clipboard {
  floorId: Id;
  ids: readonly Id[];
}

/** Why a paste placed less than was copied; shown over the canvas while the selection is unchanged. */
export interface ClipboardNotice {
  kind: 'skipped' | 'gone';
  count: number;
  /** The selection the notice belongs to, joined ids; it goes away when the selection changes. */
  selectionKey: string;
}

export interface ClipboardState {
  clipboard: Clipboard | null;
  /** Where the mouse is over the canvas while the paste tool is active; its ghost follows it. */
  ghostAt: Pt | null;
  notice: ClipboardNotice | null;
}

export const clipboardStore = createStore<ClipboardState>()(() => ({
  clipboard: null,
  ghostAt: null,
  notice: null,
}));

export const setClipboard = (clipboard: Clipboard | null) => {
  clipboardStore.setState({ clipboard, notice: null });
};

export const setGhostAt = (ghostAt: Pt | null) => {
  clipboardStore.setState({ ghostAt });
};

export const setClipboardNotice = (notice: ClipboardNotice | null) => {
  clipboardStore.setState({ notice });
};

export const useClipboardStore = <T>(selector: (state: ClipboardState) => T): T =>
  useStore(clipboardStore, selector);
