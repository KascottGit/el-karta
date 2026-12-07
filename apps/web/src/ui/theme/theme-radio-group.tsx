import { useTranslation } from 'react-i18next';
import { DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem } from '../dropdown-menu';
import { THEME_CHOICES, themeStore, useThemeChoice, type ThemeChoice } from './theme-store';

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
