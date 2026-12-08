import { Label, Tag, Text } from 'react-konva';
import { useCanvasColors } from '@/ui/theme/tokens';
import { useEditorStore } from '../editor-store';
import { canvasFont } from './theme';

const NOTICE_MARGIN_PX = 12;
const NOTICE_MAX_WIDTH_PX = 420;

/**
 * Why the last tap or action did nothing, as a banner across the top of the canvas (on a layer in
 * `overlays`). It is laid out in screen pixels and wraps to the canvas width, so it fits a phone,
 * and it never moves anything around the canvas (ADR 0012).
 */
export function CanvasNotice({ text }: { text: string | null }) {
  const c = useCanvasColors();
  const viewport = useEditorStore((s) => (text ? s.viewport : null));
  const canvasWidth = useEditorStore((s) => s.size.width);
  if (!text || !viewport) return null;
  const width = Math.min(canvasWidth - 2 * NOTICE_MARGIN_PX, NOTICE_MAX_WIDTH_PX);
  if (width <= 0) return null;
  const left = (canvasWidth - width) / 2;
  return (
    <Label
      x={(left - viewport.x) / viewport.scale}
      y={(NOTICE_MARGIN_PX - viewport.y) / viewport.scale}
      scaleX={1 / viewport.scale}
      scaleY={1 / viewport.scale}
      listening={false}
    >
      <Tag
        fill={c.canvas.noticeBackground}
        stroke={c.issue.error}
        strokeWidth={1}
        cornerRadius={6}
      />
      <Text
        text={text}
        width={width}
        padding={8}
        wrap="word"
        fontSize={13}
        fontFamily={canvasFont}
        fill={c.issue.error}
      />
    </Label>
  );
}
