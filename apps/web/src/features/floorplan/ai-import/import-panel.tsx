import { useQueryClient } from '@tanstack/react-query';
import { LoaderCircle, WandSparkles, X } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/ui/button';
import { Hint } from '@/ui/hint';
import { IconButton } from '@/ui/icon-button';
import { PanelSection } from '@/ui/panel-section';
import type { CanvasContext } from '../canvas/extension';
import {
  cancelImport,
  connectImport,
  estimateScale,
  measureScale,
  retryImport,
} from './controller';
import { useImport, type ImportStep } from './import-store';

function Busy({ text }: { text: string }) {
  return (
    <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
      <LoaderCircle aria-hidden className="size-4 shrink-0 animate-spin" />
      {text}
    </p>
  );
}

const CANCELLABLE: ReadonlySet<ImportStep['step']> = new Set(['reading', 'ask-scale', 'measuring']);

function Body({ current }: { current: ImportStep }) {
  const { t } = useTranslation();
  switch (current.step) {
    case 'idle':
      return null;
    case 'reading':
      return (
        <>
          <Busy
            text={
              current.progress?.step === 'tile' && current.progress.count > 1
                ? t('ai.import.readingTile', {
                    index: current.progress.index + 1,
                    count: current.progress.count,
                  })
                : current.progress?.step === 'tile'
                  ? t('ai.import.reading')
                  : t('ai.import.locating')
            }
          />
          <Hint id="ai.import.keepEditing" inline>
            {t('ai.import.keepEditing')}
          </Hint>
        </>
      );
    case 'ask-scale':
      return (
        <>
          <p className="text-sm font-medium">{t('ai.import.askScale')}</p>
          <Hint id="ai.import.askScale" inline>
            {t('ai.import.askScaleHint')}
          </Hint>
          <div className="grid grid-cols-2 gap-2">
            <Button className="h-11" onClick={measureScale}>
              {t('ai.import.measure')}
            </Button>
            <Button className="h-11" variant="outline" onClick={() => void estimateScale()}>
              {t('ai.import.estimate')}
            </Button>
          </div>
        </>
      );
    case 'measuring':
      return <p className="text-sm">{t('ai.import.measuring')}</p>;
    case 'saving':
      return <Busy text={t('ai.import.saving')} />;
    case 'updating':
      return <Busy text={t('ai.import.updating')} />;
    case 'failed':
      return (
        <>
          <p role="alert" className="text-sm text-destructive">
            {t(`ai.import.errors.${current.error}`)}
          </p>
          <Button
            className="h-11"
            variant="outline"
            onClick={() => {
              void retryImport();
            }}
          >
            {t('ai.import.retry')}
          </Button>
        </>
      );
  }
}

/** Progress, the scale question and errors of an import of this floor's plan. */
export function ImportPanel({ ctx }: { ctx: CanvasContext }) {
  const { t } = useTranslation();
  const current = useImport();
  if (current.step === 'idle' || current.floorId !== ctx.floorId) return null;
  // Saving and updating finish on their own; before that the import can be stopped.
  const close =
    current.step === 'failed'
      ? t('ai.import.close')
      : CANCELLABLE.has(current.step)
        ? t('common.cancel')
        : null;
  return (
    <PanelSection
      icon={WandSparkles}
      title={t('ai.import.action')}
      actions={
        close && (
          <IconButton aria-label={close} title={close} onClick={cancelImport}>
            <X />
          </IconButton>
        )
      }
    >
      <Body current={current} />
    </PanelSection>
  );
}

/**
 * Draws nothing; mounted with the canvas so the import has the query cache and hears about scales
 * set with the scale tool while a floor is open.
 */
export function ImportConnector() {
  const queries = useQueryClient();
  useEffect(() => connectImport(queries), [queries]);
  return null;
}
