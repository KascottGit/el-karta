import type { Id } from '@el-karta/core';
import { useModelStore } from '@/model/store';
import { resolveReference, useAlign } from './align-store';

/** The reference floor `floorId` is aligned to, following the panel's choice. */
export function useReference(floorId: Id): Id | null {
  const chosen = useAlign((s) => (s.floorId === floorId ? s.referenceFloorId : null));
  return useModelStore((s) => (s.model ? resolveReference(s.model, floorId, chosen) : null));
}
