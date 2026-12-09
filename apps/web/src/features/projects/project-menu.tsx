import type { ProjectSummary } from '@el-karta/core';
import { LogOut, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/ui/button';
import { SheetDialog } from '@/ui/sheet-dialog';
import { useRemoveProject } from './queries';
import { removeErrorKey } from './remove-error';
import { RowMenu } from './row-menu';

/**
 * A project's ⋮ menu: the owner deletes it, anyone else leaves it, both after a confirmation.
 * `onRemoved` runs before the project is forgotten, e.g. to leave its page first.
 */
export function ProjectMenu({
  project,
  onRemoved,
}: {
  project: ProjectSummary;
  onRemoved?: () => Promise<void> | void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const action = project.role === 'owner' ? 'delete' : 'leave';
  return (
    <>
      <RowMenu
        label={t('projects.actions', { name: project.name })}
        items={[
          {
            label: t(action === 'delete' ? 'projects.delete' : 'projects.leave'),
            icon: action === 'delete' ? Trash2 : LogOut,
            destructive: true,
            onSelect: () => {
              setOpen(true);
            },
          },
        ]}
      />
      {open && (
        <ConfirmRemove
          project={project}
          action={action}
          onClose={() => {
            setOpen(false);
          }}
          onRemoved={onRemoved}
        />
      )}
    </>
  );
}

function ConfirmRemove({
  project,
  action,
  onClose,
  onRemoved,
}: {
  project: ProjectSummary;
  action: 'delete' | 'leave';
  onClose: () => void;
  onRemoved: (() => Promise<void> | void) | undefined;
}) {
  const { t } = useTranslation();
  const { mutation, forget } = useRemoveProject(action);
  const others = project.memberCount - 1;
  const title = t(action === 'delete' ? 'projects.deleteTitle' : 'projects.leaveTitle', {
    name: project.name,
  });

  const confirm = async () => {
    try {
      await mutation.mutateAsync(project.id);
    } catch {
      return;
    }
    onClose();
    await onRemoved?.();
    forget(project.id);
  };

  return (
    <SheetDialog
      open
      onOpenChange={(next) => {
        if (!next && !mutation.isPending) onClose();
      }}
      title={title}
      testId="remove-project-sheet"
      className="top-auto max-h-[90dvh] gap-4 overflow-y-auto rounded-t-xl border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:inset-x-auto md:top-1/2 md:bottom-auto md:left-1/2 md:w-[28rem] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-xl md:border"
    >
      {/* The dialog's own title is the heading screen readers get. */}
      <p aria-hidden className="text-lg font-semibold">
        {title}
      </p>
      <p>{t(action === 'delete' ? 'projects.deleteBody' : 'projects.leaveBody')}</p>
      {action === 'delete' && others > 0 && (
        <p className="font-medium">{t('projects.deleteOthers', { count: others })}</p>
      )}
      {mutation.isError && (
        <p role="alert" className="text-sm text-destructive">
          {t(removeErrorKey(action, mutation.error))}
        </p>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="ghost"
          className="h-11 px-4"
          disabled={mutation.isPending}
          onClick={onClose}
        >
          {t('common.cancel')}
        </Button>
        <Button
          type="button"
          variant="destructive"
          className="h-11 px-4"
          disabled={mutation.isPending}
          onClick={() => void confirm()}
        >
          {t(action === 'delete' ? 'projects.deleteConfirm' : 'projects.leaveConfirm')}
        </Button>
      </div>
    </SheetDialog>
  );
}
