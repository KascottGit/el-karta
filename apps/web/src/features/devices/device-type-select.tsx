import { useTranslation } from 'react-i18next';
import { SelectField } from '@/features/floorplan/fields/select-field';
import { deviceTypeName } from './type-name';

const MIXED = '';

/**
 * A labelled choice among a domain's device types, by their Swedish names. An undefined `value`
 * means the selected devices differ.
 */
export function DeviceTypeSelect<T extends string>({
  label,
  domain,
  types,
  value,
  onChange,
}: {
  label: string;
  domain: string;
  types: readonly T[];
  value: T | undefined;
  onChange: (type: T) => void;
}) {
  const { t } = useTranslation();
  return (
    <SelectField
      label={label}
      value={value ?? MIXED}
      options={[
        ...(value === undefined ? [{ value: MIXED, label: t('fields.mixed') }] : []),
        ...types.map((type) => ({ value: type, label: deviceTypeName({ domain, type }) })),
      ]}
      onChange={(next) => {
        const type = types.find((ty) => ty === next);
        if (type !== undefined) onChange(type);
      }}
    />
  );
}
