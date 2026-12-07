import {
  add,
  distance,
  dot,
  normalize,
  scale as scaled,
  sub,
  wallLength,
  type Id,
  type Pt,
  type Snap,
  type Wall,
} from '@el-karta/core';
import type { TFunction } from 'i18next';
import type Konva from 'konva';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Line, Shape } from 'react-konva';
import { useModelStore } from '@/model/store';
import { HANDLE_GLYPH, type WallHandleMode } from '@/ui/theme/handles';
import { HIT_FILL, useCanvasColors } from '@/ui/theme/tokens';
import { useEditorStore } from '../editor-store';
import type { CanvasContext } from '../canvas/extension';
import { handle } from '../canvas/hit';
import { ScreenLabel } from '../canvas/screen-label';
import { selectedIds, type SelectionItem } from '../canvas/selection';
import { wallColors } from './colors';
import { formatDecimal } from '../fields/numbers';
import { cornerHandle } from './corner-handle';
import { wallMoveHandle } from './move-wall-handle';
import { wallsMovable } from './move-wall-tool';
import { END_GRAB_PX, faceHandles, wallHandles, type Face, type WallHandle } from './face-handles';
import { faceSnapLabel } from './face-snap';
import type { HandleSpot, HandleState } from '../canvas/handle-layout';
import { HandleGlyph, HandleLabel } from '../canvas/handle-shapes';
import { centimetresText, metresText } from '../fields/summary';
import { snapLabelKey, snapLabelKind, type SnapLabelKind } from '../snapping/snap-label';
import { thicknessHandle } from './thickness-handle';
import { endKey, jointEnds, wallOutline } from './wall-outline';
import { WALL_TOOL } from './wall-tool';
import { WallShape } from './walls-layer';
import { useWallsStore, type CornerDrag, type WallDrag, type WallMoveDrag } from './walls-store';
import { SnapMarker } from '../snapping/snap-marker';

/**
 * Everything the walls feature draws above the model: the polyline being drawn, a dragged corner
 * or wall, the snap marker and the handles of the selected walls.
 */
export function WallsOverlay({ ctx }: { ctx: CanvasContext }) {
  return (
    <>
      <Draft />
      <DragPreview ctx={ctx} />
      <WallSnapMarker />
      <ThicknessSnap ctx={ctx} />
      <WallHandles ctx={ctx} />
    </>
  );
}

const flat = (points: readonly Pt[]) => points.flatMap((p) => [p.x, p.y]);

function Draft() {
  const { t } = useTranslation();
  const colors = wallColors(useCanvasColors());
  const drawing = useEditorStore((s) => s.drawing);
  const thickness = useWallsStore((s) => s.thickness);
  const points = useMemo(
    () => (drawing ? (drawing.hover ? [...drawing.points, drawing.hover] : drawing.points) : []),
    [drawing],
  );
  const outlines = useMemo(
    () =>
      points.slice(1).map((b, i) => {
        const wall: Wall = {
          id: String(i),
          a: points[i]!,
          b,
          thickness,
          provenance: { status: 'manual' },
        };
        return wallOutline(wall, i > 0, i < points.length - 2);
      }),
    [points, thickness],
  );
  if (points.length === 0) return null;
  const a = points.at(-2);
  const b = points.at(-1)!;
  const length = a ? distance(a, b) : 0;
  return (
    <>
      {outlines.map((outline, i) => (
        <Line
          key={i}
          points={outline}
          closed
          fill={colors.draft}
          listening={false}
          perfectDrawEnabled={false}
        />
      ))}
      <Line
        points={flat(points)}
        stroke={colors.draftLine}
        strokeWidth={1}
        strokeScaleEnabled={false}
        listening={false}
      />
      {a && length > 0 && (
        <ScreenLabel
          text={t('walls.lengthLabel', { length: formatDecimal(length, 2) })}
          at={scaled(add(a, b), 0.5)}
          maxWidth={length}
          minWidthPx={120}
          fill={colors.draftLine}
        />
      )}
    </>
  );
}

function DragPreview({ ctx }: { ctx: CanvasContext }) {
  const c = useCanvasColors();
  const drag = useWallsStore((s) => (s.drag?.floorId === ctx.floorId ? s.drag : null));
  const walls = useModelStore((s) => s.model?.floors[ctx.floorId]?.data.walls);
  if (!drag || !walls) return null;
  const joints = jointEnds(walls);
  // A moved wall keeps its joints; a dragged corner is capped where it still joins.
  const ends = drag.kind === 'corner' ? drag.ends : [];
  const moved = new Set(ends.map((e) => endKey(e.wallId, e.end)));
  const corner = ends.length > 1;
  return drag.preview.map((wall) => (
    <WallShape
      key={wall.id}
      wall={wall}
      capA={moved.has(endKey(wall.id, 'a')) ? corner : joints.has(endKey(wall.id, 'a'))}
      capB={moved.has(endKey(wall.id, 'b')) ? corner : joints.has(endKey(wall.id, 'b'))}
      color={c.selection.stroke}
      listening={false}
    />
  ));
}

function WallSnapMarker() {
  const snap = useWallsStore((s) => s.snap);
  const scale = useEditorStore((s) => s.viewport.scale);
  if (!snap) return null;
  return <SnapMarker snap={snap} scale={scale} />;
}

type Drawn = { key: string; spot: HandleSpot; hit?: { name: string }; state: HandleState };

const stateOf = (dragging: boolean, pressed: boolean): HandleState =>
  dragging ? (pressed ? 'pressed' : 'faded') : 'idle';

/** Which face a wall move was grabbed on: the side of the centre line the pointer was. */
const grabbedFace = (drag: WallMoveDrag): Face => (drag.grab >= 0 ? 'left' : 'right');

/**
 * The handles of the selected walls. A single wall the select or move-wall tool can move shows
 * the handles of its mode (`wallHandles`); several walls, or a wall under another tool, show a dot
 * on each end. Hidden while a shape is drawn or the wall tool is active, so a drag from the last
 * point of a polyline is not taken by a corner under it. While one is dragged they follow the
 * preview, the dragged one pressed and the others faded, with the measurement beside it.
 */
function WallHandles({ ctx }: { ctx: CanvasContext }) {
  const { t } = useTranslation();
  const c = useCanvasColors();
  const walls = useModelStore((s) => s.model?.floors[ctx.floorId]?.data.walls);
  const selection = useEditorStore((s) => s.selection);
  const scale = useEditorStore((s) => s.viewport.scale);
  const hidden = useEditorStore((s) => s.drawing !== null || s.tool === WALL_TOOL);
  const movable = useEditorStore(wallsMovable);
  const drag = useWallsStore((s) => (s.drag?.floorId === ctx.floorId ? s.drag : null));
  const snap = useWallsStore((s) => s.snap);
  const mode = useWallsStore((s) => s.mode);
  const detach = useWallsStore((s) => s.detach);
  const drawn = useMemo(() => {
    if (!walls || hidden) return { handles: [] as Drawn[], label: null };
    const toWorld = (px: number) => px / scale;
    const ids = [...selectedIds(selection, 'walls')];
    const now = (id: Id) => drag?.preview.find((w) => w.id === id) ?? walls[id];
    const single = movable && ids.length === 1 ? now(ids[0]!) : undefined;
    if (single) return modeHandles(single, mode, detach, drag, toWorld);
    return {
      handles: endDots(
        ids.flatMap((id) => now(id) ?? []),
        drag,
      ),
      label: drag?.kind === 'corner' ? cornerLabel(drag, ids) : null,
    };
  }, [walls, hidden, scale, selection, drag, movable, mode, detach]);
  const label = drawn.label && labelText(t, drawn.label, drag, snap);
  const grabbed =
    movable && !drag && mode !== 'corners' && !hidden ? singleWall(walls, selection) : null;
  return (
    <>
      {grabbed && <EndGrabs wall={grabbed} scale={scale} />}
      {drawn.handles.map(({ key, spot, hit, state }) => (
        <HandleGlyph key={key} spot={spot} colors={c} state={state} hit={hit} />
      ))}
      {drawn.label && label && (
        <HandleLabel
          at={drawn.label.at}
          dir={drawn.label.dir}
          text={label.text}
          snap={label.snap}
          colors={c}
        />
      )}
    </>
  );
}

function singleWall(
  walls: Readonly<Record<Id, Wall>> | undefined,
  selection: readonly SelectionItem[],
) {
  const ids = [...selectedIds(selection, 'walls')];
  return ids.length === 1 ? (walls?.[ids[0]!] ?? null) : null;
}

/**
 * Invisible press areas on the ends of a single selected wall whose mode shows no corner dots, on
 * top of the walls joined there, so a mouse or Ctrl/Cmd press on an end reaches `wallPressAction`.
 */
function EndGrabs({ wall, scale }: { wall: Wall; scale: number }) {
  const hitFunc = useCallback(
    (context: Konva.Context, shape: Konva.Shape) => {
      context.beginPath();
      context.arc(0, 0, END_GRAB_PX / scale, 0, Math.PI * 2);
      context.closePath();
      context.fillShape(shape);
    },
    [scale],
  );
  return (['a', 'b'] as const).map((end) => (
    <Shape
      key={end}
      {...handle(wallMoveHandle, { wallId: wall.id })}
      x={wall[end].x}
      y={wall[end].y}
      hitFunc={hitFunc}
      fill={HIT_FILL}
      perfectDrawEnabled={false}
    />
  ));
}

/** Where the measurement of a wall drag goes, and what it measures. */
interface WallLabel {
  at: Pt;
  dir: Pt;
  wall: Wall;
}

function modeHandles(
  wall: Wall,
  mode: WallHandleMode,
  detach: boolean,
  drag: WallDrag | null,
  toWorld: (px: number) => number,
): { handles: Drawn[]; label: WallLabel | null } {
  const dragging = drag?.moving.has(wall.id) ?? false;
  // A modifier or a press near an end can start a drag the mode does not show (decision 11).
  const shown: WallHandleMode =
    dragging && drag?.kind === 'corner'
      ? 'corners'
      : dragging && drag?.kind === 'thickness'
        ? 'thickness'
        : mode;
  const pressed = (h: WallHandle) =>
    drag?.kind === 'thickness'
      ? h.kind === 'thickness' && h.face === drag.face
      : drag?.kind === 'move'
        ? h.kind === 'move' && h.face === grabbedFace(drag)
        : drag?.kind === 'corner' &&
          h.kind === 'corner' &&
          drag.ends.some((e) => e.wallId === wall.id && e.end === h.end);
  const handles = wallHandles(wall, shown, toWorld, detach).map((h): Drawn => {
    const key = h.kind === 'corner' ? `corner:${h.end}` : `${h.kind}:${h.face}`;
    const hit = dragging
      ? undefined
      : h.kind === 'corner'
        ? handle(cornerHandle, { wallId: wall.id, end: h.end })
        : h.kind === 'move'
          ? handle(wallMoveHandle, { wallId: wall.id, face: h.face })
          : handle(thicknessHandle, { wallId: wall.id, face: h.face });
    return { key, spot: h.spot, ...(hit && { hit }), state: stateOf(dragging, pressed(h)) };
  });
  if (!drag || !dragging) return { handles, label: null };
  if (drag.kind === 'corner') {
    const end = drag.ends.find((e) => e.wallId === wall.id)?.end;
    const spot = end && wallHandles(wall, 'corners', toWorld)[end === 'a' ? 0 : 1]?.spot;
    return { handles, label: spot ? { at: spot.at, dir: spot.dir, wall } : null };
  }
  const face = drag.kind === 'thickness' ? drag.face : grabbedFace(drag);
  const stack = faceHandles(wall, toWorld)?.find((f) => f.face === face);
  if (!stack) return { handles, label: null };
  const at =
    drag.kind === 'thickness'
      ? add(stack.bar, scaled(stack.out, toWorld(HANDLE_GLYPH.bar.width / 2)))
      : stack.arrow[1];
  return { handles, label: { at, dir: stack.out, wall } };
}

/**
 * Beside the dragged corner, the length of a selected wall that ends there (else of any wall that
 * does), pointing away from that wall.
 */
function cornerLabel(drag: CornerDrag, selected: readonly Id[]): WallLabel | null {
  const ref = drag.ends.find((e) => selected.includes(e.wallId)) ?? drag.ends[0];
  const wall = ref && drag.preview.find((w) => w.id === ref.wallId);
  if (!ref || !wall) return null;
  const at = wall[ref.end];
  const away = normalize(sub(at, ref.end === 'a' ? wall.b : wall.a));
  return { at, dir: away.x === 0 && away.y === 0 ? { x: 1, y: 0 } : away, wall };
}

/** A dot on each end of several selected walls, once per corner. */
function endDots(walls: readonly Wall[], drag: WallDrag | null): Drawn[] {
  const seen = new Set<string>();
  const corner = drag?.kind === 'corner' ? drag : null;
  return walls.flatMap((wall) =>
    (['a', 'b'] as const).flatMap((end): Drawn[] => {
      const at = wall[end];
      const key = `${at.x},${at.y}`;
      if (seen.has(key)) return [];
      seen.add(key);
      const pressed = corner?.ends.some((e) => e.wallId === wall.id && e.end === end) ?? false;
      return [
        {
          key: endKey(wall.id, end),
          spot: { action: 'resize', at, dir: { x: 1, y: 0 } },
          ...(!drag && { hit: handle(cornerHandle, { wallId: wall.id, end }) }),
          state: stateOf(drag !== null, pressed),
        },
      ];
    }),
  );
}

function labelText(
  t: TFunction,
  label: WallLabel,
  drag: WallDrag | null,
  snap: Snap | null,
): { text: string; snap: string | null } | null {
  if (!drag) return null;
  const snapText = (kind: SnapLabelKind | null) => (kind ? t(snapLabelKey(kind)) : null);
  switch (drag.kind) {
    case 'thickness':
      return {
        text: centimetresText(t, drag.thickness),
        snap: snapText(faceSnapLabel(drag.snap)),
      };
    case 'move': {
      const moved = dot(sub(label.wall.a, drag.plan.wall.a), drag.plan.normal);
      return { text: metresText(t, Math.abs(moved)), snap: snapText(snapLabelKind(snap)) };
    }
    case 'corner':
      return { text: metresText(t, wallLength(label.wall)), snap: snapText(snapLabelKind(snap)) };
  }
}

/**
 * While a face is dragged, the face or wall end it snapped to.
 */
function ThicknessSnap({ ctx }: { ctx: CanvasContext }) {
  const c = useCanvasColors();
  const target = useWallsStore((s) =>
    s.drag?.kind === 'thickness' && s.drag.floorId === ctx.floorId ? s.drag.snap?.target : null,
  );
  const scale = useEditorStore((s) => s.viewport.scale);
  if (!target) return null;
  return target.kind === 'face' ? (
    <Line
      points={flat([target.from, target.to])}
      stroke={c.snap}
      strokeWidth={2}
      strokeScaleEnabled={false}
      listening={false}
    />
  ) : (
    <SnapMarker
      snap={{ point: target.at, kind: 'endpoint', targets: [{ kind: 'endpoint' }] }}
      scale={scale}
    />
  );
}
