import { ChevronLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { iconButton } from '@/ui/icon-button';
import { cn } from '@/ui/utils';

/** A list page's heading row: an optional way back, the title with a short summary, and actions. */
export function PageHeader({
  title,
  summary,
  icon,
  back,
  actions,
}: {
  title: ReactNode;
  summary?: ReactNode;
  icon?: ReactNode;
  back?: { to: string; label: string };
  actions?: ReactNode;
}) {
  return (
    <header className="flex min-h-11 items-center gap-3">
      {back && (
        <Link to={back.to} aria-label={back.label} className={cn(iconButton(), '-ml-3')}>
          <ChevronLeft aria-hidden />
        </Link>
      )}
      {icon}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-xl font-semibold">{title}</h1>
        {summary && <p className="truncate text-[13px] text-muted-foreground">{summary}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
    </header>
  );
}
