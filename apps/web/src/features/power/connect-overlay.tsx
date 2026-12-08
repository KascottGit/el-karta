import type { Pt } from '@el-karta/core';
import type Konva from 'konva';
import { memo, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Shape } from 'react-konva';
import { useModelStore } from '@/model/store';
import { useCanvasColors } from '@/ui/theme/tokens';
import { CanvasNotice } from '@/features/floorplan/canvas/canvas-notice';
import type { CanvasContext } from '@/features/floorplan/canvas/extension';
import { useEditorStore } from '@/features/floorplan/editor-store';
import { MEMBER_TONE } from '@/features/devices/appearance';
import { SELECTED_MARKER_PX } from '@/features/devices/marker-style';
import { CONNECT_TOOL, useConnectStore } from './connect-store';
import { connectRings } from './connect-tool';

const RING_PX = SELECTED_MARKER_PX + 5;
const RING_WIDTH_PX = 3;

/**
 * While the connect tool is active: a ring around each device connected to its source on this
 * floor, another around the source itself, and why the last tap did nothing. Nothing is drawn
 * between them: the cable's route is unknown (principle 9).
 */
export function ConnectOverlay({ ctx }: { ctx: CanvasContext }) {
  const { t } = useTranslation();
  const c = useCanvasColors();
  const active = useEditorStore((s) => s.tool === CONNECT_TOOL);
  const source = useConnectStore((s) => s.source);
  const refusal = useConnectStore((s) => s.refusal);
  const model = useModelStore((s) => s.model);
  const floor = model?.floors[ctx.floorId]?.data;
  const rings = useMemo(
    () => (active && model && floor && source ? connectRings(model, floor, source) : null),
    [active, model, floor, source],
  );
  if (!active) return null;
  return (
    <>
      {rings && <Rings at={rings.members} color={c.device[MEMBER_TONE]} />}
      {rings?.source && <Rings at={[rings.source]} color={c.selection.stroke} />}
      <CanvasNotice text={refusal && t(`power.connect.refusals.${refusal}`)} />
    </>
  );
}

/** Rings of constant screen size; the zoom is read when they are drawn. */
const Rings = memo(function Rings({ at, color }: { at: readonly Pt[]; color: string }) {
  const sceneFunc = useMemo(
    () => (context: Konva.Context, node: Konva.Shape) => {
      const r = RING_PX / node.getAbsoluteScale().x;
      context.beginPath();
      for (const { x, y } of at) {
        context.moveTo(x + r, y);
        context.arc(x, y, r, 0, Math.PI * 2);
      }
      context.strokeShape(node);
    },
    [at],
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
