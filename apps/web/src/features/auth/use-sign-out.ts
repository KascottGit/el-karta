import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/app/supabase';
import { whenIdle } from '@/features/floorplan/save/autosave';
import { repository } from '@/features/projects/queries';
import { hasUnsavedChanges, modelStore } from '@/model/store';

/** Signs out after saving what is queued, asking first if some changes still could not be saved. */
export function useSignOut() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  return useCallback(async () => {
    // Autosave cannot run once the session is gone, so save what is queued first.
    while (modelStore.getState().saving) await whenIdle(modelStore);
    if (hasUnsavedChanges(modelStore.getState())) {
      await modelStore
        .getState()
        .save(repository)
        .catch(() => undefined);
    }
    if (hasUnsavedChanges(modelStore.getState()) && !window.confirm(t('auth.signOutUnsaved'))) {
      return;
    }
    await supabase.auth.signOut();
    modelStore.getState().clear();
    queryClient.clear();
  }, [t, queryClient]);
}
