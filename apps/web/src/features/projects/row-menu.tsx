import { EllipsisVertical, type LucideIcon } from 'lucide-react';
import { Fragment, useRef } from 'react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/ui/dropdown-menu';
import { IconButton } from '@/ui/icon-button';
import { cn } from '@/ui/utils';

export interface RowMenuItem {
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  disabled?: boolean;
  /** Why the item is disabled, shown under it. */
  disabledNote?: string | undefined;
  destructive?: boolean;
  /** The item replaces the row with a form, which takes the focus instead of the menu's trigger. */
  replacesRow?: boolean;
}

/** A row's secondary actions behind one "⋮" button, so the row itself stays one tap target. */
export function RowMenu({ label, items }: { label: string; items: readonly RowMenuItem[] }) {
  const keepFocus = useRef(false);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton aria-label={label} className="text-muted-foreground">
          <EllipsisVertical aria-hidden />
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        aria-label={label}
        onCloseAutoFocus={(event) => {
          if (keepFocus.current) event.preventDefault();
          keepFocus.current = false;
        }}
      >
        {items.map((item) => (
          <Fragment key={item.label}>
            {item.destructive && <DropdownMenuSeparator />}
            <DropdownMenuItem
              disabled={item.disabled}
              className={cn(item.destructive && 'text-destructive')}
              onSelect={() => {
                keepFocus.current = item.replacesRow === true;
                item.onSelect();
              }}
            >
              <item.icon aria-hidden />
              {item.label}
            </DropdownMenuItem>
            {item.disabled && item.disabledNote && (
              <p className="max-w-60 px-3 pb-2 text-xs text-muted-foreground">
                {item.disabledNote}
              </p>
            )}
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
