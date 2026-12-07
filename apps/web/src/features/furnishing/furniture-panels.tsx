import { combine, type Vec3 } from '@el-karta/core';
import {
  FURNISHING_DOMAIN,
  FURNITURE_TYPES,
  type FurnitureType,
} from '@el-karta/plugin-furnishing';
import { Sofa } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { modelStore, useModelStore } from '@/model/store';
import { PanelSection } from '@/ui/panel-section';
import { useEditorStore } from '@/features/floorplan/editor-store';
import type { CanvasContext } from '@/features/floorplan/canvas/extension';
import { DecimalField } from '@/features/floorplan/fields/decimal-field';
import { FieldGrid } from '@/features/floorplan/fields/field';
import { positive, sharedValue } from '@/features/floorplan/fields/numbers';
import { SelectionActions } from '@/features/floorplan/fields/panel-actions';
import { joinSummary, sizeText } from '@/features/floorplan/fields/summary';
import { TextField } from '@/features/floorplan/fields/text-field';
import { DeviceTypeSelect } from '@/features/devices/device-type-select';
import { deviceTypeName } from '@/features/devices/type-name';
import { furnishingStore, useFurnishingStore } from './furnishing-store';
import {
  normalizeDegrees,
  selectedFurniture,
  storeFurniture,
  withPlacement,
  withType,
  type Furniture,
} from './furniture-edits';

const DIGITS = 2;

const typeName = (type: FurnitureType) => deviceTypeName({ domain: FURNISHING_DOMAIN, type });

function TypeSelect({
  value,
  onChange,
}: {
  value: FurnitureType | undefined;
  onChange: (type: FurnitureType) => void;
}) {
  const { t } = useTranslation();
  return (
    <DeviceTypeSelect
      label={t('furnishing.type')}
      domain={FURNISHING_DOMAIN}
      types={FURNITURE_TYPES}
      value={value}
      onChange={onChange}
    />
  );
}

/** What the furniture tool places, and how. */
export function FurnitureToolPanel() {
  const { t } = useTranslation();
  const type = useFurnishingStore((s) => s.type);
  return (
    <PanelSection
      icon={Sofa}
      title={t('furnishing.new')}
      summary={typeName(type)}
      hint={{ id: 'furnishing.place', text: t('furnishing.hint') }}
    >
      <TypeSelect
        value={type}
        onChange={(next) => {
          furnishingStore.setState({ type: next });
        }}
      />
    </PanelSection>
  );
}

/** Type, name, size and rotation of the selected furniture. */
export function FurniturePropsPanel({ ctx }: { ctx: CanvasContext }) {
  const { t } = useTranslation();
  const data = useModelStore((s) => s.model?.floors[ctx.floorId]?.data);
  const selection = useEditorStore((s) => s.selection);
  const items = useMemo(() => (data ? selectedFurniture(data, selection) : []), [data, selection]);
  if (items.length === 0) return null;
  const single = items.length === 1 ? items[0] : undefined;
  const type = sharedValue(items.map((i) => i.type));
  const label = sharedValue(items.map((i) => i.label));
  const sizeOf = (axis: keyof Vec3) => sharedValue(items.map((i) => i.placement.size?.[axis]));
  const rotation = sharedValue(items.map((i) => i.placement.rotation ?? 0));
  const title = single
    ? typeName(single.type as FurnitureType)
    : t('furnishing.selectedCount', { count: items.length });

  const update = (change: (item: Furniture) => Furniture) => {
    modelStore.getState().apply(combine(...items.map((i) => storeFurniture(change(i)))));
  };
  const sizeField = (axis: keyof Vec3, name: 'width' | 'depth' | 'height') => {
    const shared = sizeOf(axis);
    return (
      <DecimalField
        label={t(`furnishing.${name}`)}
        unit={t('fields.metres')}
        value={shared.value}
        mixed={shared.mixed}
        digits={DIGITS}
        accept={positive}
        onCommit={(value) => {
          update((i) => {
            const size = i.placement.size ?? { x: value, y: value, z: value };
            return withPlacement(i, { size: { ...size, [axis]: value } });
          });
        }}
      />
    );
  };

  const width = sizeOf('x').value;
  const depth = sizeOf('y').value;

  return (
    <PanelSection
      icon={Sofa}
      title={title}
      summary={joinSummary([
        label.value,
        width !== undefined && depth !== undefined && sizeText(t, width, depth),
      ])}
      actions={
        <SelectionActions
          floorId={ctx.floorId}
          items={items.map((i) => ({ collection: 'devices', id: i.id }))}
          deleteLabel={
            single ? t('furnishing.delete') : t('furnishing.deleteMany', { count: items.length })
          }
        />
      }
    >
      <TypeSelect
        value={type.mixed ? undefined : (type.value as FurnitureType)}
        onChange={(next) => {
          update((i) => withType(i, next));
        }}
      />
      <TextField
        label={t('furnishing.label')}
        placeholder={label.mixed ? t('fields.mixed') : undefined}
        value={label.value ?? ''}
        onCommit={(text) => {
          update((i) => ({ ...i, label: text }));
        }}
      />
      <FieldGrid>
        {sizeField('x', 'width')}
        {sizeField('y', 'depth')}
        {sizeField('z', 'height')}
      </FieldGrid>
      <DecimalField
        label={t('furnishing.rotation')}
        unit={t('fields.degrees')}
        value={rotation.value}
        mixed={rotation.mixed}
        digits={1}
        signed
        onCommit={(value) => {
          update((i) => withPlacement(i, { rotation: normalizeDegrees(value) }));
        }}
      />
    </PanelSection>
  );
}
