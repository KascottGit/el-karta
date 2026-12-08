import { isPanel, setSource, sourceOf } from '@el-karta/plugin-power';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { modelStore, useModelStore } from '@/model/store';
import { sharedValue } from '@/features/floorplan/fields/numbers';
import type { SelectOption } from '@/features/floorplan/fields/select-field';
import { deviceTypeName } from '@/features/devices/type-name';
import { breakerLine } from './breaker-label';
import { ChoiceField } from './choice-field';
import type { PowerDevice } from './power-edits';
import { sourceGroups } from './source-options';

const newUuid = () => crypto.randomUUID();

/**
 * "Grupp" on loads, "Matas från" on sub-panels: the breaker feeding the selected devices, or the
 * one they share. A choice replaces each device's source in one edit, on any floor.
 */
export function SourcePicker({ devices }: { devices: readonly PowerDevice[] }) {
  const { t } = useTranslation();
  const model = useModelStore((s) => s.model);
  const ids = useMemo(() => devices.map((d) => d.id), [devices]);
  const groups = useMemo(() => (model ? sourceGroups(model, ids) : []), [model, ids]);
  if (!model) return null;
  const sources = ids.map((id) => sourceOf(model, id)?.device);
  const shared = sharedValue(sources.map((s) => s?.id));
  const current = shared.value === undefined ? undefined : sources[0];
  const options: SelectOption[] = groups.flatMap(({ panel, floorName, breakers }) => {
    const group = t('power.source.panelGroup', {
      panel: panel.label || deviceTypeName(panel),
      floor: floorName,
    });
    return breakers.map((b) => ({ value: b.id, label: breakerLine(b, t), group }));
  });
  if (current && !options.some((o) => o.value === current.id)) {
    options.unshift({ value: current.id, label: current.label || deviceTypeName(current) });
  }
  const feeder = devices.every((d) => isPanel(d));
  return (
    <ChoiceField
      label={t(feeder ? 'power.source.feeder' : 'power.source.circuit')}
      unknownLabel={t('power.source.none')}
      options={options}
      value={shared.value}
      mixed={shared.mixed}
      onChange={(value) => {
        modelStore.getState().apply(setSource(ids, value ?? null, newUuid));
      }}
    />
  );
}
