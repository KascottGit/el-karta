import { useId, type ReactNode } from 'react';

/** A labelled checkbox that applies its change at once, with an optional hint below. */
export function CheckboxField({
  label,
  hint,
  checked,
  onChange,
}: {
  label: ReactNode;
  hint?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  const box = (
    <label htmlFor={id} className="flex items-center gap-2 text-sm">
      <input
        id={id}
        type="checkbox"
        className="size-4"
        checked={checked}
        onChange={(e) => {
          onChange(e.target.checked);
        }}
      />
      {label}
    </label>
  );
  if (hint === undefined) return box;
  return (
    <div className="flex flex-col gap-1">
      {box}
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}
