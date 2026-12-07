import type { Id, Pt, Snap, Wall } from '@el-karta/core';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import type { WallHandleMode } from '@/ui/theme/handles';
import { editorStore, type EditorState } from '../editor-store';
import type { EndRef } from './corner';
import type { Face } from './face-handles';
import type { FaceSnap } from './face-snap';
import type { WallMovePlan } from './move-wall';
import type { ThicknessMode } from './thickness';

export const WALL_THICKNESS = { interior: 0.12, exterior: 0.3 } as const;

interface DragBase {
  floorId: Id;
  /** Stable for the whole drag, so the walls layer re-renders only when the drag starts and ends. */
  moving: ReadonlySet<Id>;
  /** The walls in `moving`, drawn from here instead of the model meanwhile. */
  preview: readonly Wall[];
}

/** A corner being dragged. */
export interface CornerDrag extends DragBase {
  kind: 'corner';
  /** Where the corner was when the drag started. */
  origin: Pt;
  /** From the corner to where it was grabbed; a handle pushed off a short wall's end is not on it. */
  grab: Pt;
  ends: readonly EndRef[];
}

/** A wall being moved along its normal. */
export interface WallMoveDrag extends DragBase {
  kind: 'move';
  plan: WallMovePlan;
  /** How far along the normal from the wall's centre line it was grabbed, in metres. */
  grab: number;
}

/** A wall face being dragged to change the thickness (M9c decision 4). */
export interface ThicknessDrag extends DragBase {
  kind: 'thickness';
  plan: WallMovePlan;
  face: Face;
  /** Read once when the drag starts: Shift or the "Symmetrisk tjocklek" toggle. */
  mode: ThicknessMode;
  /** How far along the wall's left normal from the dragged face it was grabbed, in metres. */
  grab: number;
  /** The previewed thickness, shown while dragging. */
  thickness: number;
  snap: FaceSnap | null;
}

export type WallDrag = CornerDrag | WallMoveDrag | ThicknessDrag;

/**
 * UI state of the walls feature, never saved or undone: settings for new walls (kept for the
 * session) and previews of the snap target and a corner or wall being dragged.
 */
export interface WallsState {
  thickness: number;
  /** The floor the polyline in the editor store's `drawing` belongs to, so it is committed there. */
  drawingFloorId: Id | null;
  snap: Snap | null;
  drag: WallDrag | null;
  /**
   * "Lossa hörn": corner drags move only the selected walls' ends (M9c decision 3). Switched off
   * whenever the selection or the floor changes, so it never applies to a wall it was not turned
   * on for.
   */
  detach: boolean;
  /** "Symmetrisk tjocklek": a face grip changes the thickness on both sides. Kept for the session. */
  symmetric: boolean;
  /**
   * Which handles a single selected wall shows, in 2D and 3D (decision 11). Back to `move`
   * whenever the selection or the floor changes.
   */
  mode: WallHandleMode;
}

export const wallsStore = createStore<WallsState>()(() => ({
  thickness: WALL_THICKNESS.interior,
  drawingFloorId: null,
  snap: null,
  drag: null,
  detach: false,
  symmetric: false,
  mode: 'move',
}));

editorStore.subscribe((now, before) => {
  const { detach, mode } = wallsStore.getState();
  if ((detach || mode !== 'move') && !sameSelection(now, before))
    wallsStore.setState({ detach: false, mode: 'move' });
});

/** A new selection array with the same items (such as after an undo) keeps the mode. */
function sameSelection(now: EditorState, before: EditorState) {
  return (
    now.floorId === before.floorId &&
    (now.selection === before.selection ||
      (now.selection.length === before.selection.length &&
        now.selection.every((s, i) => {
          const was = before.selection[i];
          return s.collection === was?.collection && s.id === was.id;
        })))
  );
}

export const useWallsStore = <T>(selector: (state: WallsState) => T): T =>
  useStore(wallsStore, selector);
