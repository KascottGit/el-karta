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
      <Label htmlFor={id} className="block truncate leading-tight">
        {label}
      </Label>
      {children(id)}
    </div>
  );
}

/** Related fields side by side, such as a wall's length, thickness and height. */
export function FieldGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-3 gap-2">{children}</div>;
}
