import { SquareDashedMousePointer } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PanelSection } from '@/ui/panel-section';
import { useEditorStore } from '../editor-store';

/** How many items are selected, and how to select more, below the panels of a multi-selection. */
export function SelectionSummaryPanel() {
  const { t } = useTranslation();
  const count = useEditorStore((s) => s.selection.length);
  return (
    <PanelSection
      icon={SquareDashedMousePointer}
      title={t('bulk.select.count', { count })}
      hint={{ id: 'bulk.select', text: t('bulk.select.hint'), keys: t('bulk.select.keys') }}
    />
  );
}
