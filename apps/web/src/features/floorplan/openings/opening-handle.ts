import {
  add,
  EPSILON,
  leftNormal,
  normalize,
  offsetAlong,
  putSpaceItem,
  scale,
  sub,
  type Id,
  type Opening,
  type Wall,
} from '@el-karta/core';
import { HANDLE_GLYPH } from '@/ui/theme/handles';
import { glyphHit, touchReach, type HandleSpot } from '../canvas/handle-layout';
import { modelStore } from '@/model/store';
import type { CanvasContext, CanvasPointer, Handle } from '../canvas/extension';
import { snappingStore } from '../snapping/snapping';
import { openingsStore, type OpeningPart } from './openings-store';
import {
  moveOpeningEdge,
  openingFrame,
  slideOpeningTo,
  type OpeningEdge,
  type OpeningFrame,
} from './resize';

const floorOf = (floorId: Id) => modelStore.getState().model?.floors[floorId];

const changed = (a: Opening, b: Opening) =>
  Math.abs(a.offset - b.offset) > EPSILON || Math.abs(a.width - b.width) > EPSILON;

const rounds = (p: CanvasPointer) => snappingStore.getState().enabled && !p.altKey;

interface OpeningDragSpec<P extends { id: Id }> {
  name: string;
  part: (payload: P) => OpeningPart;
  /** Metres from the wall's end `a` to the part of the opening that follows the pointer. */
  anchor: (opening: Opening, payload: P) => number;
  /** The opening with that part moved to `at` metres from the wall's end `a`, or null. */
  move: (
    frame: OpeningFrame,
    opening: Opening,
    payload: P,
    at: number,
    round: boolean,
  ) => Opening | null;
}

/**
 * A handle that changes one opening along its wall: the part at `anchor` follows the pointer, kept
 * where it was grabbed. The opening is drawn from the store while dragged, and the drop is one
 * undoable edit.
 */
function openingDragHandle<P extends { id: Id }>(spec: OpeningDragSpec<P>): Handle<P> {
  const target = (payload: P, p: CanvasPointer, ctx: CanvasContext) => {
    const drag = openingsStore.getState().drag;
    const floor = floorOf(ctx.floorId);
    const opening = floor?.data.openings[payload.id];
    const frame = opening && openingFrame(floor.data, opening);
    if (!opening || !frame || drag?.floorId !== ctx.floorId || drag.id !== payload.id) return null;
    const at = offsetAlong(frame.wall, p.world) - drag.grab;
    return { drag, opening, moved: spec.move(frame, opening, payload, at, rounds(p)) ?? opening };
  };
  const stop = () => {
    openingsStore.setState({ drag: null });
  };
  return {
    name: spec.name,
    onDragStart: (payload, start, _p, ctx) => {
      const floor = floorOf(ctx.floorId);
      const opening = floor?.data.openings[payload.id];
      const wall = opening && floor.data.walls[opening.wallId];
      if (!opening || !wall) return;
      openingsStore.setState({
        drag: {
          floorId: ctx.floorId,
          id: payload.id,
          part: spec.part(payload),
          grab: offsetAlong(wall, start.world) - spec.anchor(opening, payload),
          opening,
        },
      });
    },
    onDrag: (payload, p, ctx) => {
      const t = target(payload, p, ctx);
      if (t) openingsStore.setState({ drag: { ...t.drag, opening: t.moved } });
    },
    onDragEnd: (payload, p, ctx) => {
      const t = target(payload, p, ctx);
      stop();
      if (t && changed(t.opening, t.moved))
        modelStore.getState().apply(putSpaceItem(ctx.floorId, 'openings', t.moved));
    },
    onDragCancel: stop,
  };
}

/**
 * An opening, dragged along its own wall. It stays within the wall's ends and is nudged beside
 * other openings rather than over them.
 */
export const openingSlide = openingDragHandle<{ id: Id }>({
  name: 'opening-slide',
  part: () => 'slide',
  anchor: (opening) => opening.offset,
  move: (frame, opening, _payload, at, round) => slideOpeningTo(frame, opening, at, round),
});

const edgeAt = (opening: Opening, edge: OpeningEdge) =>
  edge === 'start' ? opening.offset : opening.offset + opening.width;

/** One edge of a selected opening, dragged along the wall to change its width from that side. */
export const openingEdgeHandle = openingDragHandle<{ id: Id; edge: OpeningEdge }>({
  name: 'opening-edge',
  part: ({ edge }) => edge,
  anchor: (opening, { edge }) => edgeAt(opening, edge),
  move: (frame, opening, { edge }, at, round) => moveOpeningEdge(frame, opening, edge, at, round),
});

/** A handle of the only selected opening: its slide arrow or an edge dot. */
export interface OpeningHandle {
  part: OpeningPart;
  spot: HandleSpot;
}

/** Between the wall's face and the slide arrow, in screen pixels. */
const SLIDE_GAP_PX = 6;

/**
 * The handles of a selected opening, in plan metres: a dot on each edge on the wall's centre line,
 * pushed apart along the wall when the opening is narrow on screen, and the slide double arrow
 * along the wall outside its left face, as far out as it must be for the touch areas to stay
 * apart. Empty for a wall without length.
 */
export function openingHandles(
  wall: Wall,
  opening: Opening,
  pxToWorld: (px: number) => number,
): OpeningHandle[] {
  const along = normalize(sub(wall.b, wall.a));
  if (along.x === 0 && along.y === 0) return [];
  const across = leftNormal(along);
  const perPx = pxToWorld(1);
  const centre = add(wall.a, scale(along, opening.offset + opening.width / 2));
  const halfPx = Math.max(opening.width / 2 / perPx, touchReach('resize') + 1);
  // Pixels along the wall from the arrow's hit segment to a dot, and how far apart they must be.
  const clear = Math.max(0, halfPx - glyphHit('slide').along);
  const apart = touchReach('slide') + touchReach('resize') + 1;
  const outPx = Math.max(
    wall.thickness / 2 / perPx + SLIDE_GAP_PX + HANDLE_GLYPH['double-arrow'].width / 2,
    clear >= apart ? 0 : Math.sqrt(apart * apart - clear * clear),
  );
  const edge = (part: 'start' | 'end', sign: number): OpeningHandle => ({
    part,
    spot: {
      action: 'resize',
      at: add(centre, scale(along, sign * halfPx * perPx)),
      dir: scale(along, sign),
    },
  });
  return [
    {
      part: 'slide',
      spot: { action: 'slide', at: add(centre, scale(across, outPx * perPx)), dir: along },
    },
    edge('start', -1),
    edge('end', 1),
  ];
}
