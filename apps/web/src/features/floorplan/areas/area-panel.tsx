import { RoomType, signedArea, type Room, type Zone } from '@el-karta/core';
import { Pentagon, SquareDashed, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useModelStore } from '@/model/store';
import { PanelSection } from '@/ui/panel-section';
import type { CanvasContext } from '../canvas/extension';
import { useCanvasState } from '../canvas/use-canvas-state';
import { DecimalField } from '../fields/decimal-field';
import { FieldGrid } from '../fields/field';
import { formatDecimal, positive } from '../fields/numbers';
import { SelectionActions } from '../fields/panel-actions';
import { SelectField } from '../fields/select-field';
import { areaText, joinSummary } from '../fields/summary';
import { TextField } from '../fields/text-field';
import { SnappingToggle } from '../snapping/snapping-toggle';
import { IssueList } from '../validation/issue-list';
import { updateArea, withCeilingHeight, type AreaCollection } from './area-edits';
import { areaIssues } from './area-issues';
import { selectedArea } from './selected-area';

export function RoomPanel({ ctx }: { ctx: CanvasContext }) {
  const { t } = useTranslation();
  const room = useCanvasState((editor, model) => selectedArea(editor, model, 'rooms'));
  const floorHeight = useModelStore((s) => s.model?.floors[ctx.floorId]?.data.height);
  if (!room) return null;
  const update = (change: (room: Room) => Room) => {
    updateArea<Room>(ctx.floorId, 'rooms', room.id, change);
  };
  return (
    <AreaFields
      ctx={ctx}
      collection="rooms"
      area={room}
      icon={Pentagon}
      title={t('areas.room')}
      kind={t(`areas.roomType.${room.type}`)}
      deleteLabel={t('areas.deleteRoom')}
    >
      <FieldGrid columns={2}>
        <SelectField
          label={t('areas.type')}
          value={room.type}
          options={RoomType.options.map((type) => ({
            value: type,
            label: t(`areas.roomType.${type}`),
          }))}
          onChange={(value) => {
            const type = RoomType.parse(value);
            update((r) => (r.type === type ? r : { ...r, type }));
          }}
        />
        <DecimalField
          label={t('areas.ceilingHeight')}
          unit={t('fields.metres')}
          value={room.ceilingHeight}
          digits={2}
          optional
          placeholder={
            floorHeight === undefined
              ? ''
              : t('fields.inherited', { value: formatDecimal(floorHeight, 2) })
          }
          accept={positive}
          onCommit={(height) => {
            update((r) => withCeilingHeight(r, height ?? undefined));
          }}
        />
      </FieldGrid>
    </AreaFields>
  );
}

/** Snapping and how to draw, while the room or zone tool is active. */
export function AreaToolPanel() {
  const { t } = useTranslation();
  return (
    <PanelSection
      icon={Pentagon}
      title={t('areas.drawTitle')}
      hint={{ id: 'areas.draw', text: t('areas.drawHint'), keys: t('areas.drawKeys') }}
    >
      <SnappingToggle />
    </PanelSection>
  );
}

export function ZonePanel({ ctx }: { ctx: CanvasContext }) {
  const { t } = useTranslation();
  const zone = useCanvasState((editor, model) => selectedArea(editor, model, 'zones'));
  if (!zone) return null;
  return (
    <AreaFields
      ctx={ctx}
      collection="zones"
      area={zone}
      icon={SquareDashed}
      title={t('areas.zone')}
      deleteLabel={t('areas.deleteZone')}
    />
  );
}

/** Header, name, validator issues and the editing hint, shared by rooms and zones. */
function AreaFields({
  ctx,
  collection,
  area,
  icon,
  title,
  kind,
  deleteLabel,
  children,
}: {
  ctx: CanvasContext;
  collection: AreaCollection;
  area: Room | Zone;
  icon: LucideIcon;
  title: string;
  /** What kind of room it is, for the summary. */
  kind?: string;
  deleteLabel: string;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const issues = useModelStore((s) => {
    const floor = s.model?.floors[ctx.floorId];
    return floor ? areaIssues(floor).get(area.id) : undefined;
  });
  return (
    <PanelSection
      icon={icon}
      title={title}
      summary={joinSummary([area.name, kind, areaText(t, Math.abs(signedArea(area.polygon)))])}
      actions={
        <SelectionActions
          floorId={ctx.floorId}
          items={[{ collection, id: area.id }]}
          deleteLabel={deleteLabel}
        />
      }
      hint={{ id: 'areas.edit', text: t('areas.editHint') }}
    >
      <TextField
        label={t('areas.name')}
        value={area.name}
        onCommit={(name) => {
          updateArea(ctx.floorId, collection, area.id, (a) =>
            a.name === name ? a : { ...a, name },
          );
        }}
      />
      {children}
      <IssueList issues={issues ?? []} />
    </PanelSection>
  );
}
