import type { FloorCollection, Id } from '@el-karta/core';
import type { HandleName } from './gizmos/handle-names';

export interface View3dItem {
  floorId: Id;
  collection: FloorCollection;
  id: Id;
}

export interface View3dLinkedDevice {
  floorId: Id;
  tone: 'path' | 'circuit' | 'control';
  id: Id;
}

/**
 * Dev-only hook the e2e tests use to find where an item is drawn in the 3D view, since a WebGL
 * canvas has no DOM nodes to locate. The 3D view sets it while mounted in a dev build.
 */
export interface View3dDevHook {
  /** A point on the item in CSS pixels relative to the 3D canvas, or null when it is not visible. */
  screenPosition: (item: View3dItem) => { x: number; y: number } | null;
  /** How many times each floor's merged geometry was built, keyed by floor id. */
  builds: () => Readonly<Record<Id, number>>;
  /** The selected items the 3D view currently highlights. */
  highlighted: () => View3dItem[];
  /** The devices of the focus's linked set the 3D view highlights, on every drawn floor. */
  linked: () => View3dLinkedDevice[];
  /**
   * The floors drawn now, each with the tint of its walls: the floor being aligned (`floor`), its
   * reference floor (`reference`), or null when plain.
   */
  drawnFloors: () => Readonly<Record<Id, 'floor' | 'reference' | null>>;
  /**
   * A handle of the gizmo shown for the selected wall or opening: its centre in CSS pixels relative
   * to the 3D canvas, and for a handle dragged along an axis the unit direction on screen that
   * drags it the positive way (along the wall from `a`, along its left normal, or up). Null when
   * there is no such handle in view.
   */
  gizmoHandle: (
    name: HandleName,
  ) => { x: number; y: number; axis: { x: number; y: number } | null } | null;
}

declare global {
  interface Window {
    __view3d?: View3dDevHook;
  }
}
