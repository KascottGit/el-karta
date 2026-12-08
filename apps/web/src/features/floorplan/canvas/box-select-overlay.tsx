import { Rect } from 'react-konva';
import { useCanvasColors } from '@/ui/theme/tokens';
import { useEditorStore } from '../editor-store';
import { boxBetween, boxMode } from './box-select';
import { useDraggedBox } from './box-select-store';

const DASH_PX = [6, 4];

/** The select tool's box; dashed while it picks what it touches (drawn right to left). */
export function BoxSelectOverlay() {
  const box = useDraggedBox();
  const scale = useEditorStore((s) => s.viewport.scale);
  const c = useCanvasColors();
  if (!box) return null;
  const r = boxBetween(box.start, box.end);
  const touching = boxMode(box.start, box.end) === 'touching';
  return (
    <Rect
      name="selection-box"
      x={r.minX}
      y={r.minY}
      width={r.maxX - r.minX}
      height={r.maxY - r.minY}
      fill={c.selection.box}
      stroke={c.selection.stroke}
      strokeWidth={1}
      strokeScaleEnabled={false}
      dash={touching ? DASH_PX.map((d) => d / scale) : []}
      listening={false}
    />
  );
}
