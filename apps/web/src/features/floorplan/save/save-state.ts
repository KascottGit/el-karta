export type SaveState = 'saving' | 'failed' | 'conflict' | 'unsaved' | 'saved';

/**
 * The one state the save icon shows. A running save wins, then a failure that still has changes
 * waiting, then changes that could not be saved, then changes not yet sent.
 */
export function saveStateOf({
  saving,
  failed,
  unsaved,
  conflicts,
}: {
  saving: boolean;
  failed: boolean;
  unsaved: boolean;
  conflicts: number;
}): SaveState {
  if (saving) return 'saving';
  if (failed && unsaved) return 'failed';
  if (conflicts > 0) return 'conflict';
  return unsaved ? 'unsaved' : 'saved';
}
