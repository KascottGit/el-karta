import { Dialog } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from './utils';

/**
 * A full-screen modal sheet over the page (search, the circuit list): a dialog, so the canvas keeps
 * its size (ADR 0012). `className` adds to the content, e.g. a smaller floating look on desktop.
 * The title is for screen readers; the content brings its own visible header.
 */
export function SheetDialog({
  open,
  onOpenChange,
  title,
  testId,
  className,
  printArea = false,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  testId: string;
  className?: string;
  /** Marks the sheet as what `window.print()` prints: the rest of the page is hidden (index.css). */
  printArea?: boolean;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/30" />
        <Dialog.Content
          aria-describedby={undefined}
          data-testid={testId}
          {...(printArea ? { 'data-print-area': '' } : {})}
          className={cn(
            'fixed inset-0 z-50 flex flex-col bg-background pt-[env(safe-area-inset-top)] outline-none',
            className,
          )}
        >
          <Dialog.Title className="sr-only">{title}</Dialog.Title>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
