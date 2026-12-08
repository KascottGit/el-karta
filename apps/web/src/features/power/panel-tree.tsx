import type { Device } from '@el-karta/core';
import type { TFunction } from 'i18next';
import { Network, X } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useModelStore } from '@/model/store';
import { IconButton } from '@/ui/icon-button';
import { PanelSection } from '@/ui/panel-section';
import { cn } from '@/ui/utils';
import { joinSummary } from '@/features/floorplan/fields/summary';
import { deviceTypeName } from '@/features/devices/type-name';
import type { CanvasContext } from '@/features/floorplan/canvas/extension';
import { focusDevice } from '@/features/linked/focus-device';
import { LinkMark } from '@/features/linked/link-mark';
import { useLinkRoles } from '@/features/linked/use-link-roles';
import type { LinkRole } from '@/features/linked/use-linked';
import { panelRows, setPanelTreeOpen, type PanelRow } from './panel-tree-store';

const nameOf = (device: Device) => device.label || deviceTypeName(device);

function Row({
  row,
  floorName,
  role,
  t,
  onOpen,
}: {
  row: PanelRow;
  floorName: string;
  role: LinkRole | undefined;
  t: TFunction;
  onOpen: (row: PanelRow) => void;
}) {
  const { panel, depth, breakerCount, feeder } = row;
  return (
    <li>
      <button
        type="button"
        onClick={() => {
          onOpen(row);
        }}
        style={{ paddingInlineStart: `${0.75 + depth * 1.25}rem` }}
        className={cn(
          'flex min-h-11 w-full flex-col justify-center rounded-lg pe-3 text-start',
          'hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
        )}
      >
        <LinkMark role={role}>
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-medium">{nameOf(panel)}</span>
            <span className="truncate text-[13px] text-muted-foreground tabular-nums">
              {joinSummary([
                floorName,
                t('power.breaker.count', { count: breakerCount }),
                feeder?.label && t('power.tree.fedBy', { breaker: feeder.label }),
              ])}
            </span>
          </span>
        </LinkMark>
      </button>
    </li>
  );
}

/** Every panel of the project as a tree; tapping one opens its floor with it selected. */
export function PanelTreePanel({ ctx }: { ctx: CanvasContext }) {
  const { t } = useTranslation();
  const model = useModelStore((s) => s.model);
  const roles = useLinkRoles();
  const rows = useMemo(() => (model ? panelRows(model) : { tree: [], unfed: [] }), [model]);
  const open = (row: PanelRow) => {
    setPanelTreeOpen(false);
    if (model) focusDevice(ctx, model, row.panel.id);
  };
  const list = (items: readonly PanelRow[]) => (
    <ul className="flex flex-col">
      {items.map((row) => (
        <Row
          key={row.panel.id}
          row={row}
          floorName={model?.floors[row.floorId]?.name ?? ''}
          role={roles.get(row.panel.id)}
          t={t}
          onOpen={open}
        />
      ))}
    </ul>
  );
  return (
    <PanelSection
      icon={Network}
      title={t('power.tree.action')}
      actions={
        <IconButton
          aria-label={t('power.tree.close')}
          title={t('power.tree.close')}
          onClick={() => {
            setPanelTreeOpen(false);
          }}
        >
          <X />
        </IconButton>
      }
    >
      {rows.tree.length === 0 && rows.unfed.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('power.tree.empty')}</p>
      )}
      {list(rows.tree)}
      {rows.unfed.length > 0 && (
        <section aria-label={t('power.tree.unfed')} className="flex flex-col gap-1">
          <h3 className="px-3 text-[13px] font-medium text-muted-foreground">
            {t('power.tree.unfed')}
          </h3>
          {list(rows.unfed)}
        </section>
      )}
    </PanelSection>
  );
}
