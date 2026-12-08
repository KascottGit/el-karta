import { Layers } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { modelStore, useModelStore } from '@/model/store';
import { Button } from '@/ui/button';
import { PanelSection } from '@/ui/panel-section';
import type { CanvasContext } from '../canvas/extension';
import { DecimalField } from '../fields/decimal-field';
import { formatDecimal } from '../fields/numbers';
import { SelectField } from '../fields/select-field';
import { joinSummary, metresText } from '../fields/summary';
import {
  alignmentFrom,
  nextPick,
  pickIsOnUnderlay,
  referenceCandidates,
  updateAlign,
  useAlign,
  type AlignPicks,
} from './align-store';
import { alignEdit, alignmentChange } from './apply';
import { clearPicks } from './tools';
import { useReference } from './use-reference';

const NO_PICKS: AlignPicks = [];

/** The align tool's panel: reference floor, elevation, the next pick, and the result to apply. */
export function AlignPanel({ ctx }: { ctx: CanvasContext }) {
  const { t } = useTranslation();
  const { floorId } = ctx;
  const floor = useModelStore((s) => s.model?.floors[floorId]);
  const model = useModelStore((s) => s.model);
  const candidates = useMemo(
    () => (model ? referenceCandidates(model, floorId) : []),
    [model, floorId],
  );
  const referenceId = useReference(floorId);
  const reference = referenceId ? model?.floors[referenceId] : undefined;
  const picks = useAlign((s) => (s.floorId === floorId ? s.picks : NO_PICKS));
  const pendingElevation = useAlign((s) => (s.floorId === floorId ? s.elevation : null));
  const [applied, setApplied] = useState<string | null>(null);

  const alignment = floor ? alignmentFrom(floor.data.placement, picks) : null;
  const change = floor && alignment ? alignmentChange(floor.data, picks, alignment) : null;
  const elevation = pendingElevation ?? floor?.data.elevation;

  const apply = (rescale: boolean) => {
    if (!floor || !referenceId) return;
    const edit = alignEdit(floorId, floor.data, picks, { rescale, elevation: pendingElevation });
    if (!edit) return;
    modelStore.getState().apply(edit);
    updateAlign(floorId, { picks: [], elevation: null, snap: null });
    setApplied(floorId);
  };

  const summary = joinSummary([
    reference && t('align.against', { name: reference.name }),
    change && t('align.angleValue', { value: formatDecimal(change.rotation, 1) }),
    change && metresText(t, change.shift),
  ]);

  const step = nextPick(picks);
  const body = !reference ? (
    <p className="text-sm">{t('align.noReference')}</p>
  ) : (
    <>
      <SelectField
        label={t('align.reference')}
        value={reference.id}
        options={candidates.map((f) => ({ value: f.id, label: f.name }))}
        onChange={(id) => {
          updateAlign(floorId, { referenceFloorId: id, picks: [], snap: null });
        }}
      />
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <DecimalField
            label={t('align.elevation')}
            value={elevation}
            digits={2}
            signed
            unit={t('fields.metres')}
            onCommit={(value) => {
              updateAlign(floorId, {
                elevation: value === floor?.data.elevation ? null : value,
              });
            }}
          />
        </div>
        <Button
          className="h-11"
          variant="outline"
          onClick={() => {
            const top = reference.data.elevation + reference.data.height;
            updateAlign(floorId, { elevation: top === floor?.data.elevation ? null : top });
          }}
        >
          {t('align.elevationFromReference')}
        </Button>
      </div>
      {applied === floorId && picks.length === 0 && (
        <p role="status" className="text-sm font-medium">
          {t('align.applied')}
        </p>
      )}
      {step < 4 ? (
        <p className="text-sm">
          {t(pickIsOnUnderlay(step) ? 'align.pickThere' : 'align.pickHere', {
            n: Math.floor(step / 2) + 1,
          })}
        </p>
      ) : !alignment || !change ? (
        <p className="text-sm text-destructive">{t('align.tooClose')}</p>
      ) : (
        <div className="flex flex-col gap-1 text-sm tabular-nums">
          <p>
            {t('align.result', {
              angle: t('align.angleValue', { value: formatDecimal(change.rotation, 1) }),
              shift: metresText(t, change.shift),
            })}
          </p>
          <p>
            {t('align.distances', {
              here: metresText(t, change.here),
              there: metresText(t, change.there),
            })}
          </p>
          {alignment.scaleMismatch && (
            <p className="font-medium text-warning">
              {t('align.scaleMismatch', {
                percent: `${formatDecimal(Math.abs(alignment.scaleRatio - 1) * 100, 1)} %`,
              })}
            </p>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {alignment && alignment.scaleMismatch && (
          <>
            <Button
              className="h-11"
              onClick={() => {
                apply(true);
              }}
            >
              {t('align.rescale')}
            </Button>
            <Button
              className="h-11"
              variant="outline"
              onClick={() => {
                apply(false);
              }}
            >
              {t('align.alignAnyway')}
            </Button>
          </>
        )}
        {alignment && !alignment.scaleMismatch && (
          <Button
            className="h-11"
            onClick={() => {
              apply(false);
            }}
          >
            {t('align.apply')}
          </Button>
        )}
        {picks.length > 0 && (
          <Button
            className="h-11"
            variant="outline"
            onClick={() => {
              clearPicks(ctx);
            }}
          >
            {t('align.restart')}
          </Button>
        )}
      </div>
    </>
  );

  return (
    <PanelSection
      icon={Layers}
      title={t('align.title')}
      summary={summary}
      hint={reference ? { id: 'align.pick', text: t('align.hint') } : undefined}
    >
      {body}
    </PanelSection>
  );
}
