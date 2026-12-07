import { useLayoutEffect, type ReactNode } from 'react';
import { applyTheme, useResolvedTheme } from './theme-store';

/** Keeps `<html>` in step with the theme; the pre-paint snippet in `index.html` sets it first. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useResolvedTheme();
  useLayoutEffect(() => {
    applyTheme(theme);
  }, [theme]);
  return children;
}
