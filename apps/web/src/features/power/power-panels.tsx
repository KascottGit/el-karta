import { combine, wallLength, type PlacementKind } from '@el-karta/core';
import {
  EQUIPMENT_KINDS,
  PLACEABLE_POWER_TYPES,
  POWER_DOMAIN,
  PowerProps,
  SWITCH_VARIANTS,
  isPanelType,
  type PowerType,
} from '@el-karta/plugin-power';
import { PlugZap } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { modelStore, useModelStore } from '@/model/store';
import { PanelSection } from '@/ui/panel-section';
import { useEditorStore } from '@/features/floorplan/editor-store';
import type { CanvasContext } from '@/features/floorplan/canvas/extension';
import { DecimalField } from '@/features/floorplan/fields/decimal-field';
import { FieldGrid } from '@/features/floorplan/fields/field';
import { sharedValue } from '@/features/floorplan/fields/numbers';
import { deleteItems } from '@/features/floorplan/canvas/commands';
import {
  DeleteButton,
  DeselectButton,
  SelectionActions,
} from '@/features/floorplan/fields/panel-actions';
import { SelectField } from '@/features/floorplan/fields/select-field';
import { joinSummary, metresText } from '@/features/floorplan/fields/summary';
import { TextField } from '@/features/floorplan/fields/text-field';
import { storeDevice } from '@/features/devices/device-edits';
import { DeviceTypeSelect } from '@/features/devices/device-type-select';
import { deviceTypeName } from '@/features/devices/type-name';
import {
  hasCount,
  literalOptions,
  powerType,
  selectedPower,
  typesPlacedOn,
  withCount,
  withHeight,
  withOffset,
  withPowerType,
  withProp,
  type PowerDevice,
} from './power-edits';
import { ConfirmDelete } from './confirm-delete';
import { pickerGroupOf, POWER_PICKER_GROUPS } from './power-groups';
import { powerStore, usePowerStore } from './power-store';

const DIGITS = 2;
const UNKNOWN = '';
const MIXED = '__mixed';

/**
 * A labelled choice for an optional prop, with "unknown" for a prop nobody has set. `value` is
 * undefined when unknown, `mixed` when the selected devices differ.
 */
export function ChoiceField({
  label,
  options,
  value,
  mixed,
  onChange,
}: {
  label: string;
  options: readonly { value: string; label: string }[];
  value: string | undefined;
  mixed: boolean;
  onChange: (value: string | undefined) => void;
}) {
  const { t } = useTranslation();
  return (
    <SelectField
      label={label}
      value={mixed ? MIXED : (value ?? UNKNOWN)}
      options={[
        ...(mixed ? [{ value: MIXED, label: t('fields.mixed') }] : []),
        { value: UNKNOWN, label: t('power.unknown') },
        ...options,
      ]}
      onChange={(next) => {
        if (next !== MIXED) onChange(next === UNKNOWN ? undefined : next);
      }}
    />
  );
}

const RATINGS_3PHASE = literalOptions(PowerProps.outlet_3phase.shape.rating);
const PANEL_PHASES = literalOptions(PowerProps.main_panel.shape.phases);

/** The type a selection shares the picker group of, or undefined when its types are in several. */
const groupAnchor = (devices: readonly PowerDevice[]): PowerType | undefined => {
  const first = devices[0];
  const group = first && pickerGroupOf(first.type);
  return first && group && devices.every((d) => group.types.some((t) => t === d.type))
    ? first.type
    : undefined;
};

/** What the power tool places, and how. */
export function PowerToolPanel() {
  const { t } = useTranslation();
  const type = usePowerStore((s) => s.type);
  const missed = usePowerStore((s) => s.missed);
  const onWall = powerType(type).def.placements.includes('wall');
  return (
    <PanelSection
      icon={PlugZap}
      title={t('power.new')}
      summary={deviceTypeName({ domain: POWER_DOMAIN, type })}
      hint={{ id: 'power.place', text: t('power.hint') }}
    >
      <DeviceTypeSelect
        label={t('power.type')}
        domain={POWER_DOMAIN}
        types={PLACEABLE_POWER_TYPES}
        groups={POWER_PICKER_GROUPS.map((g) => ({
          label: t(`power.groups.${g.id}`),
          types: g.types,
        }))}
        value={type}
        onChange={(next) => {
          powerStore.setState({ type: next, missed: false });
        }}
      />
      <p role="status" className="text-sm text-destructive empty:hidden">
        {missed && t(onWall ? 'power.notOnWall' : 'power.notInRoom')}
      </p>
    </PanelSection>
  );
}

/** The placement kind all devices share, if they do. */
const sharedPlacement = (devices: readonly PowerDevice[]): PlacementKind | undefined =>
  sharedValue(devices.map((d) => d.placement.kind)).value;

/**
 * Type, name and props of the selected power devices; the number of sockets of outlets; height
 * and position along the wall of wall devices.
 */
export function PowerPropsPanel({ ctx }: { ctx: CanvasContext }) {
  const { t } = useTranslation();
  const data = useModelStore((s) => s.model?.floors[ctx.floorId]?.data);
  const selection = useEditorStore((s) => s.selection);
  const [confirming, setConfirming] = useState<string | null>(null);
  const devices = useMemo(() => (data ? selectedPower(data, selection) : []), [data, selection]);
  if (!data || devices.length === 0) return null;
  const single = devices.length === 1 ? devices[0] : undefined;
  const panel = single && isPanelType(single.type) ? single : undefined;
  const type = sharedValue(devices.map((d) => d.type));
  const label = sharedValue(devices.map((d) => d.label));
  const placement = sharedPlacement(devices);
  const title = single
    ? deviceTypeName(single)
    : t('power.selectedCount', { count: devices.length });

  const update = (change: (device: PowerDevice) => PowerDevice) => {
    modelStore.getState().apply(combine(...devices.map((d) => storeDevice(change(d)))));
  };
  const propOf = (key: string) =>
    sharedValue(devices.map((d) => d.props[key] as string | boolean | undefined));
  const yesNo = (key: 'earthed' | 'outdoor') => {
    const shared = propOf(key);
    return (
      <ChoiceField
        label={t(`power.${key}`)}
        options={[
          { value: 'yes', label: t('power.yes') },
          { value: 'no', label: t('power.no') },
        ]}
        value={shared.value === undefined ? undefined : shared.value ? 'yes' : 'no'}
        mixed={shared.mixed}
        onChange={(value) => {
          update((d) => withProp(d, key, value === undefined ? undefined : value === 'yes'));
        }}
      />
    );
  };
  const wall = single?.placement.kind === 'wall' ? data.walls[single.placement.wallId] : undefined;
  const heights = devices.map((d) => (d.placement.kind === 'wall' ? d.placement.height : 0));
  const offsets = devices.map((d) => (d.placement.kind === 'wall' ? d.placement.offset : 0));

  const height = sharedValue(heights);
  const offset = sharedValue(offsets);
  const count = sharedValue(devices.map((d) => d.count));
  const variant = propOf('variant');
  const numberProp = (key: string) =>
    sharedValue(devices.map((d) => d.props[key] as number | undefined));
  const numberChoice = (key: 'rating' | 'phases', options: readonly number[]) => {
    const shared = numberProp(key);
    return (
      <ChoiceField
        label={t(`power.${key}`)}
        options={options.map((n) => ({ value: String(n), label: t(`power.${key}Value`, { n }) }))}
        value={shared.value === undefined ? undefined : String(shared.value)}
        mixed={shared.mixed}
        onChange={(value) => {
          update((d) => withProp(d, key, value === undefined ? undefined : Number(value)));
        }}
      />
    );
  };
  const numberField = (
    key: 'slots' | 'mainFuse' | 'powerKw',
    unit: string,
    digits: number,
    schema: { safeParse(value: unknown): { success: boolean } },
  ) => {
    const shared = numberProp(key);
    return (
      <DecimalField
        label={t(`power.${key}`)}
        unit={unit}
        value={shared.value}
        mixed={shared.mixed}
        placeholder={t('power.unknown')}
        digits={digits}
        accept={(n) => schema.safeParse(n).success}
        optional
        onCommit={(n) => {
          update((d) => withProp(d, key, n ?? undefined));
        }}
      />
    );
  };
  const equipment = propOf('equipment');

  return (
    <PanelSection
      icon={PlugZap}
      title={title}
      summary={joinSummary([
        label.value,
        placement === 'wall' &&
          height.value !== undefined &&
          t('power.heightSummary', { height: metresText(t, height.value) }),
      ])}
      actions={
        panel ? (
          <>
            <DeleteButton
              label={t('devices.delete')}
              onDelete={() => {
                setConfirming(panel.id);
              }}
            />
            <DeselectButton />
          </>
        ) : (
          <SelectionActions
            floorId={ctx.floorId}
            items={devices.map((d) => ({ collection: 'devices', id: d.id }))}
            deleteLabel={
              single ? t('devices.delete') : t('devices.deleteMany', { count: devices.length })
            }
          />
        )
      }
    >
      {panel && confirming === panel.id && (
        <ConfirmDelete
          text={t('power.confirmDeletePanel', {
            count: Object.values(data.devices).filter(
              (d) => d.placement.kind === 'container' && d.placement.parentId === panel.id,
            ).length,
          })}
          onConfirm={() => {
            setConfirming(null);
            deleteItems(ctx.floorId, [{ collection: 'devices', id: panel.id }]);
          }}
          onCancel={() => {
            setConfirming(null);
          }}
        />
      )}
      {placement && (
        <DeviceTypeSelect
          label={t('power.type')}
          domain={POWER_DOMAIN}
          types={typesPlacedOn(placement, groupAnchor(devices))}
          value={type.mixed ? undefined : type.value}
          onChange={(next: PowerType) => {
            update((d) => withPowerType(d, next));
          }}
        />
      )}
      <TextField
        label={t('power.label')}
        placeholder={label.mixed ? t('fields.mixed') : undefined}
        value={label.value ?? ''}
        onCommit={(text) => {
          update((d) => ({ ...d, label: text }));
        }}
      />
      {type.value !== undefined && hasCount(type.value) && (
        <FieldGrid>
          <DecimalField
            label={t('power.count')}
            value={count.value}
            mixed={count.mixed}
            placeholder={t('power.unknown')}
            digits={0}
            accept={(n) => Number.isInteger(n) && n >= 1}
            optional
            onCommit={(n) => {
              update((d) => withCount(d, n));
            }}
          />
          {yesNo('earthed')}
          {yesNo('outdoor')}
        </FieldGrid>
      )}
      {type.value === 'switch' && (
        <ChoiceField
          label={t('power.variant')}
          options={SWITCH_VARIANTS.map((v) => ({ value: v, label: t(`power.variants.${v}`) }))}
          value={variant.value as string | undefined}
          mixed={variant.mixed}
          onChange={(value) => {
            update((d) => withProp(d, 'variant', value));
          }}
        />
      )}
      {type.value === 'outlet_3phase' && (
        <FieldGrid>
          {numberChoice('rating', RATINGS_3PHASE)}
          {yesNo('outdoor')}
        </FieldGrid>
      )}
      {type.value === 'fixed_equipment' && (
        <FieldGrid>
          <ChoiceField
            label={t('power.equipment')}
            options={EQUIPMENT_KINDS.map((k) => ({ value: k, label: t(`power.equipments.${k}`) }))}
            value={equipment.value as string | undefined}
            mixed={equipment.mixed}
            onChange={(value) => {
              update((d) => withProp(d, 'equipment', value));
            }}
          />
          {numberField('powerKw', t('power.kw'), 1, PowerProps.fixed_equipment.shape.powerKw)}
        </FieldGrid>
      )}
      {type.value !== undefined && isPanelType(type.value) && (
        <FieldGrid>
          {numberField('slots', '', 0, PowerProps.main_panel.shape.slots)}
          {numberField('mainFuse', t('power.ampere'), 0, PowerProps.main_panel.shape.mainFuse)}
          {numberChoice('phases', PANEL_PHASES)}
        </FieldGrid>
      )}
      {placement === 'wall' && (
        <FieldGrid columns={2}>
          <DecimalField
            label={t('power.height')}
            unit={t('fields.metres')}
            value={height.value}
            mixed={height.mixed}
            digits={DIGITS}
            accept={(h) => h >= 0}
            onCommit={(value) => {
              update((d) => withHeight(d, value));
            }}
          />
          <DecimalField
            label={t('power.offset')}
            unit={t('fields.metres')}
            value={offset.value}
            mixed={offset.mixed}
            digits={DIGITS}
            accept={(o) => o >= 0 && (!wall || o <= wallLength(wall))}
            onCommit={(value) => {
              update((d) => withOffset(data, d, value));
            }}
          />
        </FieldGrid>
      )}
    </PanelSection>
  );
}
