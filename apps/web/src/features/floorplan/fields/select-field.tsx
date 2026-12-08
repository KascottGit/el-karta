import type { ReactNode } from 'react';
import { Field } from './field';
import { selectClass } from './select';

export interface SelectOption {
  value: string;
  label: string;
  /** Options with the same group label are shown under one heading. */
  group?: string;
}

const optionElement = (o: SelectOption) => (
  <option key={o.value} value={o.value}>
    {o.label}
  </option>
);

/** Ungrouped options stay in order; each group becomes one `optgroup` where it first appears. */
function renderOptions(options: readonly SelectOption[]) {
  const seen = new Set<string>();
  return options.flatMap((o) => {
    if (o.group === undefined) return [optionElement(o)];
    if (seen.has(o.group)) return [];
    seen.add(o.group);
    return [
      <optgroup key={`group:${o.group}`} label={o.group}>
        {options.filter((x) => x.group === o.group).map(optionElement)}
      </optgroup>,
    ];
  });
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
          {renderOptions(options)}
        </select>
      )}
    </Field>
  );
}
