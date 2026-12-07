import { describe, expect, it } from 'vitest';
import { saveStateOf, toastsFor, type SaveCounts } from './save-state';

const idle = { saving: false, failed: false, unsaved: false, conflicts: 0 };

describe('saveStateOf', () => {
  it('is saved with nothing queued', () => {
    expect(saveStateOf(idle)).toBe('saved');
  });

  it('is unsaved while changes wait for the debounce', () => {
    expect(saveStateOf({ ...idle, unsaved: true })).toBe('unsaved');
  });

  it('shows a running save over everything else', () => {
    expect(saveStateOf({ saving: true, failed: true, unsaved: true, conflicts: 2 })).toBe('saving');
  });

  it('is failed only while the failed changes still wait', () => {
    expect(saveStateOf({ ...idle, failed: true, unsaved: true, conflicts: 1 })).toBe('failed');
    expect(saveStateOf({ ...idle, failed: true })).toBe('saved');
  });

  it('shows conflicts over unsaved changes until they are dismissed', () => {
    expect(saveStateOf({ ...idle, unsaved: true, conflicts: 1 })).toBe('conflict');
    expect(saveStateOf({ ...idle, conflicts: 1 })).toBe('conflict');
  });
});

describe('toastsFor', () => {
  const run = (steps: SaveCounts[]) =>
    steps.slice(1).flatMap((next, i) => toastsFor(steps[i]!, next));
  const ok = { failures: 0, conflicts: 0 };

  it('toasts once while saves keep failing, and dismisses it when a save works', () => {
    expect(
      run([
        ok,
        { failures: 1, conflicts: 0 },
        { failures: 2, conflicts: 0 },
        { failures: 3, conflicts: 0 },
        ok,
      ]),
    ).toEqual([{ kind: 'failed' }, { kind: 'recovered' }]);
  });

  it('toasts again when saving fails after a recovery', () => {
    const failing = { failures: 1, conflicts: 0 };
    expect(run([ok, failing, ok, failing])).toEqual([
      { kind: 'failed' },
      { kind: 'recovered' },
      { kind: 'failed' },
    ]);
  });

  it('toasts once per rise in conflicts, never when they stay or fall', () => {
    expect(
      run([
        ok,
        { failures: 0, conflicts: 2 },
        { failures: 0, conflicts: 2 },
        { failures: 0, conflicts: 1 },
        { failures: 0, conflicts: 0 },
        { failures: 0, conflicts: 1 },
      ]),
    ).toEqual([
      { kind: 'conflicts', added: 2 },
      { kind: 'conflicts', added: 1 },
    ]);
  });

  it('nothing changes, nothing shows', () => {
    expect(toastsFor(ok, ok)).toEqual([]);
  });
});
