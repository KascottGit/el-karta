import { Search, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CanvasContext } from '@/features/floorplan/canvas/extension';
import { isEditableTarget } from '@/features/floorplan/canvas/use-editor-keyboard';
import { modelStore } from '@/model/store';
import { IconButton } from '@/ui/icon-button';
import { Input } from '@/ui/input';
import { pickResult } from './pick-result';
import { runSearch, searchIndexFor, GROUP_LIMIT } from './search-index';
import type { SearchProvider } from './search-provider';
import { setSearchOpen, useSearchOpen } from './search-store';

/** The key that opens search; not a tool or action shortcut, so it cannot clash with those. */
export const SEARCH_KEY = '/';

export function SearchButton() {
  const { t } = useTranslation();
  return (
    <IconButton
      aria-label={t('search.open')}
      title={`${t('search.open')} (${SEARCH_KEY})`}
      onClick={() => {
        setSearchOpen(true);
      }}
    >
      <Search aria-hidden />
    </IconButton>
  );
}

function Results({
  providers,
  ctx,
}: {
  providers: readonly SearchProvider[];
  ctx: Pick<CanvasContext, 'openFloor'>;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const groups = useMemo(() => {
    const model = modelStore.getState().model;
    if (!model || query.trim() === '') return [];
    return runSearch(searchIndexFor(providers, model, t), model, query, t);
  }, [providers, query, t]);

  return (
    <>
      <div className="flex items-center gap-1 border-b p-1">
        <Search aria-hidden className="ml-2 size-5 shrink-0 text-muted-foreground" />
        <Input
          autoFocus
          type="search"
          value={query}
          placeholder={t('search.placeholder')}
          aria-label={t('search.field')}
          className="h-11 border-0 bg-transparent px-1 text-base shadow-none focus-visible:ring-0 md:text-base"
          onChange={(e) => {
            setQuery(e.target.value);
          }}
        />
        <Dialog.Close asChild>
          <IconButton aria-label={t('search.close')}>
            <X aria-hidden />
          </IconButton>
        </Dialog.Close>
      </div>
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        data-testid="search-results"
      >
        {query.trim() === '' ? (
          <p className="p-4 text-sm text-muted-foreground">{t('search.hint')}</p>
        ) : groups.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">{t('search.none')}</p>
        ) : (
          groups.map(({ provider, entries, total }) => (
            <section key={provider.id} aria-label={t(provider.groupKey)}>
              <h2 className="sticky top-0 bg-background px-4 py-1.5 text-xs font-medium text-muted-foreground">
                {t(provider.groupKey)}
                {total > GROUP_LIMIT && (
                  <span className="ml-2 font-normal">
                    {t('search.shown', { shown: GROUP_LIMIT, total })}
                  </span>
                )}
              </h2>
              <ul>
                {entries.map((entry) => (
                  <li key={entry.key}>
                    <button
                      type="button"
                      className="flex min-h-11 w-full flex-col justify-center px-4 py-1.5 text-left outline-none hover:bg-muted focus-visible:bg-muted"
                      onClick={() => {
                        const model = modelStore.getState().model;
                        setSearchOpen(false);
                        if (model) pickResult(ctx, model, entry.target);
                      }}
                    >
                      <span className="truncate text-sm">{entry.title}</span>
                      {entry.detail && (
                        <span className="truncate text-xs text-muted-foreground">
                          {entry.detail}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </>
  );
}

/**
 * The search sheet over the editor: one field, results as you type, grouped by provider. A tap on
 * a result closes it and shows the result. `/` opens it from anywhere outside a text field. It is
 * a dialog over the page, so the canvas keeps its size (ADR 0012).
 */
export function SearchSheet({
  providers,
  ctx,
}: {
  providers: readonly SearchProvider[];
  ctx: Pick<CanvasContext, 'openFloor'>;
}) {
  const { t } = useTranslation();
  const open = useSearchOpen();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== SEARCH_KEY || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      setSearchOpen(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return (
    <Dialog.Root open={open} onOpenChange={setSearchOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/30" />
        <Dialog.Content
          aria-describedby={undefined}
          data-testid="search-sheet"
          className="fixed inset-0 z-50 flex flex-col bg-background pt-[env(safe-area-inset-top)] outline-none md:inset-x-auto md:top-16 md:bottom-auto md:left-1/2 md:max-h-[70dvh] md:w-[32rem] md:-translate-x-1/2 md:rounded-xl md:border md:pt-0 md:shadow-lg"
        >
          <Dialog.Title className="sr-only">{t('search.title')}</Dialog.Title>
          <Results providers={providers} ctx={ctx} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
