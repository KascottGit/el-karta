import type { ReactNode } from 'react';

/**
 * A session switch that applies its change at once, such as snapping or "Lossa hörn": a full-width
 * 44 px row, label left, switch right.
 */
export function CheckboxField({
  label,
  title,
  checked,
  onChange,
}: {
  label: ReactNode;
  /** More on the switch, such as the desktop key that does the same while dragging. */
  title?: string | undefined;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      title={title}
      className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm font-medium"
    >
      <span className="min-w-0">{label}</span>
      <span className="relative inline-flex shrink-0">
        <input
          type="checkbox"
          role="switch"
          className="peer h-7 w-12 cursor-pointer appearance-none rounded-full bg-input transition-colors outline-none checked:bg-primary focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/80 dark:checked:bg-primary"
          checked={checked}
          onChange={(e) => {
            onChange(e.target.checked);
          }}
        />
        <span
          aria-hidden
          className="pointer-events-none absolute top-0.5 left-0.5 size-6 rounded-full bg-background shadow-sm transition-transform peer-checked:translate-x-5 dark:bg-foreground dark:peer-checked:bg-primary-foreground"
        />
      </span>
    </label>
  );
}
