import type { Id } from '@el-karta/core';
import { Canvas } from '@react-three/fiber';
import { useTranslation } from 'react-i18next';
import { ModePill } from '@/features/linked/mode-pill';
import { useCanvasColors } from '@/ui/theme/tokens';
import { CAMERA_FOV } from './camera';
import { View3dControls } from './view3d-controls';
import { Scene } from './scene';

/**
 * The 3D view of the editor's floor and the floors shown with it (ADR 0008), where walls and
 * openings can be moved and resized with gizmos (ADR 0009). Loaded lazily, so three.js is only
 * downloaded when someone opens it.
 */
export function View3d({
  floorId,
  onOpenFloor,
}: {
  floorId: Id;
  onOpenFloor: (floorId: Id) => void;
}) {
  const { t } = useTranslation();
  const background = useCanvasColors().scene.background;
  return (
    <div
      data-testid="view3d-canvas"
      className="absolute inset-0 touch-none overflow-hidden select-none"
      style={{ background }}
      onContextMenu={(e) => {
        e.preventDefault();
      }}
    >
      <Canvas
        frameloop="demand"
        dpr={[1, 2]}
        camera={{ fov: CAMERA_FOV, near: 0.1, far: 1000, position: [10, 20, 30] }}
        fallback={<p className="p-4 text-sm text-muted-foreground">{t('view3d.noWebgl')}</p>}
        aria-label={t('view3d.canvas')}
      >
        <Scene floorId={floorId} onOpenFloor={onOpenFloor} />
      </Canvas>
      <View3dControls floorId={floorId} />
      {/* Where the 2D view's floats sit, so the pill does not jump when the view mode changes. */}
      <div className="pointer-events-none absolute top-14 left-2 z-10 flex gap-2 *:pointer-events-auto">
        <ModePill />
      </div>
    </div>
  );
}
