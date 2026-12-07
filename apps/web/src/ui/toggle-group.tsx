import { ToggleGroup as Group } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from './utils';

/** A segmented control: one choice of a few, e.g. 2D / 3D or a wall's handle mode. */
export function SegmentedControl({ className, ...props }: ComponentProps<typeof Group.Root>) {
  return (
    <Group.Root
      className={cn('inline-flex h-9 shrink-0 rounded-[10px] bg-muted p-0.5', className)}
      {...props}
    />
  );
}

export function SegmentedItem({ className, ...props }: ComponentProps<typeof Group.Item>) {
  return (
    <Group.Item
      className={cn(
        'min-w-10 rounded-lg px-3 text-[13px] font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=on]:bg-background data-[state=on]:font-semibold data-[state=on]:text-foreground data-[state=on]:shadow-sm',
        className,
      )}
      {...props}
    />
  );
}
