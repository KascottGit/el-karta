import { describe, expect, it } from 'vitest';
import { saveStateOf } from './save-state';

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
