import type { Pt } from '@el-karta/core';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';

/** The select tool's box while it is dragged, in plan coordinates. UI state, never saved. */
export interface DraggedBox {
  start: Pt;
  end: Pt;
  /** The picked items join the selection instead of replacing it. */
  add: boolean;
}

export const boxSelectStore = createStore<{ box: DraggedBox | null }>()(() => ({ box: null }));

export const useDraggedBox = (): DraggedBox | null => useStore(boxSelectStore, (s) => s.box);

export const setDraggedBox = (box: DraggedBox | null) => {
  boxSelectStore.setState({ box });
};
