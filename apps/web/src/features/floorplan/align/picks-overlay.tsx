import { Group, Line } from 'react-konva';
import { useCanvasColors } from '@/ui/theme/tokens';
import { useEditorStore } from '../editor-store';
import type { CanvasContext } from '../canvas/extension';
import { handle } from '../canvas/hit';
import { HandleGlyph } from '../canvas/handle-shapes';
import { ScreenLabel } from '../canvas/screen-label';
import { areaDot } from '../areas/midpoint';
import { SnapMarker } from '../snapping/snap-marker';
import { pickIsOnUnderlay, useAlign, type AlignPicks } from './align-store';
import { pickLabel } from './picking';
import { alignPickHandle, ALIGN_TOOL } from './tools';

const NO_PICKS: AlignPicks = [];
const LABEL_OFFSET_PX = -24;

/** The numbered pick markers, a line between each pair, and where the next pick snaps. */
export function PicksOverlay({ ctx }: { ctx: CanvasContext }) {
  const c = useCanvasColors();
  const active = useEditorStore((s) => s.tool === ALIGN_TOOL);
  const scale = useEditorStore((s) => s.viewport.scale);
  const picks = useAlign((s) => (s.floorId === ctx.floorId ? s.picks : NO_PICKS));
  const snap = useAlign((s) => (s.floorId === ctx.floorId ? s.snap : null));
  if (!active) return null;
  const pairs = [picks.slice(0, 2), picks.slice(2, 4)].filter((pair) => pair.length === 2);
  return (
    <Group>
      {pairs.map((pair, i) => (
        <Line
          key={`pair${i}`}
          points={pair.flatMap((p) => [p.x, p.y])}
          stroke={c.align.reference}
          strokeWidth={2}
          strokeScaleEnabled={false}
          dash={[6, 4]}
          listening={false}
        />
      ))}
      {picks.map((p, index) => (
        <Group key={index} name="align-pick">
          <HandleGlyph spot={areaDot(p)} colors={c} hit={handle(alignPickHandle, { index })} />
          <ScreenLabel
            text={pickLabel(index)}
            at={p}
            maxWidth={0}
            minWidthPx={40}
            offsetYPx={LABEL_OFFSET_PX}
            fontSize={13}
            fill={c.canvas.background}
            background={pickIsOnUnderlay(index) ? c.align.reference : c.align.floor}
          />
        </Group>
      ))}
      {snap && <SnapMarker snap={snap} scale={scale} />}
    </Group>
  );
}
