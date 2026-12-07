import { wallLength, type Wall } from '@el-karta/core';
import {
  BrickWall,
  MoveHorizontal,
  RulerDimensionLine,
  Spline,
  type LucideIcon,
} from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { modelStore, useModelStore } from '@/model/store';
import { Button } from '@/ui/button';
import { PanelSection } from '@/ui/panel-section';
import { WALL_HANDLE_MODES, type WallHandleMode } from '@/ui/theme/handles';
import { SegmentedControl, SegmentedItem } from '@/ui/toggle-group';
import { useIsDesktop } from '@/ui/use-media-query';
import { useEditorStore } from '../editor-store';
import type { CanvasContext } from '../canvas/extension';
import { CheckboxField } from '../fields/checkbox-field';
import { DecimalField } from '../fields/decimal-field';
import { FieldGrid } from '../fields/field';
import { formatDecimal, positive, sharedValue } from '../fields/numbers';
import { SelectionActions } from '../fields/panel-actions';
import { centimetresText } from '../fields/summary';
import { hasJoinedEnd, MIN_WALL_LENGTH, putWalls, setLength } from './corner';
import { IssueList } from '../validation/issue-list';
import { summarizeIssues } from '../validation/issue-summary';
import { wallIssues } from './wall-issues';
import { wallSummary } from './wall-summary';
import { WALL_THICKNESS, useWallsStore, wallsStore } from './walls-store';
import { SnappingToggle } from '../snapping/snapping-toggle';

const DIGITS = 3;

/** Settings for new walls while the wall tool is active. */
export function WallToolPanel() {
  const { t } = useTranslation();
  const thickness = useWallsStore((s) => s.thickness);
  const presets = [
    { label: t('walls.interior'), value: WALL_THICKNESS.interior },
    { label: t('walls.exterior'), value: WALL_THICKNESS.exterior },
  ];
  return (
    <PanelSection
      icon={BrickWall}
      title={t('walls.newWalls')}
      summary={centimetresText(t, thickness)}
      hint={{ id: 'walls.draw', text: t('walls.hint'), keys: t('walls.drawKeys') }}
    >
      <div className="grid grid-cols-2 gap-2">
        {presets.map(({ label, value }) => (
          <Button
            key={value}
            className="h-11"
            variant={thickness === value ? 'default' : 'outline'}
            aria-pressed={thickness === value}
            onClick={() => {
              wallsStore.setState({ thickness: value });
            }}
          >
            {t('walls.preset', { label, thickness: formatDecimal(value, 2) })}
          </Button>
        ))}
      </div>
      <DecimalField
        label={t('walls.thickness')}
        unit={t('fields.metres')}
        value={thickness}
        digits={DIGITS}
        accept={positive}
        onCommit={(value) => {
          wallsStore.setState({ thickness: value });
        }}
      />
      <SnappingToggle />
    </PanelSection>
  );
}

/** A walls-session switch kept in `wallsStore`, such as "Lossa hörn". */
function WallToggle({
  label,
  title,
  value,
}: {
  label: string;
  title: string;
  value: 'detach' | 'symmetric';
}) {
  const checked = useWallsStore((s) => s[value]);
  return (
    <CheckboxField
      label={label}
      title={title}
      checked={checked}
      onChange={(on) => {
        wallsStore.setState({ [value]: on });
      }}
    />
  );
}

const MODE_ICONS: Readonly<Record<WallHandleMode, LucideIcon>> = {
  move: MoveHorizontal,
  thickness: RulerDimensionLine,
  corners: Spline,
};

/**
 * Which handles the selected wall shows (decision 11): Flytta, Tjocklek or Hörn. `compact` is the
 * icon-only version for the header row, which is all a phone's sheet shows at `peek`.
 */
function HandleModeControl({ compact }: { compact: boolean }) {
  const { t } = useTranslation();
  const mode = useWallsStore((s) => s.mode);
  return (
    <SegmentedControl
      type="single"
      value={mode}
      aria-label={t('walls.handleMode.label')}
      className={compact ? 'mr-1 h-12' : 'grid h-12 w-full grid-cols-3'}
      onValueChange={(value) => {
        const next = WALL_HANDLE_MODES.find((m) => m === value);
        if (next) wallsStore.setState({ mode: next });
      }}
    >
      {WALL_HANDLE_MODES.map((m) => {
        const Icon = MODE_ICONS[m];
        const label = t(`walls.handleMode.${m}`);
        return compact ? (
          <SegmentedItem
            key={m}
            value={m}
            title={label}
            className="flex min-w-11 items-center justify-center px-0"
          >
            <Icon aria-hidden className="size-5" />
            <span className="sr-only">{label}</span>
          </SegmentedItem>
        ) : (
          <SegmentedItem key={m} value={m} className="flex items-center justify-center gap-1.5">
            <Icon aria-hidden className="size-4" />
            {label}
          </SegmentedItem>
        );
      })}
    </SegmentedControl>
  );
}

/** Length, thickness, height, validation issues, delete and deselect for the selected walls. */
export function WallPropsPanel({ ctx }: { ctx: CanvasContext }) {
  const { t } = useTranslation();
  const floor = useModelStore((s) => s.model?.floors[ctx.floorId]);
  const selection = useEditorStore((s) => s.selection);
  const walls = useMemo(
    () =>
      floor
        ? selection.flatMap((s) => (s.collection === 'walls' ? (floor.data.walls[s.id] ?? []) : []))
        : [],
    [floor, selection],
  );
  const issues = useMemo(
    () => (floor ? summarizeIssues(walls.flatMap((w) => wallIssues(floor).get(w.id) ?? [])) : []),
    [floor, walls],
  );
  const single = walls.length === 1 ? walls[0] : undefined;
  const desktop = useIsDesktop();
  if (!floor || walls.length === 0) return null;
  const thickness = sharedValue(walls.map((w) => w.thickness));
  const height = sharedValue(walls.map((w) => w.height));
  const joined = single !== undefined && hasJoinedEnd(floor.data.walls, single);

  const update = (change: (wall: Wall) => Wall) => {
    modelStore.getState().apply(putWalls(ctx.floorId, walls.map(change)));
  };

  return (
    <PanelSection
      icon={BrickWall}
      title={single ? t('walls.properties') : t('walls.selectedCount', { count: walls.length })}
      summary={wallSummary(t, walls, floor.data.height)}
      hint={joined ? { id: 'walls.detach', text: t('walls.detachHint') } : undefined}
      actions={
        <>
          {single && !desktop && <HandleModeControl compact />}
          <SelectionActions
            floorId={ctx.floorId}
            items={walls.map((w) => ({ collection: 'walls', id: w.id }))}
            deleteLabel={
              single ? t('walls.delete') : t('walls.deleteMany', { count: walls.length })
            }
          />
        </>
      }
    >
      {single && desktop && <HandleModeControl compact={false} />}
      <FieldGrid>
        {single && (
          <DecimalField
            label={t('walls.length')}
            unit={t('fields.metres')}
            value={wallLength(single)}
            digits={DIGITS}
            accept={(length) => length >= MIN_WALL_LENGTH}
            onCommit={(length) => {
              const moved = setLength(floor.data.walls, single.id, length);
              if (moved) modelStore.getState().apply(putWalls(ctx.floorId, moved));
            }}
          />
        )}
        <DecimalField
          label={t('walls.thickness')}
          unit={t('fields.metres')}
          value={thickness.value}
          mixed={thickness.mixed}
          digits={DIGITS}
          accept={positive}
          onCommit={(value) => {
            update((w) => ({ ...w, thickness: value }));
          }}
        />
        <DecimalField
          label={t('walls.height')}
          unit={t('fields.metres')}
          value={height.value}
          mixed={height.mixed}
          placeholder={t('fields.inherited', { value: formatDecimal(floor.data.height, DIGITS) })}
          digits={DIGITS}
          accept={positive}
          optional
          onCommit={(value) => {
            update((w) => {
              const next = { ...w };
              if (value === null) delete next.height;
              else next.height = value;
              return next;
            });
          }}
        />
      </FieldGrid>
      {single && (
        <WallToggle
          label={t('walls.symmetric')}
          title={t('walls.symmetricKeys')}
          value="symmetric"
        />
      )}
      {joined && (
        <WallToggle label={t('walls.detach')} title={t('walls.detachKeys')} value="detach" />
      )}
      <IssueList issues={issues} />
    </PanelSection>
  );
}
