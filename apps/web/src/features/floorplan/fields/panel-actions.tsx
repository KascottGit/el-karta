import type { Id } from '@el-karta/core';
import { Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/ui/icon-button';
import { ClipboardButtons } from '@/features/devices/clipboard-buttons';
import { editorStore } from '../editor-store';
import type { SelectionItem } from '../canvas/selection';
import { deleteItems } from '../canvas/commands';

/** The header button that deletes a panel's items. */
export function DeleteButton({ label, onDelete }: { label: string; onDelete: () => void }) {
  return (
    <IconButton variant="destructive" aria-label={label} title={label} onClick={onDelete}>
      <Trash2 />
    </IconButton>
  );
}

/** The header button that clears the selection, which also closes a selection's panels. */
export function DeselectButton() {
  const { t } = useTranslation();
  return (
    <IconButton
      aria-label={t('canvas.deselect')}
      title={t('canvas.deselect')}
      onClick={() => {
        editorStore.getState().select([]);
      }}
    >
      <X />
    </IconButton>
  );
}

/** Copy and paste (for devices), delete and deselect: the header actions of every selection panel. */
export function SelectionActions({
  floorId,
  items,
  deleteLabel,
}: {
  floorId: Id;
  items: readonly SelectionItem[];
  deleteLabel: string;
}) {
  return (
    <>
      <ClipboardButtons floorId={floorId} items={items} />
      <DeleteButton
        label={deleteLabel}
        onDelete={() => {
          deleteItems(floorId, items);
        }}
      />
      <DeselectButton />
    </>
  );
}
