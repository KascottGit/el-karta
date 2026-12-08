import {
  indexModel,
  linkedSet,
  type Id,
  type LinkedSet,
  type Model,
  type ModelGraph,
} from '@el-karta/core';
import { useMemo } from 'react';
import { registry } from '@/plugins';
import { modelStore, useModelStore } from '@/model/store';
import { linkedStore, useLinkedFocus } from './linked-store';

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

export function linkedOf(model: Model, graph: ModelGraph, focus: Id): Linked | null {
  const set = linkedSet(registry, { model, graph }, focus);
  return set && { set, byFloor: linksByFloor(model, set) };
}

let cache: { focus: Id; model: Model; graph: object; linked: Linked | null } | null = null;

/**
 * The focus's linked set, computed once per focus and model change (every edit makes a new model
 * and updates the live graph); React views and plain code read the same cached value.
 */
export function currentLinked(): Linked | null {
  const { focus } = linkedStore.getState();
  const { model, graph } = modelStore.getState();
  if (focus === null || !model || !graph) return null;
  if (cache?.focus !== focus || cache.model !== model || cache.graph !== graph) {
    cache = { focus, model, graph, linked: linkedOf(model, graph.graph, focus) };
  }
  return cache.linked;
}

/** The focus's linked set, shared by every view. */
export function useLinked(): Linked | null {
  const focus = useLinkedFocus();
  const model = useModelStore((s) => s.model);
  const graph = useModelStore((s) => s.graph);
  // The dependencies are what `currentLinked` reads.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => currentLinked(), [focus, model, graph]);
}
