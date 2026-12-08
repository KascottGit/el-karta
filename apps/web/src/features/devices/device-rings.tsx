import type { Pt } from '@el-karta/core';
import type Konva from 'konva';
import { memo, useMemo } from 'react';
import { Shape } from 'react-konva';
import { SELECTED_MARKER_PX } from './marker-style';

const RING_PX = SELECTED_MARKER_PX + 5;
const RING_WIDTH_PX = 3;

/**
 * Rings of constant screen size around device markers, all in one shape; the zoom is read when
 * they are drawn. `gapPx` widens them, so rings of two kinds around one device stay apart.
 */
export const DeviceRings = memo(function DeviceRings({
  at,
  color,
  gapPx = 0,
}: {
  at: readonly Pt[];
  color: string;
  gapPx?: number;
}) {
  const sceneFunc = useMemo(
    () => (context: Konva.Context, node: Konva.Shape) => {
      const r = (RING_PX + gapPx) / node.getAbsoluteScale().x;
      context.beginPath();
      for (const { x, y } of at) {
        context.moveTo(x + r, y);
        context.arc(x, y, r, 0, Math.PI * 2);
      }
      context.strokeShape(node);
    },
    [at, gapPx],
  );
  return (
    <Shape
      sceneFunc={sceneFunc}
      stroke={color}
      strokeWidth={RING_WIDTH_PX}
      strokeScaleEnabled={false}
      listening={false}
      perfectDrawEnabled={false}
    />
  );
});
