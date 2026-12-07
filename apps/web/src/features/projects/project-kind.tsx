import type { ProjectKind } from '@el-karta/core';
import { Building, Building2, House, Warehouse, type LucideIcon } from 'lucide-react';
import { cn } from '@/ui/utils';

const ICON: Record<ProjectKind, LucideIcon> = {
  home: House,
  office: Building2,
  warehouse: Warehouse,
  other: Building,
};

/** The project kind's icon on a muted tile, the same tile `PanelSection` uses for an item's kind. */
export function ProjectKindIcon({ kind, className }: { kind: ProjectKind; className?: string }) {
  const Icon = ICON[kind];
  return (
    <span
      className={cn(
        'flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-muted text-foreground',
        className,
      )}
    >
      <Icon aria-hidden className="size-5" />
    </span>
  );
}
