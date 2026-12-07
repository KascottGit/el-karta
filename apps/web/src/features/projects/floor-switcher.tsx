import { floorsInOrder, type Building, type Id } from '@el-karta/core';
import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useModelStore } from '@/model/store';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/ui/dropdown-menu';
import { buildingsInOrder } from './buildings';

/**
 * The open floor's name as the editor's heading; with more than one floor it is also the button
 * that switches floors through the page's `onOpenFloor`. The name truncates, so the bar keeps its size.
 */
export function FloorSwitcher({
  floorId,
  name,
  onOpenFloor,
}: {
  floorId: Id;
  name: string;
  onOpenFloor: (floorId: Id) => void;
}) {
  const { t, i18n } = useTranslation();
  const model = useModelStore((s) => s.model);
  const heading = 'min-w-0 flex-1 text-base font-semibold';

  if (!model || Object.keys(model.floors).length < 2) {
    return <h1 className={`${heading} truncate px-1`}>{name}</h1>;
  }
  const buildings = buildingsInOrder(model, i18n.language);
  const items = (building: Building) =>
    floorsInOrder(model, building.id)
      .reverse()
      .map((floor) => (
        <DropdownMenuRadioItem key={floor.id} value={floor.id}>
          <span className="truncate">{floor.name}</span>
        </DropdownMenuRadioItem>
      ));

  return (
    <h1 className={heading}>
      <DropdownMenu>
        <DropdownMenuTrigger className="flex h-11 max-w-full items-center gap-1 rounded-xl px-1 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 aria-expanded:bg-muted">
          <span className="truncate">{name}</span>
          <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          aria-label={t('editor.floor')}
          className="max-h-(--radix-dropdown-menu-content-available-height) overflow-y-auto"
        >
          <DropdownMenuRadioGroup
            value={floorId}
            onValueChange={(id) => {
              if (id !== floorId) onOpenFloor(id);
            }}
          >
            {buildings.length > 1
              ? buildings.map((building) => (
                  <DropdownMenuGroup key={building.id}>
                    <DropdownMenuLabel>{building.name}</DropdownMenuLabel>
                    {items(building)}
                  </DropdownMenuGroup>
                ))
              : buildings.flatMap(items)}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </h1>
  );
}
