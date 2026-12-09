import { FILES_REMOVED, RepositoryError } from '@el-karta/data-supabase';

/** The i18n key for a failed delete or leave; a half-done delete has its own text. */
export function removeErrorKey(action: 'delete' | 'leave', error: Error) {
  if (action === 'leave') return 'projects.leaveFailed' as const;
  return error instanceof RepositoryError && error.code === FILES_REMOVED
    ? ('projects.deleteFilesRemoved' as const)
    : ('projects.deleteFailed' as const);
}
