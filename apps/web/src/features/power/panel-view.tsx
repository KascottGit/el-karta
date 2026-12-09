import type { Device } from '@el-karta/core';
import {
  addBreaker,
  breakersOf,
  loadsOf,
  panelContainers,
  renumberBreakers,
} from '@el-karta/plugin-power';
import { ListOrdered, Upload, Zap } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { modelStore, useModelStore } from '@/model/store';
import { Button } from '@/ui/button';
import { PanelSection } from '@/ui/panel-section';
import type { CanvasContext } from '@/features/floorplan/canvas/extension';
import { useEditorStore } from '@/features/floorplan/editor-store';
import { SlotContainer } from '@/features/containers/slot-container';
import { breakerLine } from './breaker-label';
import { BreakerPanel } from './breaker-panel';
import { closeChild, useOpenChild } from '@/features/containers/open-child-store';
import { CircuitListSheet } from '@/features/list/circuit-list-sheet';
import { ImportSheet } from '@/features/list/import-sheet';
import { focusDevice } from '@/features/linked/focus-device';
import { LinkMark } from '@/features/linked/link-mark';
import { useLinkRoles } from '@/features/linked/use-link-roles';
import { selectedPanel, selectedPower } from './power-edits';

const newUuid = () => crypto.randomUUID();

/**
 * "Säkringar" of the selected panel: one row per slot, and a tap on a breaker opens it in this
 * same side panel (with a way back), so a phone's sheet never needs a second panel.
 */
export function PanelView({ ctx }: { ctx: CanvasContext }) {
  const data = useModelStore((s) => s.model?.floors[ctx.floorId]?.data);
  const selection = useEditorStore((s) => s.selection);
  const panel = useMemo(
    () => selectedPanel(data ? selectedPower(data, selection) : []),
    [data, selection],
  );
  return panel ? <PanelBreakers key={panel.id} panel={panel} ctx={ctx} /> : null;
}

function PanelBreakers({ panel, ctx }: { panel: Device; ctx: CanvasContext }) {
  const { t } = useTranslation();
  const roles = useLinkRoles();
  const model = useModelStore((s) => s.model);
  const [listOpen, setListOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const open = useOpenChild((s) => (s.open?.containerId === panel.id ? s.open.childId : null));
  const def = panelContainers.find((c) => c.deviceType === panel.type);
  const breakers = useMemo(() => (model ? breakersOf(model, panel.id) : []), [model, panel.id]);
  const shown = open !== null && breakers.some((b) => b.id === open) ? open : null;
  // Forget a breaker that went away, so it does not reopen if an undo or redo brings it back.
  useEffect(() => {
    if (open !== null && shown === null) closeChild();
  }, [open, shown]);
  if (!model || !def) return null;
  if (shown !== null) {
    return <BreakerPanel panelId={panel.id} breakerId={shown} onBack={closeChild} />;
  }
  const apply = modelStore.getState().apply;
  return (
    <PanelSection
      icon={Zap}
      title={t('power.breakers')}
      summary={t('power.breaker.count', { count: breakers.length })}
    >
      <SlotContainer
        container={panel}
        def={def}
        items={breakers}
        renderItem={(breaker) => (
          <LinkMark role={roles.get(breaker.id)}>
            {breakerLine(breaker, t, loadsOf(model, breaker.id).length)}
          </LinkMark>
        )}
        emptyLabel={(slot) => t('power.breaker.empty', { n: slot + 1 })}
        onOpen={(breaker) => {
          focusDevice(ctx, model, breaker.id);
        }}
        addLabel={t('power.breaker.add')}
        onAdd={() => {
          apply(addBreaker(panel.id, newUuid(), newUuid));
        }}
      />
      {breakers.length > 0 && (
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() => {
            apply(renumberBreakers(panel.id));
          }}
        >
          {t('power.breaker.renumber')}
        </Button>
      )}
      <Button
        type="button"
        variant="outline"
        className="min-h-11"
        onClick={() => {
          setListOpen(true);
        }}
      >
        <ListOrdered aria-hidden />
        {t('list.open')}
      </Button>
      <Button
        type="button"
        variant="outline"
        className="min-h-11"
        onClick={() => {
          setImportOpen(true);
        }}
      >
        <Upload aria-hidden />
        {t('list.import.open')}
      </Button>
      <ImportSheet panel={panel} open={importOpen} onOpenChange={setImportOpen} />
      <CircuitListSheet panel={panel} ctx={ctx} open={listOpen} onOpenChange={setListOpen} />
    </PanelSection>
  );
}
