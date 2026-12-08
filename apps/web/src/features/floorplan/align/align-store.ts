import {
  composeFrames,
  fitTwoPairs,
  floorsInOrder,
  IDENTITY_FRAME,
  type FloorFrame,
  type Id,
  type Model,
  type Pt,
} from '@el-karta/core';
import { createStore } from 'zustand/vanilla';

/** Above this, `|scaleRatio − 1|` means the two floors' plan scales disagree (decision 6). */
export const SCALE_MISMATCH = 0.01;

/**
 * The four picks in tap order: a point on this floor, the matching point on the underlay, then the
 * second pair. Underlay points are stored in this floor's plan frame, where the underlay is drawn.
 */
export type AlignPicks = readonly Pt[];

/** UI state of the align tool. Never saved: only an applied alignment becomes an edit. */
export interface AlignState {
  floorId: Id | null;
  referenceFloorId: Id | null;
  picks: AlignPicks;
}

export const alignStore = createStore<AlignState>()(() => ({
  floorId: null,
  referenceFloorId: null,
  picks: [],
}));

export const resetAlign = () => {
  alignStore.setState({ floorId: null, referenceFloorId: null, picks: [] });
};

/** Floors this floor can be aligned to: the others of its building, bottom first. */
export const referenceCandidates = (model: Model, floorId: Id) => {
  const floor = model.floors[floorId];
  return floor ? floorsInOrder(model, floor.buildingId).filter((f) => f.id !== floorId) : [];
};

/** The floor directly below, else the one directly above, else none. */
export function defaultReference(model: Model, floorId: Id): Id | null {
  const floor = model.floors[floorId];
  if (!floor) return null;
  const stack = floorsInOrder(model, floor.buildingId);
  const at = stack.findIndex((f) => f.id === floorId);
  return (stack[at - 1] ?? stack[at + 1])?.id ?? null;
}

/** Which tap comes next: 0 and 2 on this floor, 1 and 3 on the underlay, 4 when all are picked. */
export const nextPick = (picks: AlignPicks): number => Math.min(picks.length, 4);
export const pickIsOnUnderlay = (index: number): boolean => index % 2 === 1;

export interface Alignment {
  /** This floor's new `placement`. */
  frame: FloorFrame;
  scaleRatio: number;
  /** In this floor's plan; rescaling about it by `scaleRatio` makes the pairs meet exactly. */
  pivot: Pt;
  scaleMismatch: boolean;
}

/** The placement the four picks ask for, or null until there are four usable ones. */
export function alignmentFrom(
  current: FloorFrame | undefined,
  picks: AlignPicks,
): Alignment | null {
  const [here1, there1, here2, there2] = picks;
  if (!here1 || !there1 || !here2 || !there2) return null;
  const fit = fitTwoPairs({ here: here1, there: there1 }, { here: here2, there: there2 });
  if (!fit) return null;
  return {
    frame: composeFrames(current ?? IDENTITY_FRAME, fit.frame),
    scaleRatio: fit.scaleRatio,
    pivot: fit.pivot,
    scaleMismatch: Math.abs(fit.scaleRatio - 1) > SCALE_MISMATCH,
  };
}
