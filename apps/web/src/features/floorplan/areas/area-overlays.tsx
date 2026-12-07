import { distance, type Id, type Pt } from '@el-karta/core';
import { memo, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Circle, Label, Line, Tag, Text } from 'react-konva';
import { useModelStore } from '@/model/store';
import { useCanvasColors } from '@/ui/theme/tokens';
import { useEditorStore, type Drawing } from '../editor-store';
import type { CanvasContext } from '../canvas/extension';
import { handle } from '../canvas/hit';
import { touchReach, type HandleSpot } from '../canvas/handle-layout';
import { HandleGlyph } from '../canvas/handle-shapes';
import { ScreenLabel } from '../canvas/screen-label';
import { canvasFont } from '../canvas/theme';
import { SnapMarker } from '../snapping/snap-marker';
import { AREA_COLLECTIONS, type AreaCollection } from './area-edits';
import { midpointHandle, vertexHandle } from './area-handles';
import { AREA_DRAWING_TOOLS, fillRoomTool } from './area-tools';
import { useAreasUi, type AreasUiState } from './areas-ui-store';
import { flat, labelPlacement, ZONE_LABEL_OFFSET_PX } from './bounds';
import { areaColors } from './colors';

const VERTEX_PX = 6;
const MIDPOINT_PX = 4;
const NOTICE_MARGIN_PX = 12;
const NOTICE_MAX_WIDTH_PX = 420;

/**
 * The polygon being drawn, the room the fill tool would make, an area being reshaped, the snap
 * marker and notices.
 */
export function AreaDrafts({ ctx }: { ctx: CanvasContext }) {
  const c = useCanvasColors();
  const colors = areaColors(c);
  const tool = useEditorStore((s) => s.tool);
  const drawing = useEditorStore((s) => s.drawing);
  const scale = useEditorStore((s) => s.viewport.scale);
  const snap = useAreasUi((s) => s.snap);
  const fill = useAreasUi((s) => s.fill);
  const drag = useAreasUi((s) => s.drag);
  return (
    <>
      {drag && <ReshapedArea drag={drag} ctx={ctx} />}
      {fill && tool === fillRoomTool.id && (
        <Line
          points={flat(fill)}
          closed
          fill={colors.draftFill}
          stroke={colors.draft}
          strokeWidth={2}
          strokeScaleEnabled={false}
          listening={false}
        />
      )}
      {drawing && AREA_DRAWING_TOOLS.has(tool) && <DraftPolygon drawing={drawing} scale={scale} />}
      {snap && <SnapMarker snap={snap} scale={scale} />}
      <AreaNotice />
    </>
  );
}

/**
 * The area a vertex or midpoint drag is reshaping, drawn here instead of on the areas layer so the
 * drag redraws only the overlays.
 */
function ReshapedArea({
  drag,
  ctx,
}: {
  drag: NonNullable<AreasUiState['drag']>;
  ctx: CanvasContext;
}) {
  const c = useCanvasColors();
  const colors = areaColors(c);
  const name = useModelStore(
    (s) => s.model?.floors[ctx.floorId]?.data[drag.collection][drag.id]?.name,
  );
  const points = useMemo(() => flat(drag.polygon), [drag.polygon]);
  const label = useMemo(() => labelPlacement(drag.polygon), [drag.polygon]);
  const zone = drag.collection === 'zones';
  return (
    <>
      <Line
        points={points}
        closed
        fill={zone ? colors.zone : colors.roomSelected}
        stroke={c.selection.stroke}
        strokeWidth={zone ? 2 : 1}
        dash={[6, 4]}
        dashEnabled={zone}
        strokeScaleEnabled={false}
        perfectDrawEnabled={false}
        listening={false}
      />
      {name !== undefined && (
        <ScreenLabel
          text={name}
          at={label.at}
          maxWidth={label.width}
          offsetYPx={zone ? ZONE_LABEL_OFFSET_PX : 0}
          fill={zone ? colors.zoneStroke : c.canvas.label}
        />
      )}
    </>
  );
}

/**
 * Why the last action did nothing, as a banner across the top of the canvas. It is laid out in
 * screen pixels and wraps to the canvas width, so it fits a phone.
 */
function AreaNotice() {
  const c = useCanvasColors();
  const colors = areaColors(c);
  const { t } = useTranslation();
  const notice = useAreasUi((s) => s.notice);
  const viewport = useEditorStore((s) => (notice ? s.viewport : null));
  const canvasWidth = useEditorStore((s) => s.size.width);
  if (!notice || !viewport) return null;
  const width = Math.min(canvasWidth - 2 * NOTICE_MARGIN_PX, NOTICE_MAX_WIDTH_PX);
  if (width <= 0) return null;
  const left = (canvasWidth - width) / 2;
  return (
    <Label
      x={(left - viewport.x) / viewport.scale}
      y={(NOTICE_MARGIN_PX - viewport.y) / viewport.scale}
      scaleX={1 / viewport.scale}
      scaleY={1 / viewport.scale}
      listening={false}
    >
      <Tag fill={colors.noticeBackground} stroke={c.issue.error} strokeWidth={1} cornerRadius={6} />
      <Text
        text={t(notice, { count: 1 })}
        width={width}
        padding={8}
        wrap="word"
        fontSize={13}
        fontFamily={canvasFont}
        fill={c.issue.error}
      />
    </Label>
  );
}

function DraftPolygon({ drawing, scale }: { drawing: Drawing; scale: number }) {
  const c = useCanvasColors();
  const colors = areaColors(c);
  const { points, hover } = drawing;
  const first = points[0];
  const path = hover ? [...points, hover] : points;
  return (
    <>
      {points.length >= 2 && (
        <Line
          points={flat(points)}
          closed
          fill={colors.draftFill}
          strokeEnabled={false}
          listening={false}
        />
      )}
      <Line
        points={flat(path)}
        stroke={colors.draft}
        strokeWidth={2}
        strokeScaleEnabled={false}
        listening={false}
      />
      {hover && first && points.length >= 2 && (
        <Line
          points={flat([hover, first])}
          stroke={colors.draft}
          strokeWidth={1}
          dash={[4, 4]}
          strokeScaleEnabled={false}
          listening={false}
        />
      )}
      {points.map((p, i) => (
        <Circle
          key={i}
          x={p.x}
          y={p.y}
          // The first corner is larger once tapping it would close the polygon.
          radius={(i === 0 && points.length >= 3 ? VERTEX_PX : MIDPOINT_PX) / scale}
          fill={colors.handle}
          stroke={colors.draft}
          strokeWidth={1.5}
          strokeScaleEnabled={false}
          listening={false}
        />
      ))}
    </>
  );
}

/** Vertex and midpoint handles on the selected rooms and zones, hidden while drawing. */
export function AreaHandles({ ctx }: { ctx: CanvasContext }) {
  const data = useModelStore((s) => s.model?.floors[ctx.floorId]?.data);
  const selection = useEditorStore((s) => s.selection);
  const drawing = useEditorStore((s) => s.drawing);
  const scale = useEditorStore((s) => s.viewport.scale);
  const dragging = useAreasUi((s) => s.drag?.id);
  if (!data || drawing) return null;
  return selection.map(({ collection, id }) => {
    const areaCollection = AREA_COLLECTIONS.find((c) => c === collection);
    const area = areaCollection && data[areaCollection][id];
    if (!areaCollection || !area || id === dragging) return null;
    return (
      <PolygonHandles
        key={id}
        collection={areaCollection}
        id={id}
        polygon={area.polygon}
        scale={scale}
      />
    );
  });
}

/** A midpoint handle shows only where its edge leaves room for it between the corner dots. */
const MIDPOINT_ROOM_PX = 4 * (touchReach('resize') + 1);

const PolygonHandles = memo(function PolygonHandles({
  collection,
  id,
  polygon,
  scale,
}: {
  collection: AreaCollection;
  id: Id;
  polygon: readonly Pt[];
  scale: number;
}) {
  const c = useCanvasColors();
  const dot = (at: Pt): HandleSpot => ({ action: 'resize', at, dir: { x: 1, y: 0 } });
  return (
    <>
      {polygon.map((p, index) => {
        const next = polygon[(index + 1) % polygon.length]!;
        if (distance(p, next) * scale < MIDPOINT_ROOM_PX) return null;
        return (
          <HandleGlyph
            key={`m${index}`}
            spot={dot({ x: (p.x + next.x) / 2, y: (p.y + next.y) / 2 })}
            colors={c}
            state="faded"
            hit={handle(midpointHandle, { collection, id, index })}
          />
        );
      })}
      {polygon.map((p, index) => (
        <HandleGlyph
          key={`v${index}`}
          spot={dot(p)}
          colors={c}
          hit={handle(vertexHandle, { collection, id, index })}
        />
      ))}
    </>
  );
});
