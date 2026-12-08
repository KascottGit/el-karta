import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';

/** Whether the search sheet is open. UI state only. */
export const searchStore = createStore<{ open: boolean }>()(() => ({ open: false }));

export const setSearchOpen = (open: boolean) => {
  searchStore.setState({ open });
};

export const useSearchOpen = () => useStore(searchStore, (s) => s.open);
