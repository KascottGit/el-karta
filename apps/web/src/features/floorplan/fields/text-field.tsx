import { CommitInput } from './commit-input';
import { Field } from './field';

/** A labelled text field for a name or label, trimmed and committed on Enter or blur. */
export function TextField({
  label,
  value,
  placeholder,
  onCommit,
}: {
  label: string;
  value: string;
  placeholder?: string | undefined;
  onCommit: (text: string) => void;
}) {
  return (
    <Field label={label}>
      {(id) => (
        <CommitInput
          id={id}
          autoComplete="off"
          placeholder={placeholder}
          value={value}
          valid={() => true}
          onCommit={(text) => {
            onCommit(text.trim());
          }}
        />
      )}
    </Field>
  );
}
