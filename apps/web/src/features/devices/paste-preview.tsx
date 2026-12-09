import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useModelStore } from '@/model/store';
import { CanvasNotice } from '@/features/floorplan/canvas/canvas-notice';
import type { CanvasContext } from '@/features/floorplan/canvas/extension';
import { screenToWorld } from '@/features/floorplan/canvas/viewport';
import { useEditorStore } from '@/features/floorplan/editor-store';
import { clipboardOriginals, PASTE_TOOL, pasteReach, planPaste } from './clipboard-actions';
import { useClipboardStore } from './clipboard-store';
import { CopyGhosts } from './copy-ghosts';

/** The copies the paste tool would place, faded, at the mouse or the view centre. */
function PasteGhosts({ ctx }: { ctx: CanvasContext }) {
  const data = useModelStore((s) => s.model?.floors[ctx.floorId]?.data);
  const clipboard = useClipboardStore((s) => s.clipboard);
  const ghostAt = useClipboardStore((s) => s.ghostAt);
  const viewport = useEditorStore((s) => (s.size.width > 0 ? s.viewport : null));
  const size = useEditorStore((s) => s.size);
  const devices = useMemo(() => {
    const from = clipboard && data ? clipboardOriginals() : null;
    if (!from || !data || !viewport) return [];
    const at = ghostAt ?? screenToWorld(viewport, { x: size.width / 2, y: size.height / 2 });
    let n = 0;
    const plan = planPaste(
      from.source,
      data,
      from.originals,
      at,
      pasteReach(ghostAt ? 'mouse' : 'touch', ctx),
      () => `paste-preview-${n++}`,
    );
    return plan.copies.map((c) => c.device);
  }, [clipboard, data, ghostAt, viewport, size, ctx]);
  if (!data || devices.length === 0) return null;
  return <CopyGhosts data={data} devices={devices} />;
}

/** The paste tool's ghost, and the notice that a paste skipped copies; both on `overlays`. */
export function ClipboardOverlay({ ctx }: { ctx: CanvasContext }) {
  const { t } = useTranslation();
  const pasting = useEditorStore((s) => s.tool === PASTE_TOOL);
  const notice = useClipboardStore((s) => s.notice);
  const selectionKey = useEditorStore((s) => s.selection.map((i) => i.id).join(','));
  const text =
    notice?.selectionKey === selectionKey
      ? notice.kind === 'gone'
        ? t('bulk.clipboard.gone')
        : t('bulk.clipboard.skipped', { count: notice.count })
      : null;
  return (
    <>
      {pasting && <PasteGhosts ctx={ctx} />}
      <CanvasNotice text={text} />
    </>
  );
}
