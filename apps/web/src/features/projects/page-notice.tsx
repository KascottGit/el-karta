import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/ui/button';
import { Card } from '@/ui/card';

type Action = { label: string } & ({ to: string } | { onClick: () => void });

function ActionButton({ action, primary }: { action: Action; primary: boolean }) {
  const variant = primary ? 'default' : 'outline';
  if ('to' in action) {
    return (
      <Button asChild variant={variant} className="h-11 w-full">
        <Link to={action.to}>{action.label}</Link>
      </Button>
    );
  }
  return (
    <Button variant={variant} className="h-11 w-full" onClick={action.onClick}>
      {action.label}
    </Button>
  );
}

/**
 * A page that is only a message, such as a project that is not there or one that is blocked: a
 * centered card with one primary action and at most one other.
 */
export function PageNotice({
  icon: Icon,
  title,
  message,
  primary,
  secondary,
  alert = false,
}: {
  icon?: LucideIcon;
  title?: string;
  message: string;
  primary: Action;
  secondary?: Action;
  alert?: boolean;
}) {
  return (
    <Card
      role={alert ? 'alert' : undefined}
      className="mx-auto my-auto w-full max-w-sm gap-4 px-6 py-8 text-center"
    >
      {Icon && (
        <span className="mx-auto flex size-12 items-center justify-center rounded-xl bg-muted">
          <Icon aria-hidden className="size-6" />
        </span>
      )}
      {title && <h1 className="text-lg font-semibold">{title}</h1>}
      <p className="text-muted-foreground">{message}</p>
      <div className="grid gap-2">
        <ActionButton action={primary} primary />
        {secondary && <ActionButton action={secondary} primary={false} />}
      </div>
    </Card>
  );
}
