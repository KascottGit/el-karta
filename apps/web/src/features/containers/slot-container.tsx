import type { ContainerTypeDef, Device } from '@el-karta/core';
import { Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/ui/button';
import { firstEmptySlot, slotRows } from './slots';

/**
 * The positions of a container (a panel's breakers, later a rack's units) as a list, one row per
 * slot in order. It knows nothing about what the children are: the caller says how to show one
 * (`renderItem`), what an empty position reads (`emptyLabel`) and what happens on a tap.
 */
export function SlotContainer({
  container,
  def,
  items,
  renderItem,
  emptyLabel,
  onOpen,
  addLabel,
  onAdd,
}: {
  container: Device;
  def: ContainerTypeDef;
  /** The devices placed in the container. */
  items: readonly Device[];
  renderItem: (item: Device) => ReactNode;
  emptyLabel: (slot: number) => string;
  onOpen: (item: Device) => void;
  addLabel: string;
  /** Adds an item; the add button is hidden while every position is taken. */
  onAdd: () => void;
}) {
  const count = def.slotCount(container, items);
  const rows = slotRows(count, items);
  const canAdd = firstEmptySlot(rows, count) !== undefined;
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col divide-y rounded-md border">
        {rows.map(({ slot, items: inSlot }) =>
          inSlot.length === 0 ? (
            <li
              key={slot}
              className="flex min-h-11 items-center px-3 text-sm text-muted-foreground tabular-nums"
            >
              {emptyLabel(slot)}
            </li>
          ) : (
            inSlot.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="flex min-h-11 w-full items-center px-3 text-left text-sm tabular-nums hover:bg-muted focus-visible:bg-muted"
                  onClick={() => {
                    onOpen(item);
                  }}
                >
                  {renderItem(item)}
                </button>
              </li>
            ))
          ),
        )}
      </ul>
      {canAdd && (
        <Button type="button" variant="outline" className="min-h-11" onClick={onAdd}>
          <Plus aria-hidden />
          {addLabel}
        </Button>
      )}
    </div>
  );
}
