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

/** What the toasts follow: consecutive failed saves and the number of unsaveable changes. */
export interface SaveCounts {
  failures: number;
  conflicts: number;
}

export type SaveToast =
  { kind: 'failed' } | { kind: 'recovered' } | { kind: 'conflicts'; added: number };

/**
 * The toasts a change of `SaveCounts` calls for: one when saving starts failing (not per retry),
 * dismissing it once a save works again, and one when conflicts are added (not when dismissed).
 */
export function toastsFor(prev: SaveCounts, next: SaveCounts): SaveToast[] {
  const toasts: SaveToast[] = [];
  if (next.failures > 0 && prev.failures === 0) toasts.push({ kind: 'failed' });
  if (next.failures === 0 && prev.failures > 0) toasts.push({ kind: 'recovered' });
  if (next.conflicts > prev.conflicts) {
    toasts.push({ kind: 'conflicts', added: next.conflicts - prev.conflicts });
  }
  return toasts;
}
