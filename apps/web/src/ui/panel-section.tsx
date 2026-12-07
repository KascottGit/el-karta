import type { LucideIcon } from 'lucide-react';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { Hint } from './hint';
import { cn } from './utils';

/**
 * The one layout for a tool or selection panel: a header row (kind icon, title, a short summary,
 * actions such as delete or close), the panel's one hint, then the fields. On a phone the header
 * row is what shows when the sheet is at `peek`. The section is a region named by its title.
 */
export function PanelSection({
  icon: Icon,
  title,
  summary,
  actions,
  hint,
  className,
  children,
  ...props
}: {
  icon?: LucideIcon;
  title: ReactNode;
  summary?: ReactNode;
  actions?: ReactNode;
  /** One sentence on how to use the tool or item, dismissable for good (`Hint`). */
  hint?: { id: string; text: string; keys?: string | undefined } | undefined;
  className?: string;
  children?: ReactNode;
} & Omit<ComponentProps<'section'>, 'title' | 'children'>) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      data-slot="panel-section"
      className={cn('flex flex-col gap-3 not-first:border-t not-first:pt-4', className)}
      {...props}
    >
      <header className="flex min-h-11 items-center gap-3">
        {Icon && (
          <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-muted text-foreground">
            <Icon aria-hidden className="size-5" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="truncate text-base font-semibold">
            {title}
          </h2>
          {summary && (
            <p className="truncate text-[13px] text-muted-foreground tabular-nums">{summary}</p>
          )}
        </div>
        {actions && <div className="flex shrink-0 items-center">{actions}</div>}
      </header>
      {hint && (
        <Hint id={hint.id} keys={hint.keys} inline>
          {hint.text}
        </Hint>
      )}
      {children}
    </section>
  );
}
