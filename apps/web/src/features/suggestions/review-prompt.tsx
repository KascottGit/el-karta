import { Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { CanvasContext } from '@/features/floorplan/canvas/extension';
import { editorStore } from '@/features/floorplan/editor-store';
import { Button } from '@/ui/button';
import { PanelSection } from '@/ui/panel-section';
import { onFloor, useSuggestions } from './suggestions-store';
import { SUGGESTIONS_TOOL } from './tool';

/**
 * "N förslag att granska" with a button to the review tool, so pending suggestions are not missed
 * (shown while `reviewPromptVisible`).
 */
export function ReviewPrompt({ ctx }: { ctx: CanvasContext }) {
  const { t } = useTranslation();
  const count = useSuggestions((s) => onFloor(s.pending, ctx.floorId) ?? 0);
  return (
    <PanelSection
      icon={Sparkles}
      title={t('suggestions.tool')}
      summary={t('suggestions.remaining', { count })}
      actions={
        <Button
          className="h-11"
          variant="outline"
          onClick={() => {
            editorStore.getState().setTool(SUGGESTIONS_TOOL);
          }}
        >
          {t('suggestions.review')}
        </Button>
      }
    />
  );
}
