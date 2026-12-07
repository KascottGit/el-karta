import { useSyncExternalStore } from 'react';
import { createStore, useStore } from 'zustand';
import { persist } from 'zustand/middleware';

export const THEME_CHOICES = ['system', 'light', 'dark'] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];
export type ThemeName = 'light' | 'dark';

/** Shared with the pre-paint snippet in `index.html`, which reads it before React loads. */
export const THEME_STORAGE_KEY = 'el-karta-theme';

/** The `theme-color` meta per theme, matching `--background`, so the phone's status bar follows. */
export const THEME_COLOR: Readonly<Record<ThemeName, string>> = {
  light: '#ffffff',
  dark: '#0a0a0a',
};

const DARK_QUERY = '(prefers-color-scheme: dark)';

interface ThemeState {
  choice: ThemeChoice;
  setChoice(choice: ThemeChoice): void;
}

export const themeStore = createStore<ThemeState>()(
  persist(
    (set) => ({
      choice: 'system',
      setChoice: (choice) => {
        set({ choice });
      },
    }),
    { name: THEME_STORAGE_KEY, partialize: (s) => ({ choice: s.choice }) },
  ),
);

export const resolveTheme = (choice: ThemeChoice, systemDark: boolean): ThemeName =>
  choice === 'system' ? (systemDark ? 'dark' : 'light') : choice;

let darkQuery: MediaQueryList | null | undefined;

/** Created once: every canvas layer reads the theme, and each subscription and snapshot asks. */
const media = () =>
  (darkQuery ??=
    typeof window !== 'undefined' && 'matchMedia' in window ? window.matchMedia(DARK_QUERY) : null);

function subscribeSystem(onChange: () => void) {
  const m = media();
  m?.addEventListener('change', onChange);
  return () => m?.removeEventListener('change', onChange);
}

const systemDark = () => media()?.matches ?? false;

export const useThemeChoice = () => useStore(themeStore, (s) => s.choice);

/** The theme in effect: the stored choice, with `system` following the OS live. */
export function useResolvedTheme(): ThemeName {
  const choice = useThemeChoice();
  const dark = useSyncExternalStore(subscribeSystem, systemDark, () => false);
  return resolveTheme(choice, dark);
}

/** Puts the resolved theme on `<html>` and the `theme-color` meta. */
export function applyTheme(theme: ThemeName, doc: Document = document) {
  doc.documentElement.classList.toggle('dark', theme === 'dark');
  doc.documentElement.style.colorScheme = theme;
  doc.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme]);
}
