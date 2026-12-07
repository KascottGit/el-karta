import { add, distance, scale as scaled, type Pt, type Wall } from '@el-karta/core';
import { Fragment, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Arrow, Circle, Line } from 'react-konva';
import { useModelStore } from '@/model/store';
import { useCanvasColors, type CanvasColors } from '@/ui/theme/tokens';
import { useEditorStore } from '../editor-store';
import type { CanvasContext } from '../canvas/extension';
import { handle } from '../canvas/hit';
import { ScreenLabel } from '../canvas/screen-label';
import { selectedIds } from '../canvas/selection';
import { wallColors } from './colors';
import { formatDecimal } from '../fields/numbers';
import { cornerHandle } from './corner-handle';
import { wallMoveHandle } from './move-wall-handle';
import { wallsMovable } from './move-wall-tool';
import { faceHandles } from './face-handles';
import { thicknessHandle } from './thickness-handle';
import { endKey, jointEnds, wallOutline } from './wall-outline';
import { WALL_TOOL } from './wall-tool';
import { WallShape } from './walls-layer';
import { useWallsStore } from './walls-store';
import { SnapMarker } from '../snapping/snap-marker';

const HANDLE_PX = 6;
/** The grip's hit stroke: it is grabbed up to 9 px from its middle, the arrow from 9 px out. */
const GRIP_HIT_PX = 12;

/**
 * Everything the walls feature draws above the model: the polyline being drawn, a dragged corner
 * or wall, the snap marker, corner handles and the handle stacks on the faces.
 */
export function WallsOverlay({ ctx }: { ctx: CanvasContext }) {
  return (
    <>
      <Draft />
      <DragPreview ctx={ctx} />
      <WallSnapMarker />
      <CornerHandles ctx={ctx} />
      <FaceStacks ctx={ctx} />
      <ThicknessFeedback ctx={ctx} />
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

/**
 * Draggable ends of the selected walls; dragging one moves the whole corner. Hidden while a shape
 * is drawn or the wall tool is active, so a drag from the last point of a polyline is not taken
 * by a corner under it.
 */
function CornerHandles({ ctx }: { ctx: CanvasContext }) {
  const c = useCanvasColors();
  const walls = useModelStore((s) => s.model?.floors[ctx.floorId]?.data.walls);
  const selection = useEditorStore((s) => s.selection);
  const scale = useEditorStore((s) => s.viewport.scale);
  const hidden = useEditorStore((s) => s.drawing !== null || s.tool === WALL_TOOL);
  const dragging = useWallsStore((s) => s.drag !== null);
  const ends = useMemo(() => {
    if (!walls || dragging || hidden) return [];
    const seen = new Set<string>();
    return [...selectedIds(selection, 'walls')].flatMap((id) => {
      const wall = walls[id];
      if (!wall) return [];
      return (['a', 'b'] as const).flatMap((end) => {
        const key = `${wall[end].x},${wall[end].y}`;
        if (seen.has(key)) return [];
        seen.add(key);
        return [{ wallId: wall.id, end, at: wall[end] }];
      });
    });
  }, [walls, selection, dragging, hidden]);
  return ends.map(({ wallId, end, at }) => (
    <Circle
      key={endKey(wallId, end)}
      {...handle(cornerHandle, { wallId, end })}
      x={at.x}
      y={at.y}
      radius={HANDLE_PX / scale}
      fill={wallColors(c).handle}
      stroke={c.selection.stroke}
      strokeWidth={2}
      strokeScaleEnabled={false}
    />
  ));
}

const gripStyle = (c: CanvasColors) =>
  ({
    closed: true,
    fill: wallColors(c).handle,
    stroke: c.selection.stroke,
    strokeWidth: 2,
    strokeScaleEnabled: false,
  }) as const;

/**
 * The stack outside each face of the selected wall (`faceHandles`): the thickness grip on the face
 * and the double arrow that moves the wall along its normal.
 */
function FaceStacks({ ctx }: { ctx: CanvasContext }) {
  const c = useCanvasColors();
  const walls = useModelStore((s) => s.model?.floors[ctx.floorId]?.data.walls);
  const selection = useEditorStore((s) => s.selection);
  const scale = useEditorStore((s) => s.viewport.scale);
  const movable = useEditorStore(wallsMovable);
  const dragging = useWallsStore((s) => s.drag !== null);
  const stacks = useMemo(
    () =>
      walls && movable && !dragging
        ? [...selectedIds(selection, 'walls')].flatMap((id) => {
            const wall = walls[id];
            const faces = wall && faceHandles(wall, (px) => px / scale);
            return faces ? faces.map((f) => ({ wallId: id, ...f })) : [];
          })
        : [],
    [walls, selection, movable, dragging, scale],
  );
  return stacks.map(({ wallId, face, grip, arrow: [from, to] }) => (
    <Fragment key={`${wallId}:${face}`}>
      <Arrow
        {...handle(wallMoveHandle, { wallId })}
        points={[from.x, from.y, to.x, to.y]}
        pointerAtBeginning
        pointerLength={7 / scale}
        pointerWidth={9 / scale}
        fill={c.selection.stroke}
        stroke={c.selection.stroke}
        strokeWidth={2.5}
        strokeScaleEnabled={false}
        hitStrokeWidth={HANDLE_PX * 2}
      />
      {/* Over the arrow, whose wide hit stroke reaches past its tip onto the grip; the grip's own
          wide hit stroke gives a fingertip a few pixels either side of its 6 px. */}
      <Line
        {...handle(thicknessHandle, { wallId, face })}
        points={flat(grip)}
        {...gripStyle(c)}
        hitStrokeWidth={GRIP_HIT_PX}
      />
    </Fragment>
  ));
}

/**
 * While a face is dragged: its grip where the face now is, the thickness in centimetres at the outer
 * end of the hidden move arrow, clear of the grip, and the face or wall end it snapped to.
 */
function ThicknessFeedback({ ctx }: { ctx: CanvasContext }) {
  const { t } = useTranslation();
  const c = useCanvasColors();
  const drag = useWallsStore((s) =>
    s.drag?.kind === 'thickness' && s.drag.floorId === ctx.floorId ? s.drag : null,
  );
  const scale = useEditorStore((s) => s.viewport.scale);
  if (!drag) return null;
  const wall = drag.preview.find((w) => w.id === drag.plan.wall.id);
  const stack = wall && faceHandles(wall, (px) => px / scale)?.find((f) => f.face === drag.face);
  if (!stack) return null;
  const target = drag.snap?.target;
  const marker = {
    stroke: c.snap,
    strokeWidth: 2,
    strokeScaleEnabled: false,
    listening: false,
  } as const;
  return (
    <>
      {target?.kind === 'face' && <Line points={flat([target.from, target.to])} {...marker} />}
      {target?.kind === 'end' && (
        <SnapMarker
          snap={{ point: target.at, kind: 'endpoint', targets: [{ kind: 'endpoint' }] }}
          scale={scale}
        />
      )}
      <Line points={flat(stack.grip)} {...gripStyle(c)} listening={false} />
      <ScreenLabel
        text={t('walls.thicknessLabel', { cm: formatDecimal(drag.thickness * 100, 1) })}
        at={stack.arrow[1]}
        maxWidth={0}
        minWidthPx={80}
        fill={c.selection.stroke}
      />
    </>
  );
}
