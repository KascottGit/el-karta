import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from './utils';

/**
 * The one layout for a tool or selection panel: a header row (kind icon, title, a short summary,
 * actions such as delete or close), then the fields. On a phone the header row is what shows when
 * the sheet is at `peek`.
 */
export function PanelSection({
  icon: Icon,
  title,
  summary,
  actions,
  className,
  children,
}: {
  icon?: LucideIcon;
  title: ReactNode;
  summary?: ReactNode;
  actions?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <section className={cn('flex flex-col gap-3', className)}>
      <header className="flex min-h-11 items-center gap-3">
        {Icon && (
          <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-muted text-foreground">
            <Icon aria-hidden className="size-5" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold">{title}</h2>
          {summary && (
            <p className="truncate text-[13px] text-muted-foreground tabular-nums">{summary}</p>
          )}
        </div>
        {actions && <div className="flex shrink-0 items-center">{actions}</div>}
      </header>
      {children}
    </section>
  );
}
