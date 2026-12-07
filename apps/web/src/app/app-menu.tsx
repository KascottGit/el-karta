import { Ellipsis, FolderOpen, LogOut } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useSession } from '@/features/auth/session-context';
import { useSignOut } from '@/features/auth/use-sign-out';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/ui/dropdown-menu';
import { IconButton } from '@/ui/icon-button';
import { ThemeRadioGroup } from '@/ui/theme/theme-radio-group';

/**
 * The one app menu, in the editor's top bar and the header of every other page: theme, all
 * projects, the account and sign-out, and the safety note (the only place it is shown).
 */
export function AppMenu() {
  const { t } = useTranslation();
  const { session } = useSession();
  const signOut = useSignOut();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton aria-label={t('menu.open')}>
          <Ellipsis aria-hidden />
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="max-h-(--radix-dropdown-menu-content-available-height) w-72 overflow-y-auto"
      >
        <ThemeRadioGroup />
        {session && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/">
                <FolderOpen aria-hidden />
                {t('menu.projects')}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="truncate">
              {t('menu.account', { email: session.user.email })}
            </DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => void signOut()}>
              <LogOut aria-hidden />
              {t('auth.signOut')}
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>{t('menu.safety')}</DropdownMenuLabel>
        <p className="px-3 pb-2 text-xs text-muted-foreground">{t('app.safetyNote')}</p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
