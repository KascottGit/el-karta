import {
  indexModel,
  linkedSet,
  type Id,
  type LinkedMode,
  type LinkedSet,
  type Model,
  type ModelGraph,
} from '@el-karta/core';
import { useMemo } from 'react';
import { registry } from '@/plugins';
import { openChildStore } from '@/features/containers/open-child-store';
import { editorStore } from '@/features/floorplan/editor-store';
import { modelStore, useModelStore } from '@/model/store';
import { linkedStore, toggleLinkedMode, useLinkedFocus, useLinkedMode } from './linked-store';

export type LinkRole = 'focus' | 'path' | 'circuit' | 'control';

/** The linked devices on one floor, by role. */
export type FloorLinks = Record<LinkRole, Id[]>;

const emptyLinks = (): FloorLinks => ({ focus: [], path: [], circuit: [], control: [] });

/** The set's devices (focus included) grouped by the floor they are on. */
export function linksByFloor(model: Model, set: LinkedSet): Map<Id, FloorLinks> {
  const { deviceFloor } = indexModel(model);
  const byFloor = new Map<Id, FloorLinks>();
  const add = (role: LinkRole, ids: readonly Id[]) => {
    for (const id of ids) {
      const floorId = deviceFloor.get(id);
      if (floorId === undefined) continue;
      let links = byFloor.get(floorId);
      if (!links) byFloor.set(floorId, (links = emptyLinks()));
      links[role].push(id);
    }
  };
  add('focus', [set.focus]);
  add('path', set.path);
  add('circuit', set.circuit);
  add('control', set.control);
  return byFloor;
}

export interface Linked {
  set: LinkedSet;
  byFloor: ReadonlyMap<Id, FloorLinks>;
}

export function linkedOf(
  model: Model,
  graph: ModelGraph,
  focus: Id,
  mode: LinkedMode = 'downstream',
): Linked | null {
  const set = linkedSet(registry, { model, graph }, focus, mode);
  return set && { set, byFloor: linksByFloor(model, set) };
}

interface Cache {
  focus: Id;
  mode: LinkedMode;
  model: Model;
  graph: object;
  linked: Linked | null;
}

let cache: Cache | null = null;

/**
 * The focus's linked set, computed once per focus, mode and model change (every edit makes a new
 * model and updates the live graph); React views and plain code read the same cached value.
 */
export function currentLinked(): Linked | null {
  const { focus, mode } = linkedStore.getState();
  const { model, graph } = modelStore.getState();
  if (focus === null || !model || !graph) return null;
  if (
    cache?.focus !== focus ||
    cache.mode !== mode ||
    cache.model !== model ||
    cache.graph !== graph
  ) {
    cache = { focus, mode, model, graph, linked: linkedOf(model, graph.graph, focus, mode) };
  }
  return cache.linked;
}

/** The focus's linked set, shared by every view. */
export function useLinked(): Linked | null {
  const focus = useLinkedFocus();
  const mode = useLinkedMode();
  const model = useModelStore((s) => s.model);
  const graph = useModelStore((s) => s.graph);
  // The dependencies are what `currentLinked` reads.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => currentLinked(), [focus, mode, model, graph]);
}

/** Whether picking the device again would change nothing: it is the sole selection or the open child. */
function isShown(deviceId: Id): boolean {
  const [only, ...rest] = editorStore.getState().selection;
  if (rest.length === 0 && only?.collection === 'devices' && only.id === deviceId) return true;
  return openChildStore.getState().open?.childId === deviceId;
}

/**
 * A tap on a device: when it is already the focus, already shown (so the tap would re-select it)
 * and its set has another mode, flips the mode and returns true, and the caller leaves the
 * selection as it is. A focus kept across a floor switch is not shown, so it navigates instead.
 */
export function tapLinked(deviceId: Id): boolean {
  if (linkedStore.getState().focus !== deviceId || !isShown(deviceId)) return false;
  if (!currentLinked()?.set.toggles) return false;
  toggleLinkedMode();
  return true;
}
