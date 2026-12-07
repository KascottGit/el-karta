import type { Id } from '@el-karta/core';
import { modelStore } from '@/model/store';
import { editorStore } from '../editor-store';
import { deleteSelection, isSelected, type SelectionItem } from '../canvas/selection';

/**
 * Removes the given items in one undoable edit, the same way the Delete key does
 * (`deleteSelection`), and drops them from the selection, keeping any other selected items.
 */
export function deleteItems(floorId: Id, items: readonly SelectionItem[]) {
  const floor = modelStore.getState().model?.floors[floorId];
  const edit = floor && deleteSelection(floor, items);
  if (edit) modelStore.getState().apply(edit);
  const { selection, select } = editorStore.getState();
  select(selection.filter((s) => !isSelected(items, s)));
}
