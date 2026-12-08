import { useTranslation } from 'react-i18next';
import { SelectField, type SelectOption } from '@/features/floorplan/fields/select-field';

const UNKNOWN = '';
const MIXED = '__mixed';

/**
 * A labelled choice for an optional prop, with "unknown" (or `unknownLabel`, such as "Ingen") for
 * a value nobody has set. `value` is undefined when unknown, `mixed` when the selected devices
 * differ.
 */
export function ChoiceField({
  label,
  options,
  value,
  mixed,
  unknownLabel,
  onChange,
}: {
  label: string;
  options: readonly SelectOption[];
  value: string | undefined;
  mixed: boolean;
  unknownLabel?: string;
  onChange: (value: string | undefined) => void;
}) {
  const { t } = useTranslation();
  return (
    <SelectField
      label={label}
      value={mixed ? MIXED : (value ?? UNKNOWN)}
      options={[
        ...(mixed ? [{ value: MIXED, label: t('fields.mixed') }] : []),
        { value: UNKNOWN, label: unknownLabel ?? t('power.unknown') },
        ...options,
      ]}
      onChange={(next) => {
        if (next !== MIXED) onChange(next === UNKNOWN ? undefined : next);
      }}
    />
  );
}
