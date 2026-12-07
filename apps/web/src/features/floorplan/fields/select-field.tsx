import type { ReactNode } from 'react';
import { Field } from './field';
import { selectClass } from './select';

export interface SelectOption {
  value: string;
  label: string;
}

/** A labelled native select that applies a choice at once. */
export function SelectField({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: ReactNode;
  value: string;
  options: readonly SelectOption[];
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <Field label={label} {...(className ? { className } : {})}>
      {(id) => (
        <select
          id={id}
          className={selectClass}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
          }}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}
