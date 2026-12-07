import { useTranslation } from 'react-i18next';
import { Link, Outlet, useMatches } from 'react-router';
import { cn } from '@/ui/utils';
import { AppMenu } from './app-menu';
import { isFullBleed } from './route-handle';

export function AppLayout() {
  const fullBleed = useMatches().some((m) => isFullBleed(m.handle));

  // The editor brings its own top bar with the same menu. The header is left out rather than the
  // tree changed, so pages below keep their state.
  return (
    <div className={cn('flex flex-col', fullBleed ? 'h-dvh overflow-hidden' : 'min-h-dvh')}>
      {!fullBleed && <AppHeader />}
      <main
        className={
          fullBleed
            ? 'flex min-h-0 flex-1 flex-col'
            : 'flex flex-1 flex-col pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))] pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]'
        }
      >
        <Outlet />
      </main>
    </div>
  );
}

/** The list pages' top bar: the editor's height (ADR 0012), the app name home, and the app menu. */
function AppHeader() {
  const { t } = useTranslation();
  return (
    <header
      data-testid="app-header"
      className="sticky top-0 z-20 flex h-[calc(3rem+env(safe-area-inset-top))] shrink-0 items-center gap-1 border-b bg-background px-1 pt-[env(safe-area-inset-top)]"
    >
      <Link
        to="/"
        className="flex h-11 items-center rounded-xl px-3 text-base font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {t('app.name')}
      </Link>
      <div className="flex-1" />
      <AppMenu />
    </header>
  );
}
