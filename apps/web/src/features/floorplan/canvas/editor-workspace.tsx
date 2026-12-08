import type { Id } from '@el-karta/core';
import type Konva from 'konva';
import { lazy, Suspense, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useCanvasColors } from '@/ui/theme/tokens';
import { useIsDesktop } from '@/ui/use-media-query';
import { cn } from '@/ui/utils';
import { editorStore } from '../editor-store';
import { useViewMode } from '../view-mode';
import { BottomToolbar } from './bottom-toolbar';
import { zoomToFit } from './commands';
import { resolveExtensions, type CanvasContext, type EditorExtension } from './extension';
import { FloorCanvas } from './floor-canvas';
import { itemAt } from './hit';
import { SidePanel } from './side-panel';
import { toolbarLayout, toolMemory } from './tool-groups';
import { CanvasActions, Toolbar } from './toolbar';
import { useEditorKeyboard } from './use-editor-keyboard';

const View3d = lazy(async () => ({ default: (await import('@/features/view3d/view-3d')).View3d }));

/**
 * Toolbar, canvas, floating buttons and side panel for one floor, built from the registered
 * extensions. The view mode shows the 2D canvas, the 3D view, or both side by side from `md` up.
 * Phones get the toolbar under the canvas and the panels in a bottom sheet (ADR 0012).
 */
export function EditorWorkspace({
  floorId,
  extensions,
  onOpenFloor,
}: {
  floorId: Id;
  extensions: readonly EditorExtension[];
  /** Opens another floor in the editor, as the floor switcher does. */
  onOpenFloor: (floorId: Id) => void;
}) {
  const { t } = useTranslation();
  const [mode] = useViewMode();
  const desktop = useIsDesktop();
  const canvasBackground = useCanvasColors().canvas.background;
  const registry = useMemo(() => resolveExtensions(extensions), [extensions]);
  const layout = useMemo(() => toolbarLayout(registry), [registry]);
  const stageRef = useRef<Konva.Stage>(null);
  // A ref, so a new `onOpenFloor` (the page's search parameters changed) does not make a new
  // context, which would deactivate the tool.
  const openFloorRef = useRef(onOpenFloor);
  useEffect(() => {
    openFloorRef.current = onOpenFloor;
  }, [onOpenFloor]);
  const ctx = useMemo<CanvasContext>(
    () => ({
      floorId,
      itemAt: (screen, kind = 'mouse') =>
        stageRef.current ? itemAt(stageRef.current, screen, kind) : null,
      pxToWorld: (px) => px / editorStore.getState().viewport.scale,
      zoomToFit: () => {
        zoomToFit(floorId, registry);
      },
      openFloor: (id, selection) => {
        editorStore.getState().openFloor(id, selection);
        openFloorRef.current(id);
      },
    }),
    [floorId, registry],
  );

  useEffect(() => {
    registry.tool(editorStore.getState().tool).onDeactivate?.(ctx);
    editorStore.getState().openFloor(floorId);
  }, [floorId, registry, ctx]);
  useEditorKeyboard(ctx, registry);
  useEffect(
    () =>
      editorStore.subscribe((s, prev) => {
        if (s.tool !== prev.tool) toolMemory.getState().remember(registry.tool(s.tool));
      }),
    [registry],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {desktop && <Toolbar ctx={ctx} registry={registry} layout={layout} />}
      <div className="relative flex min-h-0 flex-1">
        {mode !== '3d' && (
          // Split shows only 3D on phones, which have no room for both.
          <div
            className={cn(
              'relative min-h-0 min-w-0 flex-1 overflow-hidden',
              mode === 'split' && 'hidden md:block',
            )}
            style={{ background: canvasBackground }}
          >
            <FloorCanvas ctx={ctx} registry={registry} stageRef={stageRef} />
            {registry.floats.length > 0 && (
              <div
                data-testid="canvas-floats"
                className="pointer-events-none absolute top-14 left-2 z-10 flex max-w-[45%] flex-wrap gap-2 *:pointer-events-auto"
              >
                {registry.floats.map(({ id, Component }) => (
                  <Component key={id} ctx={ctx} />
                ))}
              </div>
            )}
          </div>
        )}
        {mode !== '2d' && (
          <div
            className={cn(
              'relative min-h-0 min-w-0 flex-1 overflow-hidden',
              mode === 'split' && 'md:border-l',
            )}
          >
            <Suspense
              fallback={<p className="p-4 text-sm text-muted-foreground">{t('view3d.loading')}</p>}
            >
              <View3d floorId={floorId} onOpenFloor={onOpenFloor} />
            </Suspense>
          </div>
        )}
        <CanvasActions
          ctx={ctx}
          desktop={desktop}
          canvas2d={mode === '2d' || (mode === 'split' && desktop)}
        />
        <SidePanel ctx={ctx} registry={registry} desktop={desktop} />
      </div>
      {!desktop && <BottomToolbar ctx={ctx} registry={registry} layout={layout} />}
    </div>
  );
}
