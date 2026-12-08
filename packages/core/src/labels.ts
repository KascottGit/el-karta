/** Values a label template can use. `{n}` may be padded with zeros: `{n:2}` gives `01`. */
export interface LabelValues {
  n?: number;
  parent?: string;
  room?: string;
  floor?: string;
}

const PLACEHOLDER = /\{(n|parent|room|floor)(?::(\d+))?\}/g;

/** The template filled in; a placeholder without a value is left as written. */
export function fillLabel(pattern: string, values: LabelValues): string {
  return pattern.replace(
    PLACEHOLDER,
    (match, key: keyof LabelValues, width: string | undefined) => {
      const value = values[key];
      if (value === undefined) return match;
      if (key !== 'n' || width === undefined) return String(value);
      const n = value as number;
      return (n < 0 ? '-' : '') + String(Math.abs(n)).padStart(Number(width), '0');
    },
  );
}

/** The template has an `{n}`, so filling it for several items gives different labels. */
export const countsUp = (pattern: string): boolean => /\{n(?::\d+)?\}/.test(pattern);

export interface LabelCounter {
  start: number;
  step: number;
}

/**
 * `count` labels from one template, the i-th with `n = start + i * step`. `valuesAt(i)` adds the
 * item's own values (its room, its floor).
 */
export function labelSequence(
  pattern: string,
  { start, step }: LabelCounter,
  count: number,
  valuesAt: (i: number) => Omit<LabelValues, 'n'> = () => ({}),
): string[] {
  return Array.from({ length: count }, (_, i) =>
    fillLabel(pattern, { ...valuesAt(i), n: start + i * step }),
  );
}
