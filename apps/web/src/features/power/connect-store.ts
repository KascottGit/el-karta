import type { Id } from '@el-karta/core';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { editorStore } from '@/features/floorplan/editor-store';

export const CONNECT_TOOL = 'power-connect';

/** `circuit` from a breaker or junction box (a panel gets a `feeder`), `control` from a switch. */
export type ConnectKind = 'circuit' | 'control';

export interface ConnectSource {
  id: Id;
  kind: ConnectKind;
}

/** Why a tapped device does not join the source; `power.connect.refusals.<code>`. */
export type ConnectRefusal =
  'noSource' | 'source' | 'noPowerIn' | 'noControlIn' | 'mainPanel' | 'ownPanel' | 'feedsSource';

/** UI state of the connect tool, never saved or undone. */
export interface ConnectState {
  /** What taps connect to; kept across floor switches, cleared when the tool ends. */
  source: ConnectSource | null;
  /** Why the last tap did nothing, shown over the canvas until the next tap or a timeout. */
  refusal: ConnectRefusal | null;
}

export const connectStore = createStore<ConnectState>()(() => ({ source: null, refusal: null }));

export const useConnectStore = <T>(selector: (state: ConnectState) => T): T =>
  useStore(connectStore, selector);

const REFUSAL_MS = 5000;
let refusalTimer: ReturnType<typeof setTimeout> | undefined;

export function showRefusal(refusal: ConnectRefusal | null) {
  clearTimeout(refusalTimer);
  connectStore.setState({ refusal });
  if (refusal === null) return;
  refusalTimer = setTimeout(() => {
    if (connectStore.getState().refusal === refusal) connectStore.setState({ refusal: null });
  }, REFUSAL_MS);
}

// A floor switch deactivates the tool but keeps it active, so the source is only dropped when
// another tool takes over.
editorStore.subscribe((state, prev) => {
  if (prev.tool === CONNECT_TOOL && state.tool !== CONNECT_TOOL) {
    clearTimeout(refusalTimer);
    connectStore.setState({ source: null, refusal: null });
  }
});
