import { useTranslation } from 'react-i18next';
import { useModelStore } from '@/model/store';
import { cn } from '@/ui/utils';
import type { CanvasContext } from '@/features/floorplan/canvas/extension';
import { useEditorStore } from '@/features/floorplan/editor-store';
import { CONNECT_TOOL } from '@/features/power/connect-store';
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
    <button
      key={floorId}
      type="button"
      onClick={() => {
        ctx.openFloor(floorId);
      }}
      className={cn(
        'inline-flex min-h-11 items-center rounded-full border bg-background px-4 text-sm tabular-nums shadow-[0_2px_8px_rgb(0_0_0/0.12)]',
        'hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
      )}
    >
      {t('linked.onFloor', { count, floor: model.floors[floorId]?.name ?? '' })}
    </button>
  ));
}
