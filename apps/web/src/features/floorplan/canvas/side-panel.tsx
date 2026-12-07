import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BottomSheet } from '@/ui/sheet';
import type { SheetSnap } from '@/ui/sheet-snap';
import { useEditorStore } from '../editor-store';
import type { CanvasContext, ResolvedExtensions } from './extension';
import { useCanvasState } from './use-canvas-state';

/**
 * The registered panels whose `visible` holds, always over the canvas so it never resizes when
 * they open (ADR 0012): a floating card at the top right from `md` up, the bottom sheet on phones.
 * The sheet opens at peek when the selection or the set of panels changes, and is gone while no
 * panel shows.
 */
export function SidePanel({
  ctx,
  registry,
  desktop,
}: {
  ctx: CanvasContext;
  registry: ResolvedExtensions;
  desktop: boolean;
}) {
  const { t } = useTranslation();
  const visibleIds = useCanvasState((editor, model) =>
    registry.panels
      .filter((p) => p.visible(editor, model))
      .map((p) => p.id)
      .join(' '),
  );
  const selected = useEditorStore((s) =>
    s.selection.map((i) => `${i.collection}:${i.id}`).join(' '),
  );
  // What the sheet shows; it opens at peek again only when that changes.
  const opened = visibleIds ? `${visibleIds}|${selected}` : null;
  const [sheet, setSheet] = useState<{ opened: string | null; snap: SheetSnap }>({
    opened,
    snap: 'peek',
  });
  if (sheet.opened !== opened) setSheet({ opened, snap: 'peek' });
  const content = useRef<HTMLDivElement>(null);
  // At peek only the first panel's header shows, so new contents start scrolled to the top.
  useLayoutEffect(() => {
    content.current?.parentElement?.scrollTo({ top: 0 });
  }, [opened]);

  if (!visibleIds) return null;
  const visible = new Set(visibleIds.split(' '));
  const panels = registry.panels
    .filter((p) => visible.has(p.id))
    .map(({ id, Component }) => <Component key={id} ctx={ctx} />);

  if (desktop) {
    return (
      <aside
        aria-label={t('canvas.sidePanel')}
        className="absolute top-2 right-2 z-10 flex max-h-[calc(100%-1rem)] w-80 flex-col gap-4 overflow-y-auto overscroll-contain rounded-xl border bg-background/95 p-4 shadow-lg"
      >
        {panels}
      </aside>
    );
  }
  return (
    <BottomSheet
      label={t('canvas.sidePanel')}
      snap={sheet.snap}
      onSnapChange={(snap) => {
        setSheet((s) => ({ ...s, snap }));
      }}
      className="z-20"
    >
      <div ref={content} className="flex flex-col gap-4">
        {panels}
      </div>
    </BottomSheet>
  );
}
