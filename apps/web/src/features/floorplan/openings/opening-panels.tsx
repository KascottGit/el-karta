import { combine, putSpaceItem, type Opening, type OpeningKind } from '@el-karta/core';
import { DoorOpen, FlipHorizontal2, FlipVertical2, type LucideIcon } from 'lucide-react';
import { useId, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { modelStore, useModelStore } from '@/model/store';
import { Button } from '@/ui/button';
import { PanelSection } from '@/ui/panel-section';
import { useEditorStore } from '../editor-store';
import type { CanvasContext } from '../canvas/extension';
import { DecimalField } from '../fields/decimal-field';
import { FieldGrid } from '../fields/field';
import { positive, sharedValue } from '../fields/numbers';
import { SelectionActions } from '../fields/panel-actions';
import { IssueList } from '../validation/issue-list';
import { summarizeIssues } from '../validation/issue-summary';
import { openingIssues } from './opening-issues';
import { openingSummary } from './opening-summary';
import { isOpeningTool, OPENING_TOOLS } from './opening-tools';
import { useOpeningsStore } from './openings-store';
import { OPENING_KINDS } from '@el-karta/core';
import { flipHinge, flipSwing, resizeOpenings, withKind } from './placement';

const DIGITS = 3;

/** The icon of a kind's tool, for the panel header. */
const kindIcon = (kind: OpeningKind | undefined): LucideIcon =>
  OPENING_TOOLS.find((tool) => tool.id === kind)?.icon ?? DoorOpen;

/** How to place an opening, and why the last tap placed nothing, while an opening tool is active. */
export function OpeningToolPanel() {
  const { t } = useTranslation();
  const tool = useEditorStore((s) => s.tool);
  const notice = useOpeningsStore((s) => s.notice);
  if (!isOpeningTool(tool)) return null;
  return (
    <PanelSection
      icon={kindIcon(tool)}
      title={t(`openings.new.${tool}`)}
      hint={{ id: 'openings.place', text: t('openings.hint') }}
    >
      <p role="status" className="text-sm text-destructive empty:hidden">
        {notice && t(notice)}
      </p>
    </PanelSection>
  );
}

/** Kind, size, door hinge and swing, validation issues, delete and deselect for the selected openings. */
export function OpeningPropsPanel({ ctx }: { ctx: CanvasContext }) {
  const { t } = useTranslation();
  const floor = useModelStore((s) => s.model?.floors[ctx.floorId]);
  const selection = useEditorStore((s) => s.selection);
  const kindId = useId();
  const openings = useMemo(
    () =>
      floor
        ? selection.flatMap((s) =>
            s.collection === 'openings' ? (floor.data.openings[s.id] ?? []) : [],
          )
        : [],
    [floor, selection],
  );
  const issues = useMemo(
    () =>
      floor ? summarizeIssues(openings.flatMap((o) => openingIssues(floor).get(o.id) ?? [])) : [],
    [floor, openings],
  );
  const single = openings.length === 1 ? openings[0] : undefined;
  if (!floor || openings.length === 0) return null;
  const kind = sharedValue(openings.map((o) => o.kind));
  const width = sharedValue(openings.map((o) => o.width));
  const height = sharedValue(openings.map((o) => o.height));
  const sill = sharedValue(openings.map((o) => o.sill));
  const title = single
    ? t(`openings.kinds.${single.kind}`)
    : t('openings.selectedCount', { count: openings.length });

  const put = (changed: readonly Opening[]) => {
    modelStore
      .getState()
      .apply(combine(...changed.map((o) => putSpaceItem(ctx.floorId, 'openings', o))));
  };
  const update = (change: (opening: Opening) => Opening) => {
    put(openings.map(change));
  };

  return (
    <PanelSection
      icon={kindIcon(kind.value)}
      title={title}
      summary={openingSummary(t, openings)}
      actions={
        <SelectionActions
          floorId={ctx.floorId}
          items={openings.map((o) => ({ collection: 'openings', id: o.id }))}
          deleteLabel={
            single ? t('openings.delete') : t('openings.deleteMany', { count: openings.length })
          }
        />
      }
    >
      <div className="grid gap-1.5" role="group" aria-labelledby={kindId}>
        <span id={kindId} className="text-sm leading-tight font-medium">
          {t('openings.kind')}
        </span>
        <div className="grid grid-cols-3 gap-2">
          {OPENING_KINDS.map((k) => (
            <Button
              key={k}
              className="h-11"
              variant={kind.value === k ? 'default' : 'outline'}
              aria-pressed={kind.value === k}
              onClick={() => {
                update((o) => withKind(o, k));
              }}
            >
              {t(`openings.kinds.${k}`)}
            </Button>
          ))}
        </div>
      </div>
      <FieldGrid>
        <DecimalField
          label={t('openings.width')}
          unit={t('fields.metres')}
          value={width.value}
          mixed={width.mixed}
          digits={DIGITS}
          accept={(value) => value > 0 && resizeOpenings(floor.data, openings, value) !== null}
          onCommit={(value) => {
            const resized = resizeOpenings(floor.data, openings, value);
            if (resized) put(resized);
          }}
        />
        <DecimalField
          label={t('openings.height')}
          unit={t('fields.metres')}
          value={height.value}
          mixed={height.mixed}
          digits={DIGITS}
          accept={positive}
          onCommit={(value) => {
            update((o) => ({ ...o, height: value }));
          }}
        />
        {openings.every((o) => o.kind === 'window') && (
          <DecimalField
            label={t('openings.sill')}
            unit={t('fields.metres')}
            value={sill.value}
            mixed={sill.mixed}
            digits={DIGITS}
            accept={(value) => value >= 0}
            onCommit={(value) => {
              update((o) => ({ ...o, sill: value }));
            }}
          />
        )}
      </FieldGrid>
      {openings.every((o) => o.kind === 'door') && (
        <div className="grid grid-cols-2 gap-2">
          <Button
            className="h-11 min-w-0 px-2 whitespace-normal"
            variant="outline"
            onClick={() => {
              update(flipHinge);
            }}
          >
            <FlipHorizontal2 aria-hidden />
            {t('openings.flipHinge')}
          </Button>
          <Button
            className="h-11 min-w-0 px-2 whitespace-normal"
            variant="outline"
            onClick={() => {
              update(flipSwing);
            }}
          >
            <FlipVertical2 aria-hidden />
            {t('openings.flipSwing')}
          </Button>
        </div>
      )}
      <IssueList issues={issues} />
    </PanelSection>
  );
}
