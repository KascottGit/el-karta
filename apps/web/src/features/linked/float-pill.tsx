import type { ComponentProps } from 'react';
import { cn } from '@/ui/utils';

/** A pill-shaped button floating over the canvas, as in the linked floats row. */
export function FloatPill({ className, type = 'button', ...props }: ComponentProps<'button'>) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex min-h-11 items-center rounded-full border bg-background px-4 text-sm tabular-nums shadow-[0_2px_8px_rgb(0_0_0/0.12)]',
        'hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
        className,
      )}
      {...props}
    />
  );
}
