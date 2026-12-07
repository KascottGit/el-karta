import {
  addBuilding,
  floorsInOrder,
  newFloor,
  removeBuilding,
  reorderFloors,
  updateBuilding,
  updateFloor,
  type Building,
  type FloorRecord,
  type Model,
} from '@el-karta/core';
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useModelStore } from '@/model/store';
import { Button, buttonVariants } from '@/ui/button';
import { cn } from '@/ui/utils';
import { buildingsInOrder } from './buildings';
import { InlineRename } from './inline-rename';
import { useCreateFloor, useDeleteFloor } from './queries';
import { RowMenu } from './row-menu';
import { useReturnFocus } from './use-return-focus';

const list = 'divide-y overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10';
const addButton = 'h-11 px-4';

/** Floors per building, highest first like a building section, with add, rename, reorder and delete. */
export function FloorManager({ model }: { model: Model }) {
  const { t, i18n } = useTranslation();
  const apply = useModelStore((s) => s.apply);
  const buildings = buildingsInOrder(model, i18n.language);
  const floorCount = Object.keys(model.floors).length;

  const onAddBuilding = () => {
    apply(
      addBuilding({
        id: crypto.randomUUID(),
        name: t('project.newBuildingName', { number: buildings.length + 1 }),
      }),
    );
  };

  return (
    <section className="space-y-6">
      <h2 className="sr-only">{t('project.floors')}</h2>
      {buildings.map((building) => (
        <BuildingFloors
          key={building.id}
          model={model}
          building={building}
          showHeading={buildings.length > 1}
          canDeleteFloors={floorCount > 1}
        />
      ))}
      <Button variant="ghost" className={addButton} onClick={onAddBuilding}>
        <Plus aria-hidden />
        {t('project.addBuilding')}
      </Button>
    </section>
  );
}

function BuildingFloors({
  model,
  building,
  showHeading,
  canDeleteFloors,
}: {
  model: Model;
  building: Building;
  showHeading: boolean;
  canDeleteFloors: boolean;
}) {
  const { t } = useTranslation();
  const apply = useModelStore((s) => s.apply);
  const [renaming, setRenaming] = useState(false);
  const menu = useReturnFocus<HTMLButtonElement>();
  const addFloor = useRef<HTMLButtonElement>(null);
  const create = useCreateFloor();
  const headingId = useId();
  const bottomUp = floorsInOrder(model, building.id);

  const move = (floor: FloorRecord, by: 1 | -1) => {
    const order = bottomUp.map((f) => f.id);
    const from = order.indexOf(floor.id);
    const to = from + by;
    if (to < 0 || to >= order.length) return;
    [order[from], order[to]] = [order[to]!, order[from]!];
    apply(reorderFloors(order));
  };

  const onAddFloor = () => {
    create.mutate(
      newFloor(model, {
        id: crypto.randomUUID(),
        buildingId: building.id,
        name: t('project.newFloorName', { number: bottomUp.length + 1 }),
      }),
    );
  };

  return (
    <section className="space-y-2" {...(showHeading ? { 'aria-labelledby': headingId } : {})}>
      {showHeading && (
        <div className="flex min-h-11 items-center gap-1">
          {renaming ? (
            <InlineRename
              value={building.name}
              label={t('project.buildingName')}
              onSave={(name) => {
                apply(updateBuilding(building.id, { name }));
              }}
              onDone={() => {
                menu.returnFocus();
                setRenaming(false);
              }}
            />
          ) : (
            <>
              <h3 id={headingId} className="min-w-0 flex-1 truncate text-base font-semibold">
                {building.name}
              </h3>
              <RowMenu
                triggerRef={menu.ref}
                label={t('project.actions', { name: building.name })}
                items={[
                  {
                    label: t('project.renameItem'),
                    icon: Pencil,
                    replacesRow: true,
                    onSelect: () => {
                      setRenaming(true);
                    },
                  },
                  {
                    label: t('project.deleteItem'),
                    icon: Trash2,
                    destructive: true,
                    disabled: bottomUp.length > 0,
                    disabledNote: t('project.buildingNotEmpty'),
                    onSelect: () => {
                      apply(removeBuilding(building.id));
                    },
                  },
                ]}
              />
            </>
          )}
        </div>
      )}
      {bottomUp.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('project.noFloors')}</p>
      ) : (
        <ul className={list}>
          {bottomUp
            .map((floor, index) => (
              <FloorRow
                key={floor.id}
                floor={floor}
                canMoveUp={index < bottomUp.length - 1}
                canMoveDown={index > 0}
                canDelete={canDeleteFloors}
                onMove={(by) => {
                  move(floor, by);
                }}
                onDeleted={() => {
                  addFloor.current?.focus();
                }}
              />
            ))
            .reverse()}
        </ul>
      )}
      {create.isError && <p className="text-sm text-destructive">{t('project.addFloorFailed')}</p>}
      <Button
        ref={addFloor}
        variant="outline"
        className={addButton}
        onClick={onAddFloor}
        disabled={create.isPending}
      >
        <Plus aria-hidden />
        {t('project.addFloor')}
      </Button>
    </section>
  );
}

function FloorRow({
  floor,
  canMoveUp,
  canMoveDown,
  canDelete,
  onMove,
  onDeleted,
}: {
  floor: FloorRecord;
  canMoveUp: boolean;
  canMoveDown: boolean;
  canDelete: boolean;
  onMove: (by: 1 | -1) => void;
  onDeleted: () => void;
}) {
  const { t } = useTranslation();
  const apply = useModelStore((s) => s.apply);
  const [mode, setMode] = useState<'view' | 'rename' | 'confirmDelete'>('view');
  const remove = useDeleteFloor();
  const menu = useReturnFocus<HTMLButtonElement>();
  const name = floor.name;
  const backToRow = () => {
    menu.returnFocus();
    setMode('view');
  };

  if (mode === 'rename') {
    return (
      <li className="flex p-2">
        <InlineRename
          value={name}
          label={t('project.floorName')}
          onSave={(next) => {
            apply(updateFloor(floor.id, { name: next }));
          }}
          onDone={backToRow}
        />
      </li>
    );
  }

  if (mode === 'confirmDelete') {
    return (
      <li
        className="space-y-3 p-4"
        role="alertdialog"
        aria-label={t('project.deleteFloor', { name })}
      >
        <p className="text-sm">{t('project.confirmDeleteFloor', { name })}</p>
        {remove.isError && (
          <p className="text-sm text-destructive">{t('project.deleteFloorFailed')}</p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" className={addButton} autoFocus onClick={backToRow}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="destructive"
            className={addButton}
            disabled={remove.isPending}
            onClick={() => {
              // Not mutate's onSuccess: the row unmounts once the floor is gone, which drops it.
              remove.mutateAsync(floor.id).then(onDeleted, () => undefined);
            }}
          >
            {t('project.confirmDelete')}
          </Button>
        </div>
      </li>
    );
  }

  return (
    <li className="flex items-center pr-1">
      <Link
        to={`/projects/${floor.projectId}/floors/${floor.id}`}
        className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2 pr-2 pl-4 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{name}</span>
          <span className="block truncate text-[13px] text-muted-foreground">
            {t('project.deviceCount', { count: Object.keys(floor.data.devices).length })}
          </span>
        </span>
        <span aria-hidden className={cn(buttonVariants({ variant: 'secondary' }), 'h-9 px-3')}>
          {t('project.open')}
        </span>
      </Link>
      <RowMenu
        triggerRef={menu.ref}
        label={t('project.actions', { name })}
        items={[
          {
            label: t('project.renameItem'),
            icon: Pencil,
            replacesRow: true,
            onSelect: () => {
              setMode('rename');
            },
          },
          {
            label: t('project.moveUp'),
            icon: ArrowUp,
            disabled: !canMoveUp,
            onSelect: () => {
              onMove(1);
            },
          },
          {
            label: t('project.moveDown'),
            icon: ArrowDown,
            disabled: !canMoveDown,
            onSelect: () => {
              onMove(-1);
            },
          },
          {
            label: t('project.deleteItem'),
            icon: Trash2,
            destructive: true,
            disabled: !canDelete,
            disabledNote: t('project.lastFloor'),
            replacesRow: true,
            onSelect: () => {
              setMode('confirmDelete');
            },
          },
        ]}
      />
    </li>
  );
}
