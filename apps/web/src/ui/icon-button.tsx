import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from './utils';

/** The `IconButton` look, for a link that looks like one. */
export const iconButton = cva(
  'inline-flex size-11 shrink-0 items-center justify-center outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=size-])]:size-5',
  {
    variants: {
      variant: {
        ghost: 'rounded-xl hover:bg-muted aria-expanded:bg-muted aria-pressed:bg-muted',
        floating:
          'rounded-full border bg-background shadow-[0_2px_8px_rgb(0_0_0/0.12)] hover:bg-muted',
        destructive: 'rounded-xl text-destructive hover:bg-destructive/10',
      },
    },
    defaultVariants: { variant: 'ghost' },
  },
);

/** A 44 px icon-only button; `aria-label` is required since it has no visible text. */
export function IconButton({
  className,
  variant,
  type = 'button',
  ...props
}: ComponentProps<'button'> & VariantProps<typeof iconButton> & { 'aria-label': string }) {
  return <button type={type} className={cn(iconButton({ variant }), className)} {...props} />;
}

/** A column of floating buttons over a corner of the canvas. */
export function FloatingButtons({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="floating-buttons"
      className={cn(
        'pointer-events-none absolute z-10 flex flex-col gap-2 *:pointer-events-auto',
        className,
      )}
      {...props}
    />
  );
}
