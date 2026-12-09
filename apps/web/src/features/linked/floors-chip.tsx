import { useTranslation } from 'react-i18next';
import { useModelStore } from '@/model/store';
import type { CanvasContext } from '@/features/floorplan/canvas/extension';
import { useEditorStore } from '@/features/floorplan/editor-store';
import { CONNECT_TOOL } from '@/features/power/connect-store';
import { FloatPill } from './float-pill';
import { otherFloorCounts } from './other-floors';
import { useLinked } from './use-linked';

/**
 * The linked devices on the other floors, one pill per floor ("4 på Plan 2") floating over the
 * canvas; a tap opens that floor and keeps the focus, so the rings show there.
 */
export function FloorsChip({ ctx }: { ctx: CanvasContext }) {
  const { t } = useTranslation();
  const linked = useLinked();
  const model = useModelStore((s) => s.model);
  const connecting = useEditorStore((s) => s.tool === CONNECT_TOOL);
  if (!model || connecting) return null;
  return otherFloorCounts(linked, ctx.floorId, model).map(({ floorId, count }) => (
    <FloatPill
      key={floorId}
      onClick={() => {
        ctx.openFloor(floorId);
      }}
    >
      {t('linked.onFloor', { count, floor: model.floors[floorId]?.name ?? '' })}
    </FloatPill>
  ));
}
