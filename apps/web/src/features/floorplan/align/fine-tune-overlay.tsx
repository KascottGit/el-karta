import { add, scale as scaled, type FloorData, type Pt, type Snap } from '@el-karta/core';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Group, Line } from 'react-konva';
import { useModelStore } from '@/model/store';
import { HANDLE_GLYPH, HANDLE_SIZE } from '@/ui/theme/handles';
import { useCanvasColors } from '@/ui/theme/tokens';
import { useEditorStore } from '../editor-store';
import type { CanvasContext } from '../canvas/extension';
import { handle } from '../canvas/hit';
import { HandleGlyph, HandleLabel } from '../canvas/handle-shapes';
import { formatDecimal } from '../fields/numbers';
import { centimetresText } from '../fields/summary';
import { SnapMarker } from '../snapping/snap-marker';
import { snapLabelKey, snapLabelKind } from '../snapping/snap-label';
import { useAlign, type FineTune } from './align-store';
import { fineTuneSpots } from './fine-tune';
import { alignFineTuneHandle, underlayCentre, type FineTuneKind } from './fine-tune-handles';
import { ALIGN_TOOL } from './tools';
import { useReference } from './use-reference';

const flat = (points: readonly Pt[]) => points.flatMap((p) => [p.x, p.y]);

/** The underlay's move and rotate handles while no pick is in progress, with the drag's label. */
export function FineTuneOverlay({ ctx }: { ctx: CanvasContext }) {
  const active = useEditorStore((s) => s.tool === ALIGN_TOOL);
  const noPicks = useAlign((s) => s.floorId !== ctx.floorId || s.picks.length === 0);
  const fineTune = useAlign((s) => (s.floorId === ctx.floorId ? s.fineTune : null));
  const referenceId = useReference(ctx.floorId);
  const floor = useModelStore((s) => s.model?.floors[ctx.floorId]?.data);
  const reference = useModelStore((s) =>
    referenceId ? s.model?.floors[referenceId]?.data : undefined,
  );
  if (!active || !noPicks || !floor || !reference) return null;
  return <Handles floor={floor} reference={reference} fineTune={fineTune} />;
}

function Handles({
  floor,
  reference,
  fineTune,
}: {
  floor: FloorData;
  reference: FloorData;
  fineTune: FineTune | null;
}) {
  const { t } = useTranslation();
  const c = useCanvasColors();
  const scale = useEditorStore((s) => s.viewport.scale);
  const placed = useMemo(
    () => underlayCentre(floor, reference, fineTune?.placement),
    [floor, reference, fineTune?.placement],
  );
  if (!placed) return null;
  const px = (n: number) => n / scale;
  const spots = fineTuneSpots(placed.centre, placed.rotation, px);
  const stateOf = (kind: FineTuneKind) =>
    fineTune ? (fineTune.kind === kind ? 'pressed' : 'faded') : 'idle';
  const snapText = (snap: Snap | null) => {
    const kind = snapLabelKind(snap);
    return kind && t(snapLabelKey(kind));
  };
  const hit = (kind: FineTuneKind) =>
    fineTune ? undefined : handle(alignFineTuneHandle, { kind });

  return (
    <Group name="align-fine-tune">
      <Line
        points={flat([placed.centre, spots.rotate.at])}
        stroke={c.selection.stroke}
        strokeWidth={1.5}
        strokeScaleEnabled={false}
        opacity={stateOf('rotate') === 'faded' ? HANDLE_SIZE.fadedOpacity : 1}
        listening={false}
      />
      <HandleGlyph spot={spots.move} colors={c} state={stateOf('move')} hit={hit('move')} />
      <HandleGlyph spot={spots.rotate} colors={c} state={stateOf('rotate')} hit={hit('rotate')} />
      {fineTune?.kind === 'move' && (
        <>
          {fineTune.snap && <SnapMarker snap={fineTune.snap} scale={scale} />}
          <HandleLabel
            at={add(placed.centre, scaled(spots.move.dir, px(HANDLE_GLYPH.arrow.length / 2)))}
            dir={spots.move.dir}
            text={centimetresText(t, fineTune.shift)}
            snap={snapText(fineTune.snap)}
            colors={c}
          />
        </>
      )}
      {fineTune?.kind === 'rotate' && (
        <>
          {fineTune.parallel?.map((segment, i) => (
            <Line
              key={i}
              points={flat(segment)}
              stroke={c.snap}
              strokeWidth={3}
              strokeScaleEnabled={false}
              listening={false}
            />
          ))}
          <HandleLabel
            at={add(spots.rotate.at, scaled(spots.rotate.dir, px(HANDLE_GLYPH.dot.width / 2)))}
            dir={spots.rotate.dir}
            text={t('align.angleValue', { value: formatDecimal(fineTune.angle, 1) })}
            snap={fineTune.parallel ? t('align.parallel') : null}
            colors={c}
          />
        </>
      )}
    </Group>
  );
}
