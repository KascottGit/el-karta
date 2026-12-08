import { combine, updateDevice, type Device } from '@el-karta/core';
import { Tags } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { modelStore, useModelStore } from '@/model/store';
import { Button } from '@/ui/button';
import { PanelSection } from '@/ui/panel-section';
import { useEditorStore } from '@/features/floorplan/editor-store';
import { selectionDevices } from '@/features/floorplan/canvas/selection';
import { DecimalField } from '@/features/floorplan/fields/decimal-field';
import { FieldGrid } from '@/features/floorplan/fields/field';
import { SelectField } from '@/features/floorplan/fields/select-field';
import { TextField } from '@/features/floorplan/fields/text-field';
import { defaultPattern, nameDevices, orderDevices, type NamingOrder } from './naming';

const isWhole = (n: number) => Number.isInteger(n);

/** "Namnge" for two or more selected devices: one template, numbered in a chosen order. */
export function NamingPanel() {
  const floorId = useEditorStore((s) => s.floorId);
  const selection = useEditorStore((s) => s.selection);
  const floor = useModelStore((s) => (floorId ? s.model?.floors[floorId] : undefined));
  const devices = useMemo(
    () => (floor ? selectionDevices(floor, selection) : []),
    [floor, selection],
  );
  if (!floor || devices.length < 2) return null;
  // Starting over when the selection changes puts the shared prefix of the new names in the field.
  return <NamingForm key={devices.map((d) => d.id).join()} devices={devices} />;
}

function NamingForm({ devices }: { devices: readonly Device[] }) {
  const { t } = useTranslation();
  const floorId = useEditorStore((s) => s.floorId);
  const floor = useModelStore((s) => (floorId ? s.model?.floors[floorId] : undefined));
  const [pattern, setPattern] = useState(() => defaultPattern(devices.map((d) => d.label)));
  const [start, setStart] = useState(1);
  const [step, setStep] = useState(1);
  const [order, setOrder] = useState<NamingOrder>('row');
  const named = useMemo(
    () =>
      floor
        ? nameDevices(floor, orderDevices(floor, devices, order), pattern, { start, step })
        : [],
    [floor, devices, order, pattern, start, step],
  );
  const first = named[0]?.label;
  const last = named[named.length - 1]?.label;

  return (
    <PanelSection icon={Tags} title={t('bulk.naming.title')}>
      <TextField label={t('bulk.naming.pattern')} value={pattern} onCommit={setPattern} />
      <FieldGrid columns={2}>
        <DecimalField
          label={t('bulk.naming.start')}
          value={start}
          digits={0}
          signed
          accept={isWhole}
          onCommit={setStart}
        />
        <DecimalField
          label={t('bulk.naming.step')}
          value={step}
          digits={0}
          signed
          accept={(n) => isWhole(n) && n !== 0}
          onCommit={setStep}
        />
      </FieldGrid>
      <SelectField
        label={t('bulk.naming.order')}
        value={order}
        options={[
          { value: 'row', label: t('bulk.naming.orderRow') },
          { value: 'selection', label: t('bulk.naming.orderSelection') },
        ]}
        onChange={(value) => {
          setOrder(value === 'selection' ? 'selection' : 'row');
        }}
      />
      <p className="text-sm text-muted-foreground" data-testid="naming-preview">
        {t('bulk.naming.preview', { first, last })}
      </p>
      <Button
        type="button"
        variant="outline"
        className="min-h-11"
        onClick={() => {
          modelStore
            .getState()
            .apply(combine(...named.map((n) => updateDevice(n.id, { label: n.label }))));
        }}
      >
        {t('bulk.naming.apply', { count: named.length })}
      </Button>
    </PanelSection>
  );
}
