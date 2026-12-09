import { FILES_REMOVED, RepositoryError } from '@el-karta/data-supabase';
import { NotFoundError } from '@el-karta/core';
import { describe, expect, it } from 'vitest';
import { removeErrorKey } from './remove-error';

describe('removeErrorKey', () => {
  it('tells a half-done delete apart from one where nothing was removed', () => {
    expect(removeErrorKey('delete', new RepositoryError('row', FILES_REMOVED))).toBe(
      'projects.deleteFilesRemoved',
    );
    expect(removeErrorKey('delete', new RepositoryError('storage'))).toBe('projects.deleteFailed');
    expect(removeErrorKey('delete', new NotFoundError('gone'))).toBe('projects.deleteFailed');
    expect(removeErrorKey('leave', new NotFoundError('owner'))).toBe('projects.leaveFailed');
  });
});
