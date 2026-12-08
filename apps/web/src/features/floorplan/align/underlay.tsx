import type { FloorData, FloorFrame } from '@el-karta/core';
import { underlayFrame } from './picking';
import type Konva from 'konva';
import { useMemo } from 'react';
import { Group, Shape } from 'react-konva';
import { useModelStore } from '@/model/store';
import { useCanvasColors } from '@/ui/theme/tokens';
import { useEditorStore } from '../editor-store';
import type { CanvasContext } from '../canvas/extension';
import { endKey, jointEnds, wallOutline } from '../walls/wall-outline';
import { useAlign } from './align-store';
import { ALIGN_TOOL } from './tools';
import { useReference } from './use-reference';

const WALL_OPACITY = 0.45;
const ROOM_OPACITY = 0.6;

type Polygons = readonly (readonly number[])[];

/** Closed polygons as one path, so thousands of walls are one node. */
const pathOf = (polygons: Polygons) => (context: Konva.Context, shape: Konva.Shape) => {
  context.beginPath();
  for (const points of polygons) {
    context.moveTo(points[0]!, points[1]!);
    for (let i = 2; i < points.length; i += 2) context.lineTo(points[i]!, points[i + 1]!);
    context.closePath();
  }
  context.fillStrokeShape(shape);
};

function wallPolygons(walls: FloorData['walls']): Polygons {
  const joints = jointEnds(walls);
  return Object.values(walls).map((w) =>
    wallOutline(w, joints.has(endKey(w.id, 'a')), joints.has(endKey(w.id, 'b'))),
  );
}

const roomPolygons = (rooms: FloorData['rooms']): Polygons =>
  Object.values(rooms)
    .filter((r) => r.polygon.length >= 3)
    .map((r) => r.polygon.flatMap((p) => [p.x, p.y]));

/**
 * While the align tool is active, the reference floor's walls (and its rooms as faint outlines),
 * placed in this floor's plan by `underlayFrame` as one group transform. While the underlay is
 * dragged it follows the previewed placement.
 */
export function Underlay({ ctx }: { ctx: CanvasContext }) {
  const active = useEditorStore((s) => s.tool === ALIGN_TOOL);
  const referenceId = useReference(ctx.floorId);
  const floor = useModelStore((s) => s.model?.floors[ctx.floorId]?.data);
  const reference = useModelStore((s) =>
    referenceId ? s.model?.floors[referenceId]?.data : undefined,
  );
  const draft = useAlign((s) => (s.floorId === ctx.floorId ? s.fineTune?.placement : undefined));
  if (!active || !floor || !reference) return null;
  const frame = underlayFrame(floor, reference, draft ?? floor.placement);
  return <UnderlayShapes frame={frame} reference={reference} />;
}

function UnderlayShapes({ frame, reference }: { frame: FloorFrame; reference: FloorData }) {
  const c = useCanvasColors();
  const drawWalls = useMemo(() => pathOf(wallPolygons(reference.walls)), [reference.walls]);
  const drawRooms = useMemo(() => pathOf(roomPolygons(reference.rooms)), [reference.rooms]);
  return (
    <Group
      name="align-underlay"
      x={frame.offset.x}
      y={frame.offset.y}
      rotation={frame.rotation}
      listening={false}
    >
      <Shape
        sceneFunc={drawRooms}
        stroke={c.align.reference}
        strokeWidth={1}
        strokeScaleEnabled={false}
        dash={[4, 4]}
        opacity={ROOM_OPACITY}
        perfectDrawEnabled={false}
      />
      <Shape
        sceneFunc={drawWalls}
        fill={c.align.reference}
        stroke={c.align.reference}
        strokeWidth={1}
        strokeScaleEnabled={false}
        opacity={WALL_OPACITY}
        perfectDrawEnabled={false}
      />
    </Group>
  );
}
