import { Ruler, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/ui/icon-button';
import { PanelSection } from '@/ui/panel-section';
import { editorStore } from '../editor-store';
import { SCALE_TOOL } from './tools';

/**
 * Shown while the floor's scale is an AI estimate, whatever tool is in use, so a guess is never taken
 * for a measurement (M4 decision 2). The scale tool's own panel shows the scale instead.
 */
export function ScaleNotice() {
  const { t } = useTranslation();
  return (
    <PanelSection
      role="status"
      icon={TriangleAlert}
      title={t('background.estimated.title')}
      actions={
        <IconButton
          variant="floating"
          aria-label={t('background.measure')}
          title={t('background.measure')}
          onClick={() => {
            editorStore.getState().setTool(SCALE_TOOL);
          }}
        >
          <Ruler />
        </IconButton>
      }
    />
  );
}
