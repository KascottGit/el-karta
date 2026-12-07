import { useEffect } from 'react';
import { Group, Image, Rect } from 'react-konva';
import { useStore } from 'zustand';
import { useCanvasColors } from '@/ui/theme/tokens';
import { editorStore } from '../editor-store';
import type { CanvasContext } from '../canvas/extension';
import { backgroundUi } from './background-store';
import { planDrawing, usePlanDimOpacity } from './dimming-store';
import { useBackgroundImage } from './images';
import { useShownBackground } from './use-placement';

/**
 * The floor's plan image, one Konva image node transformed into the plan. Panning and zooming move
 * the stage, so this re-renders only when the placement, the image, the opacity or the dimming
 * changes. In dark mode a dark rectangle over the image dims it (`planDrawing`); a brightness
 * filter would need the whole image cached as pixels.
 */
export function BackgroundLayer({ ctx }: { ctx: CanvasContext }) {
  const { background, placement } = useShownBackground(ctx.floorId);
  const image = useBackgroundImage(background?.attachmentId);
  const opacity = useStore(backgroundUi, (s) => s.opacity);
  const drawing = planDrawing(opacity, usePlanDimOpacity());
  const dimColor = useCanvasColors().background.dim;
  const ready = image?.status === 'ready';

  // The first fit may have happened before the image arrived; fit again unless the view was moved.
  useEffect(() => {
    if (ready && editorStore.getState().fitted) ctx.zoomToFit();
  }, [ready, ctx]);

  if (!placement || image?.status !== 'ready') return null;
  return (
    <Group
      x={placement.offset.x}
      y={placement.offset.y}
      rotation={placement.rotation}
      scaleX={placement.metresPerPixel}
      scaleY={placement.metresPerPixel}
      listening={false}
    >
      <Image image={image.image} opacity={drawing.imageOpacity} perfectDrawEnabled={false} />
      {drawing.dimOpacity > 0 && (
        <Rect
          name="plan-dim"
          width={image.size.width}
          height={image.size.height}
          fill={dimColor}
          opacity={drawing.dimOpacity}
          globalCompositeOperation={drawing.dimComposite}
          perfectDrawEnabled={false}
        />
      )}
    </Group>
  );
}
