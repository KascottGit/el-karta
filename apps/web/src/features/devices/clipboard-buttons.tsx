import type { Id } from '@el-karta/core';
import { Copy, ClipboardPaste } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useModelStore } from '@/model/store';
import { IconButton } from '@/ui/icon-button';
import { selectionDevices, type SelectionItem } from '@/features/floorplan/canvas/selection';
import { copySelection, startPaste } from './clipboard-actions';
import { useClipboardStore } from './clipboard-store';

/**
 * "Kopiera" and "Klistra in" for a device selection's panel header; nothing for a selection with
 * no copyable device. Paste shows once something is copied.
 */
export function ClipboardButtons({
  floorId,
  items,
}: {
  floorId: Id;
  items: readonly SelectionItem[];
}) {
  const { t } = useTranslation();
  const floor = useModelStore((s) => s.model?.floors[floorId]);
  const hasClipboard = useClipboardStore((s) => s.clipboard !== null);
  const copyable =
    !!floor && selectionDevices(floor, items).some((d) => d.placement.kind !== 'container');
  if (!copyable) return null;
  return (
    <>
      <IconButton
        aria-label={t('bulk.clipboard.copy')}
        title={t('bulk.clipboard.copy')}
        onClick={() => {
          copySelection(floorId);
        }}
      >
        <Copy />
      </IconButton>
      {hasClipboard && (
        <IconButton
          aria-label={t('bulk.clipboard.paste')}
          title={t('bulk.clipboard.paste')}
          onClick={startPaste}
        >
          <ClipboardPaste />
        </IconButton>
      )}
    </>
  );
}
