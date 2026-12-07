import { useEffect } from 'react';
import { Toaster as Sonner, type ToasterProps } from 'sonner';
import { useResolvedTheme } from './theme/theme-store';

const SAFE_BOTTOM = 'env(safe-area-inset-bottom)';

/**
 * Toasts sit at the bottom, above the safe area and, in the editor, above its toolbar, never over
 * the top bar (ADR 0012). Their distance from the bottom is `--toast-offset` when a page sets it
 * with `useToastOffset`, otherwise 16 px (24 px on wide screens) above the safe area.
 */
export function Toaster(props: ToasterProps) {
  const theme = useResolvedTheme();
  return (
    <Sonner
      theme={theme}
      position="bottom-center"
      mobileOffset={{ bottom: `var(--toast-offset, calc(16px + ${SAFE_BOTTOM}))` }}
      offset={{ bottom: `var(--toast-offset, calc(24px + ${SAFE_BOTTOM}))` }}
      toastOptions={{ classNames: { toast: 'rounded-xl! border! shadow-lg!' } }}
      {...props}
    />
  );
}

/**
 * Sets `--toast-offset` while the caller is mounted. It goes on `<html>`, since the toaster is
 * mounted once for the app, outside the page that sets it.
 */
export function useToastOffset(offset: string) {
  useEffect(() => {
    const style = document.documentElement.style;
    style.setProperty('--toast-offset', offset);
    return () => {
      style.removeProperty('--toast-offset');
    };
  }, [offset]);
}

export { toast } from 'sonner';
