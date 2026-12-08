import { Layers } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useModelStore } from '@/model/store';
import { cn } from '@/ui/utils';
import { PanelSection } from '@/ui/panel-section';
import type { CanvasContext } from '@/features/floorplan/canvas/extension';
import { otherFloorCounts } from './other-floors';
import { useLinked } from './use-linked';

/**
 * The linked devices on the other floors, one chip per floor ("4 på Plan 2"); a tap opens that
 * floor and keeps the focus, so the rings show there. It is a panel over the canvas (ADR 0012).
 */
export function FloorsChip({ ctx }: { ctx: CanvasContext }) {
  const { t } = useTranslation();
  const linked = useLinked();
  const model = useModelStore((s) => s.model);
  if (!model) return null;
  const entries = otherFloorCounts(linked, ctx.floorId, Object.keys(model.floors));
  return (
    <PanelSection icon={Layers} title={t('linked.otherFloors')}>
      <ul className="flex flex-wrap gap-2">
        {entries.map(({ floorId, count }) => (
          <li key={floorId}>
            <button
              type="button"
              onClick={() => {
                ctx.openFloor(floorId);
              }}
              className={cn(
                'inline-flex min-h-11 items-center rounded-full border px-4 text-sm tabular-nums',
                'hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
              )}
            >
              {t('linked.onFloor', { count, floor: model.floors[floorId]?.name ?? '' })}
            </button>
          </li>
        ))}
      </ul>
    </PanelSection>
  );
}
