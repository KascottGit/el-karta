import { useTranslation } from 'react-i18next';
import { useEditorStore } from '@/features/floorplan/editor-store';
import { CONNECT_TOOL } from '@/features/power/connect-store';
import { FloatPill } from './float-pill';
import { toggleLinkedMode, useLinkedMode } from './linked-store';
import { useLinked } from './use-linked';

/**
 * Says which way the focus's links are shown ("Matar" or "Matar + matas från") when it has both,
 * and flips the mode on a tap. Hidden for a leaf and while connecting.
 */
export function ModePill() {
  const { t } = useTranslation();
  const linked = useLinked();
  const mode = useLinkedMode();
  const connecting = useEditorStore((s) => s.tool === CONNECT_TOOL);
  if (!linked?.set.toggles || connecting) return null;
  return (
    <FloatPill
      data-testid="linked-mode"
      aria-pressed={mode === 'both'}
      title={t('linked.mode.toggle')}
      onClick={toggleLinkedMode}
    >
      {t(`linked.mode.${mode}`)}
    </FloatPill>
  );
}
