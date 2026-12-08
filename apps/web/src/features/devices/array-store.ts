import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { DEFAULT_ARRAY, type ArrayParams } from './array';

/**
 * UI state of "Upprepa", never saved or undone. The values are remembered for the session; the
 * preview shows only while `active`.
 */
export interface ArrayState {
  active: boolean;
  params: ArrayParams;
}

export const arrayStore = createStore<ArrayState>()(() => ({
  active: false,
  params: DEFAULT_ARRAY,
}));

export const setArrayActive = (active: boolean) => {
  arrayStore.setState({ active });
};

export const setArrayParams = (patch: Partial<ArrayParams>) => {
  arrayStore.setState((s) => ({ params: { ...s.params, ...patch } }));
};

export const useArrayStore = <T>(selector: (state: ArrayState) => T): T =>
  useStore(arrayStore, selector);
