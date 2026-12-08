import type { Device, Id } from '@el-karta/core';
import {
  BREAKER_KINDS,
  PHASES,
  PowerProps,
  loadsOf,
  moveBreaker,
  panelSlots,
} from '@el-karta/plugin-power';
import { ArrowLeft, Zap } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { findDevice } from '@el-karta/core';
import { modelStore, useModelStore } from '@/model/store';
import { IconButton } from '@/ui/icon-button';
import { PanelSection } from '@/ui/panel-section';
import { deleteItems } from '@/features/floorplan/canvas/commands';
import { FieldGrid } from '@/features/floorplan/fields/field';
import { DeleteButton } from '@/features/floorplan/fields/panel-actions';
import { SelectField } from '@/features/floorplan/fields/select-field';
import { joinSummary } from '@/features/floorplan/fields/summary';
import { TextField } from '@/features/floorplan/fields/text-field';
import { storeDevice } from '@/features/devices/device-edits';
import { deviceRoomName } from '@/features/devices/device-selection';
import { deviceTypeName } from '@/features/devices/type-name';
import { breakerLine } from './breaker-label';
import { ConfirmDelete } from './confirm-delete';
import { asPower, literalOptions, withProp } from './power-edits';
import { ChoiceField } from './power-panels';

const RATINGS = literalOptions(PowerProps.breaker.shape.rating);
const POLES = literalOptions(PowerProps.breaker.shape.poles);

/**
 * One breaker of a panel, shown in the panel's side panel in place of its breaker list: its
 * designation and props (each can stay unknown), the slot it sits in (choosing an occupied one
 * swaps), and what it feeds with each load's floor and room. Breakers have no marker on the plan,
 * so this view is reached from the list rather than through the selection.
 */
export function BreakerPanel({
  panelId,
  breakerId,
  onBack,
}: {
  panelId: Id;
  breakerId: Id;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const model = useModelStore((s) => s.model);
  const [confirming, setConfirming] = useState(false);
  const found = model && findDevice(model, breakerId);
  const breaker = asPower(found?.device);
  if (!model || !found || !breaker) return null;
  const loads = loadsOf(model, breakerId);
  const props = PowerProps.breaker.safeParse(breaker.props);
  const known = props.success ? props.data : {};
  const slots = panelSlots(model, panelId);
  const slot = breaker.placement.kind === 'container' ? breaker.placement.slot : 0;
  const slotCount = Math.max(slots.count, slot + 1);

  const update = (key: string, value: unknown) => {
    const next = withProp(breaker, key, value);
    modelStore
      .getState()
      .apply(
        storeDevice(key === 'poles' && value === 3 ? withProp(next, 'phase', undefined) : next),
      );
  };
  const slotOptions = Array.from({ length: slotCount }, (_, index) => {
    const others = (slots.bySlot.get(index) ?? []).filter((d) => d.id !== breakerId);
    return {
      value: String(index),
      label: joinSummary([
        t('power.breaker.slot', { n: index + 1 }),
        others.map((d) => d.label || deviceTypeName(d)).join(', '),
      ]),
    };
  });

  return (
    <PanelSection
      icon={Zap}
      title={breaker.label || deviceTypeName(breaker)}
      summary={breakerLine(breaker, t, loads.length)}
      actions={
        <>
          <IconButton
            aria-label={t('power.breaker.back')}
            title={t('power.breaker.back')}
            onClick={onBack}
          >
            <ArrowLeft />
          </IconButton>
          <DeleteButton
            label={t('power.breaker.delete')}
            onDelete={() => {
              setConfirming(true);
            }}
          />
        </>
      }
    >
      {confirming && (
        <ConfirmDelete
          text={t('power.breaker.confirmDelete', { count: loads.length })}
          onConfirm={() => {
            setConfirming(false);
            onBack();
            const floorId = found.floor.id;
            deleteItems(floorId, [{ collection: 'devices', id: breakerId }]);
          }}
          onCancel={() => {
            setConfirming(false);
          }}
        />
      )}
      <TextField
        label={t('power.breaker.designation')}
        value={breaker.label}
        onCommit={(text) => {
          modelStore.getState().apply(storeDevice({ ...breaker, label: text }));
        }}
      />
      <SelectField
        label={t('power.breaker.position')}
        value={String(slot)}
        options={slotOptions}
        onChange={(value) => {
          modelStore.getState().apply(moveBreaker(breakerId, Number(value)));
        }}
      />
      <FieldGrid columns={2}>
        <ChoiceField
          label={t('power.rating')}
          options={RATINGS.map((n) => ({ value: String(n), label: t('power.ratingValue', { n }) }))}
          value={known.rating === undefined ? undefined : String(known.rating)}
          mixed={false}
          onChange={(value) => {
            update('rating', value === undefined ? undefined : Number(value));
          }}
        />
        <ChoiceField
          label={t('power.breaker.polesLabel')}
          options={POLES.map((n) => ({
            value: String(n),
            label: t('power.breaker.poles', { poles: n }),
          }))}
          value={known.poles === undefined ? undefined : String(known.poles)}
          mixed={false}
          onChange={(value) => {
            update('poles', value === undefined ? undefined : Number(value));
          }}
        />
        {known.poles !== 3 && (
          <ChoiceField
            label={t('power.breaker.phase')}
            options={PHASES.map((p) => ({ value: p, label: p }))}
            value={known.phase}
            mixed={false}
            onChange={(value) => {
              update('phase', value);
            }}
          />
        )}
        <ChoiceField
          label={t('power.breaker.kind')}
          options={BREAKER_KINDS.map((k) => ({ value: k, label: k }))}
          value={known.kind}
          mixed={false}
          onChange={(value) => {
            update('kind', value);
          }}
        />
      </FieldGrid>
      <TextField
        label={t('power.breaker.circuit')}
        value={known.circuit ?? ''}
        onCommit={(text) => {
          update('circuit', text === '' ? undefined : text);
        }}
      />
      <LoadList loads={loads.map((l) => l.device)} />
    </PanelSection>
  );
}

function LoadList({ loads }: { loads: readonly Device[] }) {
  const { t } = useTranslation();
  const model = useModelStore((s) => s.model);
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-sm font-medium">{t('power.breaker.loadsTitle')}</h3>
      {loads.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('power.breaker.noLoads')}</p>
      ) : (
        <ul className="flex flex-col divide-y rounded-md border text-sm">
          {loads.map((device) => {
            const floor = model && findDevice(model, device.id)?.floor;
            return (
              <li key={device.id} className="flex min-h-11 items-center px-3">
                {joinSummary([
                  device.label || deviceTypeName(device),
                  floor?.name,
                  floor && deviceRoomName(floor, device),
                ])}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
