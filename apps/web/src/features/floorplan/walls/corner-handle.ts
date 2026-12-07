import { distance, EPSILON, sub, type Id } from '@el-karta/core';
import { modelStore } from '@/model/store';
import type { CanvasContext, CanvasPointer, Handle } from '../canvas/extension';
import { selectedIds } from '../canvas/selection';
import { editorStore } from '../editor-store';
import { cornerAt, detachedEnds, fixedEnds, moveEnds, putWalls } from './corner';
import { snapPointer } from '../snapping/snapping';
import type { WallEnd } from './wall-outline';
import { wallsStore } from './walls-store';

const wallsOf = (floorId: Id) => modelStore.getState().model?.floors[floorId]?.data.walls;

/** The dragged corner snapped like a new point, with angle steps from the moving walls' far ends. */
function target(p: CanvasPointer, ctx: CanvasContext) {
  const walls = wallsOf(ctx.floorId);
  const drag = wallsStore.getState().drag;
  if (!walls || drag?.kind !== 'corner' || drag.floorId !== ctx.floorId) return null;
  const snap = snapPointer({ ...p, world: sub(p.world, drag.grab) }, ctx, {
    from: fixedEnds(walls, drag.ends),
    ignore: drag.moving,
  });
  return { walls, drag, snap, moved: moveEnds(walls, drag.ends, snap.point) };
}

/**
 * Starts dragging a wall end: every end at that corner, or only the selected walls' ends there
 * when detached (Ctrl/Cmd at the start, or "Lossa hörn").
 */
export function startCornerDrag(
  wallId: Id,
  end: WallEnd,
  start: CanvasPointer,
  ctx: CanvasContext,
) {
  const walls = wallsOf(ctx.floorId);
  const origin = walls?.[wallId]?.[end];
  if (!walls || !origin) return;
  const selected = new Set([...selectedIds(editorStore.getState().selection, 'walls'), wallId]);
  const ends =
    start.modKey || wallsStore.getState().detach
      ? detachedEnds(walls, origin, selected)
      : cornerAt(walls, origin);
  wallsStore.setState({
    drag: {
      kind: 'corner',
      floorId: ctx.floorId,
      origin,
      grab: sub(start.world, origin),
      ends,
      moving: new Set(ends.map((e) => e.wallId)),
      preview: ends.flatMap((e) => walls[e.wallId] ?? []),
    },
  });
}

export function dragCorner(p: CanvasPointer, ctx: CanvasContext) {
  const t = target(p, ctx);
  if (!t) return;
  wallsStore.setState({ snap: t.snap, drag: t.moved ? { ...t.drag, preview: t.moved } : t.drag });
}

export function cancelCornerDrag() {
  if (wallsStore.getState().drag?.kind === 'corner')
    wallsStore.setState({ drag: null, snap: null });
}

/** Commits the move as one undoable edit. A drop that would leave a wall without length is ignored. */
export function endCornerDrag(p: CanvasPointer, ctx: CanvasContext) {
  const t = target(p, ctx);
  cancelCornerDrag();
  if (t?.moved && distance(t.snap.point, t.drag.origin) > EPSILON)
    modelStore.getState().apply(putWalls(ctx.floorId, t.moved));
}

/**
 * A wall end. Dragging it moves every wall end at that corner and commits the move as one
 * undoable edit. Detached (Ctrl/Cmd at the start, or the "Lossa hörn" toggle) it moves only the
 * selected walls' ends there. A drop that would leave a wall without length is ignored.
 */
export const cornerHandle: Handle<{ wallId: Id; end: WallEnd }> = {
  name: 'wall-corner',
  onDragStart: ({ wallId, end }, start, _p, ctx) => {
    startCornerDrag(wallId, end, start, ctx);
  },
  onDrag: (_payload, p, ctx) => {
    dragCorner(p, ctx);
  },
  onDragEnd: (_payload, p, ctx) => {
    endCornerDrag(p, ctx);
  },
  onDragCancel: cancelCornerDrag,
};
