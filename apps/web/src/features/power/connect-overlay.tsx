import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useModelStore } from '@/model/store';
import { useCanvasColors } from '@/ui/theme/tokens';
import { CanvasNotice } from '@/features/floorplan/canvas/canvas-notice';
import type { CanvasContext } from '@/features/floorplan/canvas/extension';
import { useEditorStore } from '@/features/floorplan/editor-store';
import { MEMBER_TONE } from '@/features/devices/appearance';
import { DeviceRings } from '@/features/devices/device-rings';
import { CONNECT_TOOL, useConnectStore } from './connect-store';
import { connectRings } from './connect-tool';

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
      {rings && <DeviceRings at={rings.members} color={c.device[MEMBER_TONE]} />}
      {rings?.source && <DeviceRings at={[rings.source]} color={c.selection.stroke} />}
      <CanvasNotice text={refusal && t(`power.connect.refusals.${refusal}`)} />
    </>
  );
}
