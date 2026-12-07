import { dot, EPSILON, sub, type Id } from '@el-karta/core';
import { modelStore } from '@/model/store';
import type { CanvasContext, CanvasPointer, Handle } from '../canvas/extension';
import { snappingStore, snapTolerance } from '../snapping/snapping';
import { putWalls } from './corner';
import type { Face } from './face-handles';
import { planWallMove } from './move-wall';
import { dragWallFace, faceSign } from './thickness';
import { wallsStore } from './walls-store';

const wallsOf = (floorId: Id) => modelStore.getState().model?.floors[floorId]?.data.walls;

/** Where the pointer puts the dragged face and what that does to the walls. */
function target(p: CanvasPointer, ctx: CanvasContext) {
  const walls = wallsOf(ctx.floorId);
  const drag = wallsStore.getState().drag;
  if (!walls || drag?.kind !== 'thickness' || drag.floorId !== ctx.floorId) return null;
  const { wall, normal } = drag.plan;
  const offset = dot(sub(p.world, wall.a), normal) - drag.grab;
  const snapping = snappingStore.getState().enabled && !p.altKey;
  const result = dragWallFace(walls, drag.plan, offset, {
    face: drag.face,
    mode: drag.mode,
    reach: snapping ? snapTolerance(p, ctx) : null,
  });
  // A symmetric change moves no joined wall, but they stay in the preview (hidden in the layer).
  const changed = new Map(result.walls?.map((w) => [w.id, w] as const));
  const preview = [...drag.moving].flatMap((id) => changed.get(id) ?? walls[id] ?? []);
  return { drag, preview, ...result };
}

/**
 * Starts dragging a wall face: that face only, or both faces when Shift is held at the start or
 * "Symmetrisk tjocklek" is on.
 */
export function startFaceDrag(wallId: Id, face: Face, start: CanvasPointer, ctx: CanvasContext) {
  const walls = wallsOf(ctx.floorId);
  const plan = walls && planWallMove(walls, wallId);
  if (!walls || !plan) return;
  const at = (faceSign(face) * plan.wall.thickness) / 2;
  wallsStore.setState({
    snap: null,
    drag: {
      kind: 'thickness',
      floorId: ctx.floorId,
      plan,
      face,
      mode: start.shiftKey || wallsStore.getState().symmetric ? 'symmetric' : 'face',
      grab: dot(sub(start.world, plan.wall.a), plan.normal) - at,
      thickness: plan.wall.thickness,
      snap: null,
      moving: plan.moving,
      preview: [...plan.moving].flatMap((id) => walls[id] ?? []),
    },
  });
}

export function dragFace(p: CanvasPointer, ctx: CanvasContext) {
  const t = target(p, ctx);
  if (!t) return;
  wallsStore.setState({
    drag: t.walls
      ? { ...t.drag, preview: t.preview, thickness: t.thickness, snap: t.snap }
      : { ...t.drag, snap: null },
  });
}

export function cancelFaceDrag() {
  if (wallsStore.getState().drag?.kind === 'thickness') wallsStore.setState({ drag: null });
}

/** Commits the new thickness as one undoable edit. */
export function endFaceDrag(p: CanvasPointer, ctx: CanvasContext) {
  const t = target(p, ctx);
  cancelFaceDrag();
  if (t?.walls && Math.abs(t.thickness - t.drag.plan.wall.thickness) > EPSILON)
    modelStore.getState().apply(putWalls(ctx.floorId, t.walls));
}

/** The bar on a selected wall's face (`startFaceDrag`). */
export const thicknessHandle: Handle<{ wallId: Id; face: Face }> = {
  name: 'wall-thickness',
  onDragStart: ({ wallId, face }, start, _p, ctx) => {
    startFaceDrag(wallId, face, start, ctx);
  },
  onDrag: (_payload, p, ctx) => {
    dragFace(p, ctx);
  },
  onDragEnd: (_payload, p, ctx) => {
    endFaceDrag(p, ctx);
  },
  onDragCancel: cancelFaceDrag,
};
