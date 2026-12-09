import { RepositoryError } from '@el-karta/data-supabase';
import { zodResolver } from '@hookform/resolvers/zod';
import { UserPlus } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { z } from 'zod';
import { Field, inputClass } from '@/features/floorplan/fields/field';
import { SaveStatus } from '@/features/floorplan/save/save-status';
import { Button } from '@/ui/button';
import { IconButton } from '@/ui/icon-button';
import { Input } from '@/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/ui/popover';
import { FloorManager } from './floor-manager';
import { PageHeader } from './page-header';
import { PageNotice } from './page-notice';
import { ProjectKindIcon } from './project-kind';
import { ProjectMenu } from './project-menu';
import { useProjects, useShareProject } from './queries';
import { useLoadedProject } from './use-loaded-project';
import { UnsavedProjectNotice } from './unsaved-project-notice';

export function ProjectPage() {
  const { t } = useTranslation();
  const { projectId = '' } = useParams();
  const project = useLoadedProject(projectId);
  const { model, failed } = project;
  const navigate = useNavigate();
  const summary = useProjects().data?.find((p) => p.id === projectId);

  if (failed) {
    return (
      <PageNotice
        message={t('project.notFound')}
        primary={{ label: t('menu.projects'), to: '/' }}
      />
    );
  }
  if (project.blockedBy) return <UnsavedProjectNotice project={project} />;
  if (!model) return <p className="text-muted-foreground">{t('common.loading')}</p>;

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <PageHeader
        back={{ to: '/', label: t('menu.projects') }}
        icon={<ProjectKindIcon kind={model.project.kind} />}
        title={model.project.name}
        summary={t(`projectKind.${model.project.kind}`)}
        actions={
          <>
            <SaveStatus />
            <ShareProject projectId={projectId} />
            {summary && <ProjectMenu project={summary} onRemoved={() => navigate('/')} />}
          </>
        }
      />
      <FloorManager model={model} />
    </div>
  );
}

const shareErrorKey = (error: Error) => {
  const code = error instanceof RepositoryError ? error.code : undefined;
  if (code === 'P0002') return 'share.unknownUser' as const;
  if (code === '42501') return 'share.notOwner' as const;
  return 'share.failed' as const;
};

const ShareForm = z.object({ email: z.email() });
type ShareForm = z.infer<typeof ShareForm>;

/** Sharing is a project action, so it sits in the page header and opens its form in a popover. */
function ShareProject({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const share = useShareProject(projectId);
  const form = useForm<ShareForm>({
    resolver: zodResolver(ShareForm),
    defaultValues: { email: '' },
  });

  const onSubmit = ({ email }: ShareForm) => {
    share.mutate(
      { email, role: 'editor' },
      {
        onSuccess: () => {
          form.reset();
        },
      },
    );
  };

  return (
    <Popover
      onOpenChange={(open) => {
        if (!open) share.reset();
      }}
    >
      <PopoverTrigger asChild>
        <IconButton aria-label={t('share.title')}>
          <UserPlus aria-hidden />
        </IconButton>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(24rem,calc(100vw-2rem))] p-4">
        <form
          className="space-y-3"
          aria-label={t('share.title')}
          onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}
          noValidate
        >
          <h2 className="text-base font-semibold">{t('share.title')}</h2>
          <Field label={t('share.email')}>
            {(id) => (
              <Input
                id={id}
                type="email"
                inputMode="email"
                autoComplete="off"
                className={inputClass}
                aria-invalid={form.formState.errors.email ? true : undefined}
                {...form.register('email')}
              />
            )}
          </Field>
          <p className="text-[13px] text-muted-foreground">{t('share.hint')}</p>
          {share.isSuccess && (
            <p role="status" className="text-sm">
              {t('share.done')}
            </p>
          )}
          {share.isError && (
            <p className="text-sm text-destructive">{t(shareErrorKey(share.error))}</p>
          )}
          <Button
            type="submit"
            className="h-11 w-full"
            disabled={form.formState.isSubmitting || share.isPending}
          >
            {t('share.submit')}
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
