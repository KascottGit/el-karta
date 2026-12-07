import { CircleCheck, CloudAlert, CloudUpload, LoaderCircle, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useStore } from 'zustand';
import { hasUnsavedChanges, modelStore, useModelStore } from '@/model/store';
import { Button } from '@/ui/button';
import { IconButton } from '@/ui/icon-button';
import { Popover, PopoverContent, PopoverTrigger } from '@/ui/popover';
import { toast } from '@/ui/sonner';
import { cn } from '@/ui/utils';
import type { Autosave } from './autosave';
import { useAutosave } from './autosave-context';
import { conflictMessage } from './conflict-text';
import { describeConflict, dismissConflicts } from './conflicts';
import { saveStateOf, toastsFor, type SaveCounts, type SaveState } from './save-state';

const ICON = {
  saving: LoaderCircle,
  failed: CloudAlert,
  conflict: TriangleAlert,
  unsaved: CloudUpload,
  saved: CircleCheck,
} as const;

const TONE: Record<SaveState, string> = {
  saving: 'text-muted-foreground',
  failed: 'text-destructive',
  conflict: 'text-amber-600 dark:text-amber-400',
  unsaved: 'text-muted-foreground',
  saved: 'text-muted-foreground',
};

const FAILED_TOAST = 'save-failed';
const CONFLICT_TOAST = 'save-conflicts';

/**
 * The save state as one fixed-size icon button, so the bar around it never changes size (ADR 0012).
 * Tapping it shows the full text, Retry and the changes that could not be saved; a failure or a new
 * conflict also shows a toast once. Renders nothing without autosave.
 */
export function SaveStatus() {
  const autosave = useAutosave();
  return autosave ? <AutosaveStatusView autosave={autosave} /> : null;
}

function AutosaveStatusView({ autosave }: { autosave: Autosave }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const saving = useModelStore((s) => s.saving);
  const unsaved = useModelStore(hasUnsavedChanges);
  const conflicts = useModelStore((s) => s.conflicts.length);
  const failed = useStore(autosave.status, (s) => s.failures > 0);

  const state = saveStateOf({ saving, failed, unsaved, conflicts });
  const label =
    state === 'conflict' ? t('save.conflicts.button', { count: conflicts }) : t(`save.${state}`);
  const Icon = ICON[state];

  useSaveToasts(autosave, setOpen);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <span role="status" className="sr-only">
        {label}
      </span>
      <PopoverTrigger asChild>
        <IconButton aria-label={label} className={TONE[state]}>
          <Icon aria-hidden className={state === 'saving' ? 'animate-spin' : undefined} />
        </IconButton>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(24rem,calc(100vw-2rem))] space-y-3 p-4 text-sm">
        <p className={cn('flex items-center gap-2 font-medium', TONE[state])}>
          <Icon aria-hidden className={cn('size-4', state === 'saving' && 'animate-spin')} />
          {label}
        </p>
        {state === 'failed' && (
          <>
            <p className="text-muted-foreground">{t('save.failedHint')}</p>
            <Button variant="outline" size="sm" onClick={autosave.retry}>
              {t('save.retry')}
            </Button>
          </>
        )}
        <ConflictList autosave={autosave} />
      </PopoverContent>
    </Popover>
  );
}

/** One toast when saving starts failing (with Retry) and one per batch of new conflicts. */
function useSaveToasts(autosave: Autosave, setDetailsOpen: (open: boolean) => void) {
  const { t } = useTranslation();
  useEffect(() => {
    const counts = (): SaveCounts => ({
      failures: autosave.status.getState().failures,
      conflicts: modelStore.getState().conflicts.length,
    });
    let last = counts();
    const update = () => {
      const next = counts();
      for (const shown of toastsFor(last, next)) {
        if (shown.kind === 'failed') {
          toast.error(t('save.failed'), {
            id: FAILED_TOAST,
            description: t('save.failedHint'),
            action: { label: t('save.retry'), onClick: autosave.retry },
          });
        } else if (shown.kind === 'recovered') {
          toast.dismiss(FAILED_TOAST);
        } else {
          toast.warning(t('save.conflicts.button', { count: shown.added }), {
            id: CONFLICT_TOAST,
            action: {
              label: t('save.conflicts.show'),
              onClick: () => {
                setDetailsOpen(true);
              },
            },
          });
        }
      }
      last = next;
    };
    const offStatus = autosave.status.subscribe(update);
    const offModel = modelStore.subscribe(update);
    return () => {
      offStatus();
      offModel();
    };
  }, [autosave, t, setDetailsOpen]);
}

function ConflictList({ autosave }: { autosave: Autosave }) {
  const { t } = useTranslation();
  const conflicts = useModelStore((s) => s.conflicts);
  const descriptions = useStore(autosave.status, (s) => s.conflictDescriptions);
  if (conflicts.length === 0) return null;

  const model = modelStore.getState().model;
  const items = conflicts.map(
    (c) => descriptions[c.change.id] ?? describeConflict(c, undefined, [model]),
  );

  return (
    <section className="space-y-3">
      <h2 className="font-semibold">{t('save.conflicts.title')}</h2>
      <p className="text-muted-foreground">{t('save.conflicts.explanation')}</p>
      <ul className="max-h-[50dvh] divide-y overflow-y-auto rounded-md border">
        {items.map((item) => (
          <li key={item.changeId} className="flex items-start gap-2 p-2">
            <div className="flex-1">
              <p>{conflictMessage(t, item)}</p>
              {item.floorName !== undefined && (
                <p className="text-xs text-muted-foreground">
                  {t('save.conflicts.onFloor', { floor: item.floorName })}
                </p>
              )}
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                dismissConflicts(modelStore, [item.changeId]);
              }}
            >
              {t('save.conflicts.dismiss')}
            </Button>
          </li>
        ))}
      </ul>
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          dismissConflicts(modelStore);
        }}
      >
        {t('save.conflicts.dismissAll')}
      </Button>
    </section>
  );
}
