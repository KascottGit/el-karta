import { useTranslation } from 'react-i18next';
import { CheckboxField } from '../fields/checkbox-field';
import { setSnapping, useSnappingEnabled } from './snapping';

/** The checkbox that turns snapping on and off for every drawing tool. */
export function SnappingToggle() {
  const { t } = useTranslation();
  const enabled = useSnappingEnabled();
  return (
    <CheckboxField
      label={t('snapping.enabled')}
      title={t('snapping.altKey')}
      checked={enabled}
      onChange={setSnapping}
    />
  );
}
