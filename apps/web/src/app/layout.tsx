import { SunMoon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, useMatches } from 'react-router';
import { useSession } from '@/features/auth/session-context';
import { useSignOut } from '@/features/auth/use-sign-out';
import { ThemeRadioGroup } from '@/features/floorplan/editor-menu';
import { Button } from '@/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/ui/dropdown-menu';
import { IconButton } from '@/ui/icon-button';
import { cn } from '@/ui/utils';
import { isFullBleed } from './route-handle';

export function AppLayout() {
  const fullBleed = useMatches().some((m) => isFullBleed(m.handle));

  // The editor brings its own top bar and menu with this header's and footer's content. The
  // header and footer are left out rather than the tree changed, so pages below keep their state.
  return (
    <div className={cn('flex flex-col', fullBleed ? 'h-dvh overflow-hidden' : 'min-h-dvh')}>
      {!fullBleed && <AppHeader />}
      <main className={fullBleed ? 'flex min-h-0 flex-1 flex-col' : 'flex-1 p-4'}>
        <Outlet />
      </main>
      {!fullBleed && <AppFooter />}
    </div>
  );
}

function AppHeader() {
  const { t } = useTranslation();
  const { session } = useSession();
  const signOut = useSignOut();
  return (
    <header className="flex items-center gap-4 border-b px-4 py-3">
      <Link to="/" className="font-semibold">
        {t('app.name')}
      </Link>
      {session && (
        <nav className="text-sm text-muted-foreground">
          <Link to="/">{t('nav.projects')}</Link>
        </nav>
      )}
      <div className="ml-auto flex items-center gap-3">
        {session && (
          <span className="hidden text-sm text-muted-foreground sm:inline">
            {session.user.email}
          </span>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton aria-label={t('theme.label')}>
              <SunMoon aria-hidden />
            </IconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <ThemeRadioGroup />
          </DropdownMenuContent>
        </DropdownMenu>
        {session && (
          <Button variant="outline" size="sm" onClick={() => void signOut()}>
            {t('auth.signOut')}
          </Button>
        )}
      </div>
    </header>
  );
}

function AppFooter() {
  const { t } = useTranslation();
  return (
    <footer className="border-t px-4 py-2 text-xs text-muted-foreground">
      {t('app.safetyNote')}
    </footer>
  );
}
