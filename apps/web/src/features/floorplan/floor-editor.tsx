import type { Id } from '@el-karta/core';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { useModelStore } from '@/model/store';
import { EditorWorkspace } from './canvas/editor-workspace';
import { EditorMessage, EditorTopBar } from './editor-top-bar';
import { extensions } from './extensions';

/**
 * The editor for one floor of the project in the model store. Memoized, since the pages around it
 * re-render on every edit and the editor's parts subscribe to what they show themselves.
 */
export const FloorEditor = memo(function FloorEditor({
  floorId,
  backTo,
  onOpenFloor,
}: {
  floorId: Id;
  backTo: string;
  /** Opens another floor: a new URL, keeping the search parameters (the view mode). */
  onOpenFloor: (floorId: Id) => void;
}) {
  const { t } = useTranslation();
  // Only the name, so that edits to the floor do not re-render the workspace.
  const name = useModelStore((s) => s.model?.floors[floorId]?.name);

  if (name === undefined) {
    return (
      <EditorMessage backTo={backTo}>
        <p className="text-destructive">{t('editor.floorNotFound')}</p>
      </EditorMessage>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <EditorTopBar backTo={backTo} floor={{ floorId, name, onOpenFloor }} />
      <EditorWorkspace floorId={floorId} extensions={extensions} onOpenFloor={onOpenFloor} />
    </div>
  );
});
