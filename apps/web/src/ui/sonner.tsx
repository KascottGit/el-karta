import { Toaster as Sonner, type ToasterProps } from 'sonner';
import { useResolvedTheme } from './theme/theme-store';

/**
 * Toasts sit at the bottom, above the editor's toolbar and the safe area, never over the top bar
 * (ADR 0012). `--toast-offset` is set by the editor layout.
 */
export function Toaster(props: ToasterProps) {
  const theme = useResolvedTheme();
  return (
    <Sonner
      theme={theme}
      position="bottom-center"
      mobileOffset={{ bottom: 'var(--toast-offset, 16px)' }}
      offset={{ bottom: 'var(--toast-offset, 24px)' }}
      toastOptions={{ classNames: { toast: 'rounded-xl! border! shadow-lg!' } }}
      {...props}
    />
  );
}

export { toast } from 'sonner';
