import { useId, type ReactNode } from 'react';
import { Label } from '@/ui/label';
import { cn } from '@/ui/utils';

/** Classes for a text or number input in a panel: 44 px tall for touch. */
export const inputClass = 'h-11';

/** A label over its control; `children` gets the id to give the control. */
export function Field({
  label,
  className,
  children,
}: {
  label: ReactNode;
  className?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className={cn('grid min-w-0 content-start gap-1.5', className)}>
      <Label
        htmlFor={id}
        className="line-clamp-2 block leading-tight"
        {...(typeof label === 'string' ? { title: label } : {})}
      >
        {label}
      </Label>
      {children(id)}
    </div>
  );
}

/**
 * Related fields side by side, such as a wall's length, thickness and height. A label that wraps
 * to two lines pushes its own label up, so the inputs stay in line.
 */
export function FieldGrid({ columns = 3, children }: { columns?: 2 | 3; children: ReactNode }) {
  return (
    <div className={cn('grid items-end gap-2', columns === 2 ? 'grid-cols-2' : 'grid-cols-3')}>
      {children}
    </div>
  );
}
