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
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/ui/dropdown-menu';
import { IconButton } from '@/ui/icon-button';
import {
  THEME_CHOICES,
  themeStore,
  useThemeChoice,
  type ThemeChoice,
} from '@/ui/theme/theme-store';

const isThemeChoice = (value: string): value is ThemeChoice =>
  (THEME_CHOICES as readonly string[]).includes(value);

/** System / light / dark as radio items, for any dropdown menu that offers the theme. */
export function ThemeRadioGroup() {
  const { t } = useTranslation();
  const choice = useThemeChoice();
  return (
    <>
      <DropdownMenuLabel>{t('theme.label')}</DropdownMenuLabel>
      <DropdownMenuRadioGroup
        value={choice}
        onValueChange={(value) => {
          if (isThemeChoice(value)) themeStore.getState().setChoice(value);
        }}
      >
        {THEME_CHOICES.map((c) => (
          <DropdownMenuRadioItem key={c} value={c}>
            {t(`theme.${c}`)}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </>
  );
}

/** The editor's "…" menu: theme, all projects, the account and sign-out, and the safety note. */
export function EditorMenu() {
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
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/">
            <FolderOpen aria-hidden />
            {t('menu.projects')}
          </Link>
        </DropdownMenuItem>
        {session && (
          <>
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
