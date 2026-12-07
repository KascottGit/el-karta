import {
  generateProject,
  SYNTHETIC_SPECS,
  type FloorRecord,
  type Id,
  type SyntheticSize,
} from '@el-karta/core';
import { useCallback, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router';
import { modelStore, useModelStore } from '@/model/store';
import { createSyntheticRepository } from './dev/synthetic-save';
import { FloorEditor } from './floor-editor';
import { AutosaveProvider } from './save/autosave-provider';

const isSize = (value: string): value is SyntheticSize => value in SYNTHETIC_SPECS;

const FLOOR_PARAM = 'floor';
/** `?save=memory` autosaves to an in-memory repository steered by `syntheticSaveStore`. */
const SAVE_PARAM = 'save';

const busiest = (floors: Record<string, FloorRecord>) =>
  Object.values(floors).reduce<FloorRecord | undefined>(
    (best, floor) =>
      !best || Object.keys(floor.data.devices).length > Object.keys(best.data.devices).length
        ? floor
        : best,
    undefined,
  );

/**
 * Dev-only: a synthetic project in the editor without the database, for performance checks and
 * e2e. It opens the busiest floor, or the one in `?floor=`. Nothing is saved unless `?save=memory`.
 */
export function SyntheticPage() {
  const { t } = useTranslation();
  const { size = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const chosen = params.get(FLOOR_PARAM);
  const saveToMemory = params.get(SAVE_PARAM) === 'memory';
  // A new repository per size, so the generated project can be created in it again.
  const repository = useMemo(
    () => (saveToMemory && isSize(size) ? createSyntheticRepository() : null),
    [saveToMemory, size],
  );
  // The floor id rather than the model, so that edits do not re-render the page.
  const floorId = useModelStore(
    // An unknown `?floor=` is kept, so the editor shows its not-found state.
    (s) => s.model && (chosen ?? busiest(s.model.floors)?.id),
  );
  const openFloor = useCallback(
    (id: Id) => {
      setParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set(FLOOR_PARAM, id);
        return next;
      });
    },
    [setParams],
  );

  useEffect(() => {
    if (!isSize(size)) return;
    if (!repository) {
      modelStore.getState().load(generateProject(size));
      return;
    }
    const generated = generateProject(size);
    void repository
      .createProject(generated)
      // A second run of the effect (React's strict mode) finds the project already there.
      .catch(() => repository.loadProject(generated.project.id))
      .then((model) => {
        modelStore.getState().load(model, { discardUnsaved: true });
      });
  }, [size, repository]);

  if (!isSize(size)) {
    return (
      <p className="p-4">
        {t('editor.unknownSize', { sizes: Object.keys(SYNTHETIC_SPECS).join(', ') })}
      </p>
    );
  }
  if (!floorId) return null;
  const editor = <FloorEditor floorId={floorId} backTo="/" onOpenFloor={openFloor} />;
  return repository ? (
    <AutosaveProvider repository={repository}>{editor}</AutosaveProvider>
  ) : (
    editor
  );
}
